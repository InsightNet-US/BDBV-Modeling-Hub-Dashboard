/* State, data loading and wiring for the BDBV hub dashboard. Panels live in timeseries.js,
   cumulative.js and map.js and read the shared state object S. */
const S = {
  manifest: null, models: {}, colors: {}, ensembleId: null, ensembleSource: null,
  roundRef: null, round: null, obsRound: null, obsLatest: null, geoProv: null,
  location: 'CD', locIndex: {},
  mapWeek: null, mapRel: 0,   // week shown on the map and its offset in weeks from the reference date
  selPref: null, mapPref: null,   // ticked models (ids, the ensemble as ENS_TOKEN) and the map's pick; null = defaults
  mapMetric: 'median', mapModel: null, mapLayer: 'prov', geoHZ: null,
  // Rt view (rt.js): its own ticks, map model, week (offset from the reference date) and map metric
  view: 'cases', rtEnsembleId: null, rtEnsembleSource: null, rtSelPref: null, rtMapPref: null, rtMapModel: null, rtWeek: null, rtRel: 0, rtMetric: 'median',
  layout: { col: 0.42, row: null, hidden: new Set(), weeks: null, tab: 'trend', trend: 'p10', fromURL: false },   // panel sizes, visibility, weekly-chart window, lower-left tab
  cache: {},
  preview: false, previewCopy: false, previewHash: null,   // see the preview block below
};
const NATIONAL = 'CD';
const $ = id => document.getElementById(id);
const QI = { lo95: 0, lo80: 1, lo50: 2, med: 3, hi50: 4, hi80: 5, hi95: 6 };
/** Round axis for a count scale: the smallest top >= rawMax reachable with 4 to 8 ticks and a step of
 *  1, 2, 2.5 or 5 times a power of ten (2.5 only from 25 up, so labels stay whole numbers: 25, 250, 2500).
 *  Reachable tops are 4,5,6,7,8,10,12,14,15,16,20,25,... x 10^k, so the axis never exceeds the data by more
 *  than 25%. Returns {top, step, n}. */
function niceAxis(rawMax) {
  rawMax = Math.max(1, rawMax);
  let best = null;
  for (let k = 0; k <= 8; k++) {
    const mag = Math.pow(10, k);
    for (const m of [1, 2, 2.5, 5]) {
      if (m === 2.5 && mag < 10) continue;
      const step = m * mag;
      for (let n = 4; n <= 8; n++) {
        const top = step * n;
        if (top >= rawMax && (!best || top < best.top)) best = { top, step, n };
      }
    }
  }
  return best;
}

/* ---------- helpers shared by panels ---------- */
function fmtDate(iso, withYear) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${t('months')[m - 1]}${withYear ? ' ' + y : ''}`;
}
function addDays(iso, n) {
  const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
// explicit locales so the output does not depend on the browser; French groups thousands with U+202F
const fmtN = v => v == null ? '–' : LANG === 'fr' ? Math.round(v).toLocaleString('en-US').replace(/,/g, '\u202f') : Math.round(v).toLocaleString('en-US');
const fmtPct = p => `${Math.round(p * 100)}${LANG === 'fr' ? '\u202f%' : '%'}`;
const fmtRange = (q, level) => q ? (level === 50 ? `${fmtN(q[QI.lo50])}–${fmtN(q[QI.hi50])}` : `${fmtN(q[QI.lo95])}–${fmtN(q[QI.hi95])}`) : '';
const tt = $('tt');
function showTip(html, x, y) {
  tt.innerHTML = html; tt.style.opacity = 1;
  const w = tt.offsetWidth, h = tt.offsetHeight;
  tt.style.left = Math.min(x + 14, window.innerWidth - w - 8) + 'px';
  tt.style.top = Math.min(y + 14, window.innerHeight - h - 8) + 'px';
}
function hideTip() { tt.style.opacity = 0; }

function locInfo(code) { return S.locIndex[code] || null; }
function locName(code) {
  if (code === NATIONAL) return t('loc.national');
  const l = locInfo(code); if (!l) return code;
  return l.type === 'health zone' ? `${l.name} · ${l.parent === NATIONAL ? t('loc.nationalShort') : locName(l.parent)}` : l.name;
}
/** province code giving the geographic context of a location (null for the country) */
function locProvince(code) { const l = locInfo(code); return !l || l.type === 'country' ? null : l.type === 'province' ? code : l.parent; }
const isZone = code => (locInfo(code) || {}).type === 'health zone';
const provinces = () => S.manifest.locations.filter(l => l.type === 'province');
const zonesOf = p => S.manifest.locations.filter(l => l.type === 'health zone' && l.parent === p);
function modelName(id) { const m = S.models[id]; return m ? (m.model_name && m.model_name !== id ? `${m.team_abbr}-${m.model_abbr}` : id) : id; }
function modelLabel(id) {
  if (id && id === S.ensembleId) return t(S.ensembleSource === 'dashboard' ? 'model.ensembleDash' : 'model.ensemble');
  if (id && id === S.rtEnsembleId) return t(S.rtEnsembleSource === 'dashboard' ? 'model.ensembleDash' : 'model.ensemble');
  return modelName(id);
}
/* How many models the dashboard ensemble pools (issue #1). ensCounts(loc) is the
   ensemble's entry for a location when it carries per-week member counts (dashboard pool only; a hub
   ensemble has none); ensLabelN(loc) is the ensemble's name followed by "(pools n models)". */
function ensCounts(loc) { const e = S.ensembleId ? modelLoc(S.ensembleId, loc) : null; return e && e.n_models_wk ? e : null; }
function ensLabelN(loc) { const e = ensCounts(loc); return modelLabel(S.ensembleId) + (e && e.n_models ? ` ${tn('model.nModels', e.n_models)}` : ''); }
function modelColor(id) { return S.colors[id] || '#888'; }
/** observed counts {week: n} for a location in an observed-data version object */
function obsMap(ov, loc) {
  const arr = ov && ov.by_location[loc]; const out = {};
  if (arr) ov.weeks.forEach((w, i) => { out[w] = arr[i]; });
  return out;
}
/** model summary for (model, location) in the current round, or null */
function modelLoc(mid, loc) {
  const m = S.round && S.round.models[mid]; return m ? (m.locations[loc] || null) : null;
}
/** models of the current round with case output (and the ensemble), ensemble first; models that sent only
    Rt are left out (they are in rtModels(), rt.js) */
function roundModels() { return S.round ? Object.keys(S.round.models).filter(id => id === S.ensembleId || Object.keys(S.round.models[id].locations).length).sort(sortModels) : []; }
/** every model of the round, case or Rt (models drawer) */
function allRoundModels() { return S.round ? Object.keys(S.round.models).sort(sortModels) : []; }
/** the cases ensemble first, then the Rt ensemble, then the team models by id */
function sortModels(a, b) { const r = id => id === S.ensembleId ? 0 : id === S.rtEnsembleId ? 1 : 2; return r(a) - r(b) || a.localeCompare(b); }
function modelsForLocation(loc) { return roundModels().filter(m => modelLoc(m, loc)); }
/** the model that submitted the most locations in the current round (ties: first in menu order); for the Rt
    view, the most locations with Rt */
function widestModel(ms, v) {
  let best = null, n = -1;
  ms.forEach(id => { const k = Object.keys(S.round.models[id][isRt(v) ? 'rt' : 'locations'] || {}).length; if (k > n) { best = id; n = k; } });
  return best;
}
/* ---------- model selection: one set of ticked models for every panel; the map shows one of them ----------
   S.selPref holds the user's ticks across rounds (not pruned when a round lacks a model; the round's
   ensemble, hub or dashboard, is stored as ENS_TOKEN) and S.mapPref the model last picked for the map.
   null = defaults: the ensemble alone, or every model when the round has none. The map shows mapPref when
   it is ticked, else the ticked ensemble, else the ticked model covering the most locations. Kept in localStorage
   MODELS_KEY (separate from the layout) with the newest round at the time, so a newly published round
   starts again from the defaults, and in copied links (?models=, ?mapmodel=), which are kept as linked. */
const ENS_TOKEN = 'ensemble', MODELS_KEY = 'bdbv-models';
const newestRound = () => ((S.manifest && S.manifest.rounds[0]) || {}).reference_date || null;
/* The Rt view has its own selection, same rules over the round's Rt models (rtModels(), rt.js): S.rtSelPref,
   S.rtMapPref, S.rtMapModel; the round's Rt ensemble (S.rtEnsembleId, dashboard quantile average or a hub
   ensemble with Rt) is stored as ENS_TOKEN too. Default: the Rt ensemble alone, or every Rt model when the
   round has none. Functions below take an optional view v ('cases' | 'rt', default the current view). */
const isRt = v => (v || S.view) === 'rt';
const viewModels = v => isRt(v) ? rtModels() : roundModels();
/** the view's ensemble id for the current round, or null */
const ensId = v => isRt(v) ? S.rtEnsembleId : S.ensembleId;
/** stored form of a model id: the view's ensemble as ENS_TOKEN (survives a hub / dashboard switch) */
const prefId = (id, v) => id && id === ensId(v) ? ENS_TOKEN : id;
const pid = prefId;
/** the current view's map model */
const curMapModel = () => isRt() ? S.rtMapModel : S.mapModel;
function tickedSet(v) {
  const pref = isRt(v) ? S.rtSelPref : S.selPref, ms = viewModels(v), e = ensId(v);
  return pref || new Set(e && ms.includes(e) ? [ENS_TOKEN] : ms);
}
function isTicked(id, v) { return tickedSet(v).has(pid(id, v)); }
/** ticked models of the current round, ensemble first */
function selectedModels(v) { return viewModels(v).filter(id => isTicked(id, v)); }
/** note for panels with nothing to show because no model of this round is ticked */
const noneTickedNote = v => t(tickedSet(v).size ? 'common.noneInRound' : 'common.noneTicked');
function resolveMapModel(v) {
  const ms = selectedModels(v), mp = isRt(v) ? S.rtMapPref : S.mapPref, e = ensId(v), pick = mp === ENS_TOKEN ? e : mp;
  if (pick && ms.includes(pick)) return pick;
  if (e && ms.includes(e)) return e;
  return ms.length ? widestModel(ms, v) : null;
}
function setPref(set, map) {
  if (isRt()) { S.rtSelPref = set; if (map !== undefined) S.rtMapPref = map; }
  else { S.selPref = set; if (map !== undefined) S.mapPref = map; }
}
function setTicked(id, on) {
  const set = new Set(tickedSet()); on ? set.add(pid(id)) : set.delete(pid(id));
  setPref(set); onSelectionChange();
}
/** tick a model (if needed) and put it on the map, in one redraw */
function tickAndMap(id) {
  const set = new Set(tickedSet()); set.add(pid(id)); setPref(set, pid(id)); onSelectionChange();
}
function pickMapModel(id) {
  if (!id || !isTicked(id)) return;
  if (isRt()) S.rtMapPref = pid(id); else S.mapPref = pid(id);
  onSelectionChange();
}
/** after a tick or a map pick: map models, header button, map menu, storage, panels */
function onSelectionChange() {
  S.mapModel = resolveMapModel('cases'); S.rtMapModel = resolveMapModel('rt');
  refreshModelBtn(); buildMapModelSel(); saveLayout(); sync();
}
function loadModels(q) {
  try { const st = JSON.parse(localStorage.getItem(MODELS_KEY) || 'null');
    if (st) { S.modelsNewest = st.newest || null; if (Array.isArray(st.models)) S.selPref = new Set(st.models.map(String)); if (typeof st.map === 'string') S.mapPref = st.map;
      const r = st.rt || {}; if (Array.isArray(r.models)) S.rtSelPref = new Set(r.models.map(String)); if (typeof r.map === 'string') S.rtMapPref = r.map; } } catch (e) { /* fine */ }
  const list = x => new Set(x === 'none' ? [] : x.split(',').map(y => y.trim()).filter(Boolean));
  const ms = q.get('models'), mp = q.get('mapmodel'), rms = q.get('rtmodels'), rmp = q.get('rtmapmodel');
  if (ms != null) { S.selPref = list(ms); S.layout.fromURL = S.modelsLinked = true; }
  if (mp) { S.mapPref = mp.trim(); S.layout.fromURL = S.modelsLinked = true; }
  if (rms != null) { S.rtSelPref = list(rms); S.layout.fromURL = S.rtModelsLinked = true; }
  if (rmp) { S.rtMapPref = rmp.trim(); S.layout.fromURL = S.rtModelsLinked = true; }
}
function saveModels() {
  const rt = S.rtSelPref || S.rtMapPref ? { models: S.rtSelPref ? [...S.rtSelPref] : null, map: S.rtMapPref } : undefined;
  try { if (S.selPref || S.mapPref || rt) localStorage.setItem(MODELS_KEY, JSON.stringify({ models: S.selPref ? [...S.selPref] : null, map: S.mapPref, newest: newestRound(), rt }));
    else localStorage.removeItem(MODELS_KEY); } catch (e) { /* fine */ }
}
/** weeks with model output from any model/location in the current round, oldest first */
function roundWeeks() {
  const set = new Set();
  roundModels().forEach(id => Object.values(S.round.models[id].locations).forEach(l => l.weeks.forEach(w => set.add(w))));
  return [...set].sort();
}
/** offset of a week from the reference date, in weeks (negative = nowcast week) */
function weekRel(w) { return S.roundRef && w ? Math.round((Date.parse(w) - Date.parse(S.roundRef)) / 6048e5) : null; }
function weekKind(w) { const r = weekRel(w); return r == null ? '' : r < 0 ? t('week.nowcastKind', { rel: weekRelLabel(w) }) : r === 0 ? t('week.fc0') : t('week.fcPos', { n: r }); }
/** "+1 wk", "wk 0", "−2 wk": offset of a week from the projections-from date */
function weekRelLabel(w) { const r = weekRel(w); return r == null ? '' : r === 0 ? t('week.h0') : t(r > 0 ? 'week.hPos' : 'week.hNeg', { n: Math.abs(r) }); }
/* ---- arrow steppers: prev/next buttons around a select, stepping over its enabled options ---- */
function wireStepper(selId) {
  const sel = $(selId), wrap = $(selId + 'Step'); if (!wrap || wrap.dataset.wired) return;
  wrap.dataset.wired = '1';
  wrap.querySelectorAll('.step').forEach(b => b.addEventListener('click', () => {
    const opts = [...sel.options].filter(o => !o.disabled && o.value), i = opts.indexOf(sel.selectedOptions[0]);
    const j = i + (+b.dataset.dir); if (j < 0 || j >= opts.length) return;
    sel.value = opts[j].value; sel.dispatchEvent(new Event('change', { bubbles: true }));
  }));
  sel.addEventListener('change', () => refreshStepper(selId));
  refreshStepper(selId);
}
function refreshStepper(selId) {
  const sel = $(selId), wrap = $(selId + 'Step'); if (!wrap) return;
  const opts = [...sel.options].filter(o => !o.disabled && o.value), i = opts.indexOf(sel.selectedOptions[0]);
  wrap.querySelector('[data-dir="-1"]').disabled = i <= 0;
  wrap.querySelector('[data-dir="1"]').disabled = i < 0 || i >= opts.length - 1;
}
function setMapWeek(w) {
  S.mapWeek = w; S.mapRel = weekRel(w) ?? 0;
  const sel = $('mapWeekSel'); if (sel.value !== w) sel.value = w;
  refreshStepper('mapWeekSel');   // also when set from code (weekly chart click, P(increase) jump)
  sync();
}
/** the Rt view's week (its own, so the case map week is untouched) */
function setRtWeek(w) {
  S.rtWeek = w; S.rtRel = weekRel(w) ?? 0;
  const sel = $('mapWeekSel'); if (sel.value !== w) sel.value = w;
  refreshStepper('mapWeekSel');
  sync();
}
/** the map's week menu for the current view: case weeks (nowcast / forecast groups) or the round's Rt weeks */
function buildMapWeekSel() {
  const sel = $('mapWeekSel'), R = S.roundRef;
  const opt = w => `<option value="${w}">${fmtDate(w, true)} · ${weekRelLabel(w)}</option>`;
  if (isRt()) {
    const ws = rtWeeks();
    sel.innerHTML = ws.map(opt).join('') || `<option value="">${t('map.noWeeks')}</option>`;
    sel.value = S.rtWeek || '';
  } else {
    // chronological, so the arrows step backwards/forwards in time; label = date plus offset from R
    const ws = roundWeeks(), fc = ws.filter(w => weekRel(w) >= 0), nc = ws.filter(w => weekRel(w) < 0);
    sel.innerHTML = (nc.length ? `<optgroup label="${t('map.nowcastWeeks')}">${nc.map(opt).join('')}</optgroup>` : '')
      + (fc.length ? `<optgroup label="${t('map.forecastWeeks')}">${fc.map(opt).join('')}</optgroup>` : '') || `<option value="">${t('map.noWeeks')}</option>`;
    sel.value = S.mapWeek || '';
  }
  const key = isRt() ? 'map.weekTitleRt' : 'map.weekTitle';
  sel.setAttribute('data-i18n-title', key); sel.title = t(key);
  wireStepper('mapWeekSel'); refreshStepper('mapWeekSel');
}

/* ---------- panel layout: resizable gutters, hideable panels, URL and per-browser persistence ----------
   State in S.layout: col = left column share of the grid width, row = weekly chart share of the column
   (null = lower-left panel sized to its content), hidden = subset of PANELS, tab = lower-left tab (LOWER_TABS). The CSS reads --col/--row
   and the no-… / custom-row classes; the ResizeObserver in wire() redraws whatever changes size. */
const LAYOUT_KEY = 'bdbv-layout', PANELS = ['weekly', 'cum', 'map'], COL_DEFAULT = 0.42;
const PANEL_KEY = { weekly: 'panels.weekly', cum: 'panels.cum', map: 'panels.map' };
const LOWER_TABS = ['trend', 'cum'];
/* views: case nowcasts/forecasts, or Rt (rt.js) with its own panels in the same grid slots (.casev / .rtv
   sections; hiding, sizes and gutters are shared), its own model ticks and map colouring */
const VIEWS = ['cases', 'rt'];
const PANEL_KEY_RT = { weekly: 'panels.rtTime', cum: 'panels.rtLoc', map: 'panels.map' };
const panelKey = p => (isRt() ? PANEL_KEY_RT : PANEL_KEY)[p];
const GUTTER = 14, MAP_MIN = 320, CUM_MIN = 110;
/** upper-left panel minimum: the Rt view stacks the Rt chart over an epidemic curve (style.css .ts.rtv) */
const tsMin = () => isRt() ? 340 : 260;
/** weekly-chart window {start, end}: ISO dates or the sentinels 'first' / 'last'; null when invalid */
function validWeeks(x) {
  if (!x || typeof x !== 'object') return null;
  const iso = /^\d{4}-\d{2}-\d{2}$/, s = x.start, e = x.end;
  if (!(s === 'first' || iso.test(s)) || !(e === 'last' || iso.test(e)) || s === e) return null;
  return { start: s, end: e };
}
function loadLayout() {
  const L = S.layout, q = new URLSearchParams(location.search);
  try { const st = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null');
    if (st) { if (st.col > 0 && st.col < 1) L.col = st.col; if (st.row > 0 && st.row < 1) L.row = st.row; (st.hidden || []).forEach(p => { if (PANELS.includes(p)) L.hidden.add(p); }); L.weeks = validWeeks(st.weeks); if (LOWER_TABS.includes(st.tab)) L.tab = st.tab; if (TREND_KEYS.includes(st.trend)) L.trend = st.trend; if (VIEWS.includes(st.view)) S.view = st.view; } } catch (e) { /* fine */ }
  const wk = q.get('weeks');
  if (wk != null) { const [a, b] = wk.split(','); const v = validWeeks({ start: (a || '').trim(), end: (b || '').trim() }); if (v) { L.weeks = v; L.fromURL = true; } }
  const tab = q.get('tab');
  if (LOWER_TABS.includes(tab)) { L.tab = tab; L.fromURL = true; }
  const view = q.get('view');
  if (VIEWS.includes(view)) { S.view = view; L.fromURL = true; }
  const thr = q.get('trend');
  if (TREND_KEYS.includes(thr)) { L.trend = thr; L.fromURL = true; }
  const panels = q.get('panels');
  if (panels != null) {
    const shown = panels === 'none' ? [] : panels.split(',').map(x => x.trim()).filter(p => PANELS.includes(p));
    if (panels === 'none' || shown.length) { L.hidden = new Set(PANELS.filter(p => !shown.includes(p))); L.fromURL = true; }
  }
  const split = q.get('split');
  if (split != null) {
    const [c, r] = split.split(',').map(parseFloat);
    if (c > 0 && c < 1) { L.col = c; L.fromURL = true; }
    if (r > 0 && r < 1) { L.row = r; L.fromURL = true; } else if (split.split(',').length > 1 && isNaN(r)) L.row = null;
  }
  loadModels(q);
}
const LAYOUT_PARAMS = ['panels', 'split', 'weeks', 'tab', 'trend', 'models', 'mapmodel', 'view', 'rtmodels', 'rtmapmodel'];
function saveLayout() {
  const L = S.layout; L.fromURL = false;
  try { localStorage.setItem(LAYOUT_KEY, JSON.stringify({ col: L.col, row: L.row, hidden: [...L.hidden], weeks: L.weeks, tab: L.tab, trend: L.trend, view: S.view })); } catch (e) { /* fine */ }
  saveModels();
  stripLayoutParams();   // the stored layout is now the truth; a reload must not re-seed from a shared link
}
function stripLayoutParams() {
  const u = new URL(location.href);
  if (!LAYOUT_PARAMS.some(k => u.searchParams.has(k))) return;
  LAYOUT_PARAMS.forEach(k => u.searchParams.delete(k));
  history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
}
/** CSS side only (safe before any data is loaded) */
function applyLayoutCSS() {
  const L = S.layout, h = L.hidden, grid = $('grid'), left = $('left');
  grid.style.setProperty('--col', L.col);
  left.classList.toggle('custom-row', L.row != null);
  if (L.row != null) left.style.setProperty('--row', L.row); else left.style.removeProperty('--row');
  grid.classList.toggle('no-weekly', h.has('weekly')); grid.classList.toggle('no-cum', h.has('cum')); grid.classList.toggle('no-map', h.has('map'));
  grid.classList.toggle('no-left', h.has('weekly') && h.has('cum'));
  grid.classList.toggle('all-hidden', h.size === PANELS.length);
  setToggle('lowerTabs', 't', L.tab);
  document.querySelectorAll('#lowerTabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === L.tab));
  $('trendThrWrap').classList.toggle('hidden', L.tab !== 'trend'); $('trendThr').value = L.trend;
  document.body.classList.toggle('view-rt', isRt());
  // the view menu in the header sentence "Projections of [Cases|Rt] from …"
  $('viewSel').value = S.view; sizeViewSel();
  const tag = document.querySelector('.tagline'); tag.setAttribute('data-i18n', isRt() ? 'hdr.subtitleRt' : 'hdr.subtitle'); tag.textContent = t(tag.getAttribute('data-i18n'));
  $('vsplit').setAttribute('aria-valuenow', Math.round(L.col * 100));
  $('hsplit').setAttribute('aria-valuenow', Math.round((L.row == null ? rowFraction() : L.row) * 100));
}
/** full application after a user action or on startup: CSS, controls, map recovery, redraw, save */
function applyLayout(user) {
  const wasMapHidden = $('grid').classList.contains('no-map');
  applyLayoutCSS();
  buildPanelsMenu(); refreshPanelButtons();
  if (user) saveLayout();
  if (map && wasMapHidden && !S.layout.hidden.has('map')) { map.invalidateSize({ animate: false }); applyPendingFit(); }
  if (S.obsRound) sync();
}
function setHidden(panel, hidden) { if (hidden) S.layout.hidden.add(panel); else S.layout.hidden.delete(panel); applyLayout(true); }
function resetLayout() {
  S.layout.col = COL_DEFAULT; S.layout.row = null; S.layout.hidden = new Set(); S.layout.weeks = null; S.layout.tab = 'trend'; S.layout.trend = TREND_DEFAULT;
  S.selPref = null; S.mapPref = null; S.rtSelPref = null; S.rtMapPref = null;
  if (S.manifest) { S.mapModel = resolveMapModel('cases'); S.rtMapModel = resolveMapModel('rt'); buildModelDropdown(); buildMapModelSel(); }
  applyLayout(true);
  try { localStorage.removeItem(LAYOUT_KEY); localStorage.removeItem(MODELS_KEY); } catch (e) { /* fine */ }
  stripLayoutParams();
}
function layoutURL() {
  const L = S.layout, u = new URL(location.href), shown = PANELS.filter(p => !L.hidden.has(p));
  u.searchParams.set('panels', shown.length ? shown.join(',') : 'none');
  u.searchParams.set('split', L.row == null ? L.col.toFixed(2) : `${L.col.toFixed(2)},${L.row.toFixed(2)}`);
  u.searchParams.delete('weeks');
  if (L.weeks) u.searchParams.set('weeks', `${L.weeks.start},${L.weeks.end}`);
  u.searchParams.set('tab', L.tab);   // always: the recipient's own stored tab must not win
  u.searchParams.set('trend', L.trend);
  const ticked = [...tickedSet('cases')], rtTicked = [...tickedSet('rt')];   // always too, for the same reason
  u.searchParams.set('models', ticked.length ? ticked.join(',') : 'none');
  u.searchParams.delete('mapmodel');
  if (S.mapModel) u.searchParams.set('mapmodel', prefId(S.mapModel, 'cases'));
  u.searchParams.set('view', S.view);
  u.searchParams.set('rtmodels', rtTicked.length ? rtTicked.join(',') : 'none');
  u.searchParams.delete('rtmapmodel');
  if (S.rtMapModel) u.searchParams.set('rtmapmodel', prefId(S.rtMapModel, 'rt'));
  u.searchParams.delete('preview');   // a copied link never switches preview features on for its recipient
  return u.toString();
}
/* geometry helpers: fractions are relative to the grid content width (what the CSS percentage resolves
   against) and to the free height of the left column (its height minus the gutter) */
function gridWidth() { const g = $('grid'), cs = getComputedStyle(g); return g.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); }
function leftFree() { return $('left').clientHeight - GUTTER; }
function rowFraction() { const f = leftFree(); return f > 0 ? document.querySelector(isRt() ? '.ts.rtv' : '.ts.casev').offsetHeight / f : 0.6; }
function clampCol(v) {
  const w = gridWidth(), leftMin = parseFloat(getComputedStyle($('grid')).getPropertyValue('--left-min')) || 420;
  if (!(w > leftMin + GUTTER + MAP_MIN)) return Math.min(Math.max(v, 0.2), 0.8);
  return Math.min(Math.max(v, leftMin / w), (w - GUTTER - MAP_MIN) / w);
}
function clampRow(v) {
  const f = leftFree(), tm = tsMin(); if (!(f > tm + CUM_MIN)) return Math.min(Math.max(v, 0.2), 0.85);
  return Math.min(Math.max(v, tm / f), (f - CUM_MIN) / f);
}
/** drag / keyboard handling for a gutter; set() receives the new fraction, done() runs when a gesture ends */
function splitter(el, axis, { get, set, done, reset }) {
  let start = null;
  const pos = e => axis === 'col' ? e.clientX : e.clientY;
  const extent = () => axis === 'col' ? gridWidth() : leftFree();
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault(); el.setPointerCapture(e.pointerId);
    start = { p: pos(e), v: get() }; el.classList.add('active'); document.body.classList.add('resizing', 'resizing-' + axis);
  });
  el.addEventListener('pointermove', e => { if (start) set(start.v + (pos(e) - start.p) / extent()); });
  const end = () => { if (!start) return; start = null; el.classList.remove('active'); document.body.classList.remove('resizing', 'resizing-' + axis); done(); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('dblclick', reset);
  el.addEventListener('keydown', e => {
    const step = { ArrowLeft: -0.02, ArrowUp: -0.02, ArrowRight: 0.02, ArrowDown: 0.02 }[e.key];
    if (step != null) { set(get() + step); done(); e.preventDefault(); }
    else if (e.key === 'Home' || e.key === 'End') { reset(); e.preventDefault(); }
  });
}
function wireLayout() {
  splitter($('vsplit'), 'col', {
    get: () => S.layout.col,
    set: v => { S.layout.col = clampCol(v); $('grid').style.setProperty('--col', S.layout.col); $('vsplit').setAttribute('aria-valuenow', Math.round(S.layout.col * 100)); },
    done: () => { saveLayout(); if (map) map.invalidateSize(); },
    reset: () => { S.layout.col = COL_DEFAULT; applyLayout(true); },
  });
  splitter($('hsplit'), 'row', {
    get: () => S.layout.row == null ? rowFraction() : S.layout.row,
    set: v => { S.layout.row = clampRow(v); $('left').classList.add('custom-row'); $('left').style.setProperty('--row', S.layout.row); $('hsplit').setAttribute('aria-valuenow', Math.round(S.layout.row * 100)); },
    done: saveLayout,
    reset: () => { S.layout.row = null; applyLayout(true); },
  });
  document.querySelectorAll('.pbtn.hide').forEach(b => b.addEventListener('click', () => { setHidden(b.dataset.panel, true); $('panelsBtn').focus(); }));
  $('showPanels').addEventListener('click', resetLayout);
  document.querySelectorAll('#lowerTabs button').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.t === S.layout.tab) return;
    S.layout.tab = b.dataset.t; applyLayoutCSS(); saveLayout(); drawLower(); }));
  const btn = $('panelsBtn'), panel = $('panelsPanel');
  btn.addEventListener('click', e => { e.stopPropagation(); document.querySelectorAll('.ddpanel.open').forEach(p => { if (p !== panel) p.classList.remove('open'); }); panel.classList.toggle('open'); btn.setAttribute('aria-expanded', panel.classList.contains('open')); });
  document.addEventListener('click', e => { if (!panel.contains(e.target) && e.target !== btn) { panel.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); } });
}
function buildPanelsMenu() {
  const panel = $('panelsPanel'), L = S.layout;
  panel.innerHTML = PANELS.map(p => `<label><input type="checkbox" value="${p}" ${L.hidden.has(p) ? '' : 'checked'}>${t(panelKey(p))}</label>`).join('')
    + `<button type="button" class="item" id="layoutReset">${t('panels.reset')}</button><button type="button" class="item" id="layoutCopy">${t('panels.copy')}</button>`;
  panel.querySelectorAll('input').forEach(cb => cb.addEventListener('change', () => setHidden(cb.value, !cb.checked)));
  $('layoutReset').addEventListener('click', resetLayout);
  $('layoutCopy').addEventListener('click', async e => {
    const url = layoutURL(), b = e.currentTarget;
    try { await navigator.clipboard.writeText(url); b.textContent = t('panels.copied'); setTimeout(() => { b.textContent = t('panels.copy'); }, 1500); }
    catch (err) { window.prompt(t('panels.copy'), url); }
  });
}
function refreshPanelButtons() {
  document.querySelectorAll('.pbtn.hide').forEach(b => {
    const label = t('panels.hide', { name: t(b.dataset.label || PANEL_KEY[b.dataset.panel]) });
    b.title = label; b.setAttribute('aria-label', label);
  });
}
/* Preview features. The /preview/ copy of the site (same code, same data as the root) is marked by the
   assembler with the gate hash in <meta name="bdbv-preview">; ?preview=1 on the root turns the features on
   for that page load only (not stored, not copied into shared links). Convention for a feature under
   development: JS checks S.preview where it builds or draws; markup-only pieces carry data-preview (hidden
   by CSS unless body.preview); anything it persists (localStorage keys, extra layout fields, URL params)
   must be ignored harmlessly by the root; its strings exist in both languages. Release = drop the check. */
{
  const pm = document.querySelector('meta[name="bdbv-preview"]'), c = pm ? pm.content.trim() : '';
  if (c && !/^[0-9a-f]{64}$/.test(c)) console.warn('bdbv-preview marker is not a SHA-256 hash; treating this copy as the live site');
  S.previewHash = /^[0-9a-f]{64}$/.test(c) ? c : null;
  S.previewCopy = !!S.previewHash;
  S.preview = S.previewCopy || new URLSearchParams(location.search).get('preview') === '1';
  document.body.classList.toggle('preview', S.preview);
}
loadLayout(); applyLayoutCSS();   // before the first paint; scripts run after the DOM is parsed

/* ---------- loading ---------- */
async function getJSON(path) {
  if (S.cache[path]) return S.cache[path];
  const r = await fetch(path, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return (S.cache[path] = await r.json());
}
/* Preview copy: what /preview/ was built from (status.json: ok, source, branch, commit, built, run_url,
   reason). Built from the preview branch: "branch preview @ sha, built ...". Fallback to main's code
   (branch missing or its build failed): the lead sentence is replaced by a notice and, on a failed
   build, a link to the Actions run. Text goes in through textContent, never innerHTML. */
function renderPreviewStatus() {
  const st = S.previewStatus, el = $('previewStatus'), lead = $('previewLead');
  if (!st || !el) return;
  el.textContent = '';
  const d = st.built ? `${fmtDate(st.built.slice(0, 10))} ${st.built.slice(11, 16)} UTC` : '';
  if (st.ok) { lead.classList.remove('hidden'); el.textContent = t('banner.previewBuilt', { branch: st.branch || 'preview', commit: st.commit || '?', d }); return; }
  lead.classList.add('hidden');
  if (st.reason === 'no preview branch') { el.textContent = t('banner.previewNoBranch'); return; }
  el.textContent = t('banner.previewBroken', { d });
  if (typeof st.run_url === 'string' && st.run_url.startsWith('https://github.com/')) {
    const a = document.createElement('a'); a.href = st.run_url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = t('banner.previewRun');
    el.appendChild(a); el.appendChild(document.createTextNode(' · '));
  }
}
/* Preview gate: a phrase whose SHA-256 the assembler wrote into the page, remembered per browser. It only
   keeps people from stumbling onto unfinished features; nothing on a static site is secret. */
const GATE_KEY = 'bdbv-preview-unlocked';
try { localStorage.removeItem('bdbv-mock-unlocked'); } catch (e) { /* fine */ }   // key of the former synthetic copy
async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function gate(hash) {
  let have = null; try { have = localStorage.getItem(GATE_KEY); } catch (e) { /* storage blocked: ask every time */ }
  if (have === hash) return Promise.resolve();
  const g = $('gate'), inp = $('gateInput'), err = $('gateErr');
  g.classList.remove('hidden'); inp.focus();
  return new Promise(resolve => {
    const go = async () => {
      if (!(crypto && crypto.subtle)) { err.textContent = t('gate.https'); return; }
      if (await sha256(inp.value.trim()) === hash) {
        try { localStorage.setItem(GATE_KEY, hash); } catch (e) { /* fine */ }
        g.classList.add('hidden'); resolve();
      } else { err.textContent = t('gate.wrong'); inp.select(); }
    };
    $('gateBtn').addEventListener('click', go);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  });
}
/* Language: English and French. The choice is remembered per browser; ?lang=xx in the URL overrides it. */
const LANG_KEY = 'bdbv-lang';
function setLang(lang, store) {
  LANG = I18N[lang] ? lang : 'en';
  if (store) { try { localStorage.setItem(LANG_KEY, LANG); } catch (e) { /* fine */ } }
  setToggle('langToggle', 'lang', LANG);
  applyStatic(); sizeViewSel();
  renderPreviewStatus();
  if (S.manifest) buildHeader();
  setBasemap(LANG);
  if (S.obsRound) afterRound();
}
/** header selectors and footer provenance; re-run on a language change, keeping the current selection */
function buildHeader() {
  const manifest = S.manifest, rs = $('roundSel');
  rs.innerHTML = manifest.rounds.slice().reverse().map(r =>
    `<option value="${r.reference_date}">${fmtDate(r.reference_date, true)}</option>`).join('')
    || `<option value="">${t('hdr.noRounds')}</option>`;
  rs.value = S.roundRef || '';
  wireStepper('roundSel'); refreshStepper('roundSel');
  const ls = $('locSel'), nat = locInfo(NATIONAL) || { total: 0 };
  ls.innerHTML = `<option value="${NATIONAL}">${t('loc.nationalOpt')}${nat.total ? ` (${fmtN(nat.total)})` : ''}</option>` +
    provinces().map(l => `<option value="${l.code}">${l.name}${l.total ? ` (${fmtN(l.total)})` : ''}</option>`).join('');
  ls.value = locProvince(S.location) || NATIONAL;
  buildZoneSelect(locProvince(S.location));
  // separate spans so the footer wraps between items, not mid-sentence
  $('footProv').innerHTML = [t('foot.hub', { repo: manifest.hub.repo, branch: manifest.hub.branch, commit: manifest.hub.commit }),
    t('foot.latest', { d: `<b>${manifest.latest_as_of}</b>` }), t('foot.built', { d: manifest.generated_at.replace('T', ' ').replace('Z', ' UTC') })].filter(Boolean).map(x => `<span>${x}</span>`).join('');
  buildPanelsMenu(); refreshPanelButtons();
}
async function init() {
  const [manifest, models, geoProv] = await Promise.all([
    getJSON('data/manifest.json'), getJSON('data/models.json'), getJSON('data/geo/provinces.json')]);
  S.manifest = manifest; S.models = models; S.geoProv = geoProv;
  manifest.locations.forEach(l => { S.locIndex[l.code] = l; });
  // stored ticks are for the rounds out when they were made: a newly published round starts from the defaults
  if (S.modelsNewest !== newestRound()) {
    if (!S.modelsLinked) { S.selPref = null; S.mapPref = null; }
    if (!S.rtModelsLinked) { S.rtSelPref = null; S.rtMapPref = null; }
    saveModels();
  }
  const known = id => id === ENS_TOKEN || !!models[id];   // stored or linked ids of models no longer in the data are dropped
  if (S.selPref) S.selPref = new Set([...S.selPref].filter(known));
  if (S.mapPref && !known(S.mapPref)) S.mapPref = null;
  if (S.rtSelPref) S.rtSelPref = new Set([...S.rtSelPref].filter(known));
  if (S.rtMapPref && !known(S.rtMapPref)) S.rtMapPref = null;
  // the Rt view is offered once some round has Rt estimates
  const anyRt = manifest.rounds.some(r => r.rt);
  $('viewSel').classList.toggle('hidden', !anyRt); $('viewFixed').classList.toggle('hidden', anyRt);   // no Rt anywhere: plain "Cases"
  if (!anyRt && isRt()) { S.view = 'cases'; applyLayoutCSS(); }
  S.ensembleId = manifest.ensemble_model_id && models[manifest.ensemble_model_id] ? manifest.ensemble_model_id : null;
  S.ensembleSource = S.ensembleId ? (manifest.ensemble_source || 'hub') : null;
  // blue for every id that is an ensemble in some round (hub model and/or dashboard pool, cases or Rt)
  const firstSeen = {};
  [...(manifest.rounds || [])].sort((a, b) => a.reference_date.localeCompare(b.reference_date))
    .forEach(r => (r.models || []).forEach(id => { firstSeen[id] = firstSeen[id] || r.reference_date; }));
  S.colors = assignColors(models, [manifest.ensemble_model_id, ...(manifest.rounds || []).flatMap(r => [r.ensemble_model_id, r.rt_ensemble_model_id])].filter(id => id && models[id]), firstSeen);
  S.obsLatest = await getJSON(`data/observed/${manifest.latest_as_of}.json`);
  $('previewBadge').classList.toggle('hidden', !S.preview);
  if (S.previewCopy) {
    $('previewBanner').classList.remove('hidden');
    $('liveLink').classList.toggle('hidden', !/\/preview\/?$/.test(location.pathname.replace(/index\.html$/, '')));
    // what this copy was built from (written by the Action next to the page); not awaited
    getJSON('status.json').then(st => { S.previewStatus = st; renderPreviewStatus(); }).catch(() => {});
  }
  // language (before the gate so the gate card is already translated)
  $('langToggle').classList.remove('hidden');
  const q = new URLSearchParams(location.search).get('lang');
  let stored = null; try { stored = localStorage.getItem(LANG_KEY); } catch (e) { /* fine */ }
  document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); setLang(b.dataset.lang, true); }));
  setLang(q || stored || 'en', !!q);   // a ?lang= link is remembered like a click
  if (S.previewCopy) await gate(S.previewHash);

  initMap();
  wire();
  if (manifest.rounds.length) await loadRound(manifest.rounds[0].reference_date);
  else { S.round = null; S.obsRound = S.obsLatest; afterRound(); }
}
async function loadRound(ref) {
  S.roundRef = ref;
  const info = S.manifest.rounds.find(r => r.reference_date === ref);
  const [round, obs] = await Promise.all([getJSON(`data/rounds/${ref}.json`), getJSON(`data/observed/${info.as_of}.json`)]);
  S.round = round; S.obsRound = obs;
  setEnsemble(info);
  afterRound();
}
/** the ensemble a round shows: its own entry (hub model or dashboard pool), else the manifest-wide one */
function setEnsemble(info) {
  const id = (info && 'ensemble_model_id' in info) ? info.ensemble_model_id : S.manifest.ensemble_model_id;
  S.ensembleId = id && S.models[id] && S.round && S.round.models[id] ? id : null;
  S.ensembleSource = S.ensembleId ? ((info && info.ensemble_source) || S.manifest.ensemble_source || 'hub') : null;
  // the Rt ensemble (rt.js): only from the round's own entry, and only when it has Rt in the round file
  const rid = info && info.rt_ensemble_model_id, rm = rid && S.round && S.round.models[rid];
  S.rtEnsembleId = rm && rm.rt && S.models[rid] ? rid : null;
  S.rtEnsembleSource = S.rtEnsembleId ? (info.rt_ensemble_source || 'dashboard') : null;
}
function afterRound() {
  // ticked models carry over between rounds (see the model-selection block); the map follows them
  S.mapModel = resolveMapModel('cases'); S.rtMapModel = resolveMapModel('rt');
  buildModelDropdown(); buildMapModelSel(); buildTrendThrSel();
  // mapped weeks: keep the same offset from the reference date across rounds, default week 0 (Rt: the
  // reference week, else the latest Rt week before it)
  const ws = roundWeeks(), R = S.roundRef, want = R ? addDays(R, 7 * S.mapRel) : null;
  S.mapWeek = ws.includes(want) ? want : ws.includes(R) ? R : ws[ws.length - 1] || null;
  const rws = rtWeeks(), rwant = R ? addDays(R, 7 * S.rtRel) : null;
  S.rtWeek = rws.includes(rwant) ? rwant : rws.includes(R) ? R : rws.filter(w => !R || w <= R).pop() || rws[rws.length - 1] || null;
  // ...on a week the Rt map model has (e.g. the ensemble at week 0 when the stored offset is -1): its nearest
  const mws = S.rtMapModel ? rtWeeks(S.rtMapModel) : [];
  if (S.rtWeek && mws.length && !mws.includes(S.rtWeek))
    { const gap = w => Math.abs(Date.parse(w) - Date.parse(S.rtWeek)); S.rtWeek = mws.reduce((b, w) => gap(w) < gap(b) ? w : b); }
  buildMapWeekSel();
  const ri = S.manifest.rounds.find(r => r.reference_date === S.roundRef);
  $('roundInfo').textContent = ri ? t('hdr.roundInfo', { d: fmtDate(ri.as_of) }).replace(/\.\.$/, '.') : '';   // FR dates end in "nov."
  $('roundSel').value = S.roundRef || ''; refreshStepper('roundSel');
  buildDrawer();
  sync();
}

/* ---------- controls ---------- */
/** header Models menu: ensemble first, then team models; rows greyed (still tickable) where a model did not submit the location */
function buildModelDropdown() {
  const panel = $('modelPanel'), ms = viewModels(), rt = isRt();
  const avail = new Set(ms.filter(m => rt ? rtLoc(m, S.location) : modelLoc(m, S.location))), ec = rt ? null : ensCounts(S.location);
  const hint = rt ? (S.rtEnsembleId && ms.includes(S.rtEnsembleId) ? `<div class="hint">${t('dd.hintRtEns', { n: (S.models[S.rtEnsembleId] || {}).min_models || 2 })}</div>` : '')
    : S.ensembleId && ms.includes(S.ensembleId) ? `<div class="hint">${t('dd.hintEns')}${ec && ec.n_models ? ` · ${t('dd.hintEnsN', { n: ec.n_models, loc: locName(S.location) })}` : ''}</div>` : '';
  panel.innerHTML = hint + ms.map(id => {
    const isEns = id === ensId(), dis = !avail.has(id);
    const sw = rt ? rtGlyph(modelColor(id)) : isEns ? `<span class="sw" style="border:1.5px dashed ${modelColor(id)};background:transparent"></span>`
                     : `<span class="sw" style="background:${modelColor(id)}"></span>`;
    return `<label class="${dis ? 'disabled' : ''}" title="${dis ? t(rt ? 'dd.noRt' : 'dd.noSub', { loc: locName(S.location) }) : ''}"><input type="checkbox" value="${id}" ${isTicked(id) ? 'checked' : ''}>${sw}${isEns && !rt ? ensLabelN(S.location) : modelLabel(id)}</label>`;
  }).join('') || `<div class="hint">${t(rt ? 'dd.noneRt' : 'dd.none')}</div>`;
  panel.insertAdjacentHTML('beforeend', `<button type="button" class="item" id="aboutModels">${t('hdr.models')}</button>`);
  panel.querySelectorAll('input').forEach(cb => cb.addEventListener('change', () => setTicked(cb.value, cb.checked)));
  $('aboutModels').addEventListener('click', () => { panel.classList.remove('open'); $('modelBtn').setAttribute('aria-expanded', 'false'); toggleDrawer(true); });
  refreshModelBtn();
}
/** button label from the ticked models of the round (not the location, so it stays put when the location changes) */
function refreshModelBtn() {
  const ms = viewModels(), ens = ensId() && ms.includes(ensId()) ? ensId() : null;
  const all = ms.filter(id => id !== ens), teams = all.filter(id => isTicked(id));
  let label;
  if (ens && isTicked(ens)) label = teams.length ? tn('dd.plus', teams.length) : t('dd.ens');
  else label = teams.length === 0 ? t('dd.noneSel') : teams.length === 1 ? modelLabel(teams[0]) : teams.length === all.length ? t('dd.all') : tn('dd.nModels', teams.length);
  $('modelBtn').textContent = label + ' ▾';
}
/** map model menu: the ticked models only */
function buildMapModelSel() {
  const sel = $('mapModelSel'), ms = selectedModels();
  sel.innerHTML = ms.map(id => `<option value="${id}">${modelLabel(id)}</option>`).join('') || `<option value="">${t(viewModels().length ? 'dd.noneSel' : isRt() ? 'map.noRtModels' : 'map.noModels')}</option>`;
  sel.disabled = !ms.length;
  sel.value = curMapModel() || '';
}
/** clicks on a [data-model] element inside el (legend chips, chart rows) put that model on the map */
/** pin marking the model shown on the map */
const MAP_PIN = '<svg class="pin" width="9" height="11" viewBox="0 0 9 11" aria-hidden="true"><path d="M4.5 0.6a3.9 3.9 0 0 0-3.9 3.9c0 2.9 3.9 6 3.9 6s3.9-3.1 3.9-6a3.9 3.9 0 0 0-3.9-3.9z" fill="currentColor"/><circle cx="4.5" cy="4.5" r="1.4" fill="#fff"/></svg>';
/** ribbon above the footer: every model of the round with its colour, whatever panels are shown; unticked
   models greyed. Click ticks/unticks, double click puts the model on the map (wired in wire()) */
function drawRibbon() {
  const ms = viewModels(), loc = S.location, rt = isRt();
  $('modelRibbon').classList.toggle('hidden', !ms.length);
  $('ribbonChips').innerHTML = ms.map(id => {
    const ens = id === ensId(), none = !(rt ? rtLoc(id, loc) : modelLoc(id, loc));
    const sw = rt ? rtGlyph(modelColor(id)) : ens ? '<i style="border:1.5px dashed var(--median);background:transparent"></i>' : `<i style="background:${modelColor(id)}"></i>`;
    const inner = sw + (ens && !rt ? ensLabelN(loc) : modelLabel(id));
    const on = isTicked(id), mapped = id === curMapModel();
    const tip = (none ? t(rt ? 'ribbon.noRt' : 'ribbon.noOutput', { loc: locName(loc) }) + ' ' : '') + t(mapped ? 'ribbon.tipMapped' : on ? 'ribbon.tipOn' : 'ribbon.tipOff');
    return `<span class="chip pick${on ? '' : ' off'}${mapped ? ' onmap' : ''}${none ? ' nodata' : ''}" data-model="${id}" role="checkbox" aria-checked="${on}" tabindex="0" title="${tip}">${inner}${mapped ? MAP_PIN : ''}</span>`;
  }).join('');
}
function wireMapPick(el, keys) {
  const go = e => { const c = e.target.closest('[data-model]'); if (!c) return false;
    const id = c.dataset.model, focused = keys && document.activeElement === c; pickMapModel(id);
    if (focused) { const n = el.querySelector(`[data-model="${CSS.escape(id)}"]`); if (n) n.focus(); }
    return true; };
  el.addEventListener('click', go);
  if (keys) el.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && go(e)) e.preventDefault(); });
}
function setToggle(groupId, attr, value) {
  document.querySelectorAll(`#${groupId} button`).forEach(b => b.classList.toggle('active', b.dataset[attr] === value));
}
function wire() {
  $('roundSel').addEventListener('change', e => loadRound(e.target.value));
  $('locSel').addEventListener('change', e => { S.location = e.target.value; onLocationChange(); });
  $('hzSel').addEventListener('change', e => { S.location = e.target.value || locProvince(S.location) || NATIONAL; onLocationChange(); });
  document.querySelectorAll('#layerToggle button').forEach(b => b.addEventListener('click', () => setLayer(b.dataset.l, b.dataset.l === 'hz' ? locProvince(S.location) : null)));
  $('mapWeekSel').addEventListener('change', e => (isRt() ? setRtWeek : setMapWeek)(e.target.value));
  $('viewSel').addEventListener('change', e => setView(e.target.value));
  document.querySelectorAll('#rtMetricToggle button').forEach(b => b.addEventListener('click', () => { S.rtMetric = b.dataset.r; setToggle('rtMetricToggle', 'r', S.rtMetric); drawMap(); }));
  document.querySelectorAll('#metricToggle button').forEach(b => b.addEventListener('click', () => { S.mapMetric = b.dataset.m; setToggle('metricToggle', 'm', S.mapMetric);
    // P(increase) exists for weeks 0 to +3 only: from another week, go to week 0 (or the first week after it)
    if (S.mapMetric === 'increase' && S.roundRef && !mapInTrendWeeks()) { const w = roundWeeks().find(x => x >= S.roundRef); if (w) return setMapWeek(w); }
    drawMap(); }));
  $('mapModelSel').addEventListener('change', e => pickMapModel(e.target.value));
  $('trendThr').addEventListener('change', e => { S.layout.trend = e.target.value; saveLayout(); drawLower(); drawMap(); });
  { // header Models menu: opens under its button, shifted left when it would run off the window
    const btn = $('modelBtn'), panel = $('modelPanel');
    btn.addEventListener('click', e => { e.stopPropagation(); document.querySelectorAll('.ddpanel.open').forEach(p => { if (p !== panel) p.classList.remove('open'); });
      panel.style.left = ''; panel.classList.toggle('open'); btn.setAttribute('aria-expanded', panel.classList.contains('open'));
      if (panel.classList.contains('open')) { const r = panel.getBoundingClientRect(), over = r.right - (window.innerWidth - 12);
        if (over > 0) panel.style.left = `${-Math.min(over, r.left - 12)}px`; } });
    document.addEventListener('click', e => { if (!panel.contains(e.target) && e.target !== btn) { panel.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); } });
  }
  { // ribbon: a click ticks/unticks a model, a double click (ticks it and) puts it on the map; the single
    // click waits a moment so a double click does not toggle first. Keys: Space ticks/unticks, Enter maps.
    const rib = $('modelRibbon'); let timer = null;
    const act = (id, map, refocus) => { clearTimeout(timer); timer = null;
      if (map) tickAndMap(id); else setTicked(id, !isTicked(id));
      buildModelDropdown();
      if (refocus) { const n = rib.querySelector(`[data-model="${CSS.escape(id)}"]`); if (n) n.focus(); } };
    rib.addEventListener('click', e => { const c = e.target.closest('[data-model]'); if (!c) return;
      const id = c.dataset.model;
      if (e.detail >= 2) act(id, true, false);
      else { clearTimeout(timer); timer = setTimeout(() => act(id, false, false), 250); } });
    rib.addEventListener('keydown', e => { const c = e.target.closest('[data-model]'); if (!c) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); act(c.dataset.model, e.key === 'Enter', true); } });
  }
  wireMapPick($('cumChart'), false);
  wireMapPick($('rtChart'), false);
  wireMapPick($('rtLegend'), false);
  $('drawerClose').addEventListener('click', () => toggleDrawer(false));
  $('drawerBg').addEventListener('click', () => toggleDrawer(false));
  window.addEventListener('resize', drawLeft);
  wireLayout(); wireBrush('tsBrush', drawTS); wireBrush('rtBrush', drawRtTime);
  // panels change height when their headers wrap or a gutter is dragged; redraw charts when their drawing
  // area resizes. While dragging, the map keeps its origin fixed (no pan) and is settled on pointer-up.
  let raf = null;
  const ro = new ResizeObserver(() => { if (raf) return; raf = requestAnimationFrame(() => { raf = null; drawLeft();
    if (map && !S.layout.hidden.has('map')) map.invalidateSize(document.body.classList.contains('resizing') ? { pan: false, animate: false } : undefined); }); });
  document.querySelectorAll('.ts .bd, .cum .bd').forEach(el => ro.observe(el)); ro.observe(document.getElementById('map'));
}
/** zone dropdown: hidden for the country, otherwise "whole province" plus its zones by cumulative cases */
function buildZoneSelect(prov) {
  const sel = $('hzSel');
  if (!prov) { sel.classList.add('hidden'); sel.innerHTML = ''; return; }
  const zs = zonesOf(prov);
  sel.innerHTML = `<option value="">${t('loc.wholeProvince')}</option>` +
    zs.map(z => `<option value="${z.code}">${z.name}${z.total ? ` (${fmtN(z.total)})` : ''}</option>`).join('');
  sel.classList.toggle('hidden', !zs.length);
  sel.value = isZone(S.location) ? S.location : '';
}
let lastProv = null;
function onLocationChange() {
  const prov = locProvince(S.location);
  $('locSel').value = prov || NATIONAL;
  buildZoneSelect(prov);
  buildModelDropdown();
  // a zone selection switches the map to the zone layer and zooms to its province; on the zone layer a
  // change of province refocuses the map
  const provChanged = prov !== lastProv; lastProv = prov;
  if (isZone(S.location) && S.mapLayer !== 'hz') { setLayer('hz', prov); return; }
  if (provChanged && S.mapLayer === 'hz') fitProvince(prov);
  sync();
}
function selectLocation(code) { S.location = code; onLocationChange(); }
/** lower-left panel of the cases view: the Trend tab (trend.js) or the cumulative tab (cumulative.js) */
function drawLower() {
  if (isRt()) return;   // also called when the trend presets arrive
  if (S.layout.tab === 'trend') return drawTrend();
  $('trendLegend').innerHTML = '';
  drawCum();
}
/** the left column of the current view */
function drawLeft() { if (isRt()) { drawRtTime(); drawRtLoc(); } else { drawTS(); drawLower(); } }
function sync() { drawRibbon(); drawLeft(); drawMap(); }   // ribbon first: the charts measure after it
/** switch between the cases and Rt views (same round and location) */
/** the view menu is as wide as the chosen option (a select is otherwise as wide as its longest one) */
function sizeViewSel() {
  const sel = $('viewSel'), cs = getComputedStyle(sel), opt = sel.options[sel.selectedIndex];
  if (!opt) return;
  _mctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  sel.style.width = `${Math.ceil(_mctx.measureText(opt.textContent).width) + 20}px`;   // + padding and caret
}
function setView(v) {
  if (!VIEWS.includes(v) || v === S.view) return;
  S.view = v; hideTip();
  applyLayoutCSS(); buildPanelsMenu(); refreshPanelButtons();
  buildModelDropdown(); buildMapModelSel(); buildMapWeekSel();
  saveLayout();
  if (map && !S.layout.hidden.has('map')) map.invalidateSize({ animate: false });
  if (S.obsRound) sync();
}

/* ---------- models drawer ---------- */
function toggleDrawer(open) { $('drawer').classList.toggle('open', open); $('drawerBg').classList.toggle('open', open); }
function buildDrawer() {
  const ms = allRoundModels();
  const note = t('drawer.englishNote');   // metadata texts come from the hub in English
  $('drawerSub').innerHTML = (S.roundRef ? tn('drawer.sub', ms.length, { d: fmtDate(S.roundRef, true) }) : t('drawer.noRound')) + (note && ms.length ? `<br><i>${note}</i>` : '');
  $('drawerBody').innerHTML = ms.map(id => {
    const m = S.models[id] || {}, rm = S.round.models[id] || {}, nloc = new Set([...Object.keys(rm.locations || {}), ...Object.keys(rm.rt || {})]).size;
    const links = [m.website_url && `<a href="${m.website_url}" target="_blank" rel="noopener">${t('drawer.website')}</a>`, m.repo_url && `<a href="${m.repo_url}" target="_blank" rel="noopener">${t('drawer.code')}</a>`].filter(Boolean).join(' · ');
    const dash = m.computed_by === 'dashboard', members = dash ? (rm.members || []) : [];
    const dashCases = dash && Object.keys(rm.locations || {}).length, dashRt = dash && rm.rt && Object.keys(rm.rt).length;
    return `<div class="model"><h3><i style="background:${modelColor(id)}"></i>${m.model_name || id} <span class="tag">${id}</span>${dash ? `<span class="tag">${t('drawer.tagDash')}</span>` : m.ensemble_of_hub_models ? `<span class="tag">${t('drawer.tagEns')}</span>` : ''}</h3>
      <div class="team">${m.team_name || ''}</div>
      ${dashCases ? `<p>${t('drawer.dashEnsMethods', { n: m.min_models || 2 })}</p><p class="sm" style="color:var(--muted)">${t('drawer.dashEnsMembers', { list: members.map(modelName).join(', ') })}</p>` : ''}
      ${dashRt ? `<p>${t('drawer.rtEns', { n: m.min_models || 2 })}</p><p class="sm" style="color:var(--muted)">${t('drawer.rtMembers', { list: (rm.rt_members || []).map(modelName).join(', ') })}</p>` : ''}
      ${m.methods ? `<p>${m.methods}</p>` : ''}
      ${m.data_inputs ? `<p class="sm" style="color:var(--muted)">${t('drawer.data', { s: m.data_inputs })}</p>` : ''}
      <p style="color:var(--muted)">${tn('drawer.nloc', nloc)}${m.license ? ` · ${m.license}` : ''}${links ? ' · ' + links : ''}</p></div>`;
  }).join('') || `<p style="color:var(--muted)">${t('drawer.empty')}</p>`;
}

init().catch(e => { console.error(e); const msg = typeof t === 'function' ? t('err.load', { msg: e.message }) : 'Failed to load dashboard data: ' + e.message; document.body.insertAdjacentHTML('afterbegin', `<div style="background:#fde8e8;color:#8a1c1c;padding:10px 20px;font-size:13px">${msg}</div>`); });
