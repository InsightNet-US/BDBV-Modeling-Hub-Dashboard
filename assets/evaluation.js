/* Forecast evaluation page (evaluation.html): scores of the cases forecasts from data/eval/scores.json, built
   by pipeline/evaluate.py + evaluate.R (scoringutils). Unlinked from the dashboard for now; English only.
   Levels are never pooled: every table and chart shows one level (country, province or health zone). */
'use strict';
const $ = id => document.getElementById(id);
const E = { scores: null, files: {}, hidden: new Set(), models: {}, colors: {}, manifest: null, sort: { sum: null, loc: null } };

const ENDPOINTS = {
  incidence: { label: 'Weekly incidence', unit: 'week' },
  energy: { label: 'Weekly incidence, joint over weeks (energy score)', unit: 'trajectory' },
  presence: { label: 'P(≥1 case) in a week', unit: 'week' },
  trend: { label: 'Trend (decrease / stable / increase)', unit: 'horizon' },
};
const METRICS = {
  wis: { label: 'WIS', long: 'weighted interval score' },
  overprediction: { label: 'Over-prediction', long: 'WIS component: over-prediction' },
  underprediction: { label: 'Under-prediction', long: 'WIS component: under-prediction' },
  dispersion: { label: 'Dispersion', long: 'WIS component: dispersion (interval width)' },
  bias: { label: 'Bias', long: 'bias, from −1 (under) to 1 (over); 0 is best', target: 0 },
  interval_coverage_50: { label: '50% cov.', long: 'share of observations inside the 50% interval; 50% is ideal', target: 0.5, pct: true },
  interval_coverage_95: { label: '95% cov.', long: 'share of observations inside the 95% interval; 95% is ideal', target: 0.95, pct: true },
  ae_median: { label: 'AE median', long: 'absolute error of the median' },
  energy_score: { label: 'Energy score', long: 'energy score of whole trajectories over the round’s scored weeks' },
  brier_score: { label: 'Brier', long: 'Brier score' },
  log_score: { label: 'Log score', long: 'log score (probabilities clamped to [0.005, 0.995])' },
  rps: { label: 'RPS', long: 'ranked probability score (decrease < stable < increase)' },
};
const LEVEL_LABEL = { country: 'Country', province: 'Province', 'health zone': 'Health zone' };

/* ---------- formatting ---------- */
function fmt(v, m) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  if (m && METRICS[m] && METRICS[m].pct) return `${Math.round(v * 100)}%`;
  const a = Math.abs(v);
  if (a === 0) return '0';
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1);
  if (a >= 1) return v.toFixed(2);
  if (a < 0.001) return v > 0 ? '<0.001' : '>−0.001';
  return v.toPrecision(2);
}
const fmtDate = s => new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** distance from the ideal value: what "better" means for a metric (lower is better unless it has a target) */
const badness = (m, v) => (v === null || v === undefined) ? Infinity : (METRICS[m] && METRICS[m].target !== undefined ? Math.abs(v - METRICS[m].target) : v);

function modelLabel(id) {
  const m = E.scores.meta.models[id] || {};
  if (m.kind === 'ensemble') return 'Dashboard ensemble';
  if (m.kind === 'baseline') return 'Hub baseline';
  return id;
}
function modelTag(id) {
  const k = (E.scores.meta.models[id] || {}).kind;
  return k === 'ensemble' ? 'ensemble' : k === 'baseline' ? 'baseline' : k === 'hub ensemble' ? 'hub ensemble' : '';
}
const colorOf = id => E.colors[id] || '#888888';
const isBaseline = id => (E.scores.meta.models[id] || {}).kind === 'baseline';
/** colour key; the baseline is an outlined, dashed box (it is drawn dashed in the chart) */
const swatch = id => isBaseline(id) ? `<span class="sw" style="border:1.5px dashed ${colorOf(id)}"></span>` : `<span class="sw" style="background:${colorOf(id)}"></span>`;

/* ---------- state from the controls ---------- */
const cur = () => ({ ep: $('epSel').value, lv: $('lvSel').value, sub: $('subSel').value, h: $('hSel').value, met: $('metSel').value });
/** the selected level's data: by_horizon (every horizon, for the chart) and `table` (the selected horizon's
    summary and by-location rows). Scores are never pooled across horizons or levels. */
function block() {
  const c = cur(), f = E.files[`${c.ep}/${c.sub}`], l = f && f[c.lv];
  if (!l) return null;
  return { by_horizon: l.by_horizon, table: (l.horizons || {})[c.h] || null };
}
async function loadFile() {
  const c = cur(), k = `${c.ep}/${c.sub}`;
  if (!E.files[k]) E.files[k] = await getJSON(`data/eval/${k}.json`);
}
const hLabel = h => h === 'joint' ? 'Joint over weeks' : `${+h > 0 ? '+' : ''}${h}${+h === 0 ? ' (reference week)' : +h < 0 ? ' (nowcast)' : ''}`;

function fillSelect(sel, opts, keep) {
  const prev = keep ? sel.value : null;
  sel.innerHTML = opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
  if (prev && opts.some(([v]) => v === prev)) sel.value = prev;
}
function refreshControls() {
  const ep = E.scores.endpoints[$('epSel').value] || {};
  const subs = Object.keys(ep.subsets || {});
  fillSelect($('subSel'), subs.map(s => [s, s === 'all' ? 'All scored rounds' : `Round of ${fmtDate(s)}`]), true);
  const sub = ep.subsets[$('subSel').value] || {};
  const levels = E.scores.meta.levels.filter(l => sub[l]);
  fillSelect($('lvSel'), levels.map(l => [l, LEVEL_LABEL[l] || l]), true);
  const hs = [].concat(sub[$('lvSel').value] || []);
  const prevH = $('hSel').value;
  fillSelect($('hSel'), hs.map(h => [h, hLabel(h)]));
  // default: the reference week (0), else the latest horizon scored
  $('hSel').value = hs.includes(prevH) ? prevH : hs.includes('0') ? '0' : hs[hs.length - 1] || '';
  $('hSel').disabled = hs.length < 2;
  const mets = [].concat(ep.metrics || []);
  const prev = $('metSel').value;
  fillSelect($('metSel'), mets.map(m => [m, (METRICS[m] || { label: m }).label]));
  $('metSel').value = mets.includes(prev) ? prev : [].concat(ep.headline || mets)[0];
}

/* ---------- summary table ---------- */
function renderSummary() {
  const c = cur(), bl = block(), b = bl && bl.table, ep = E.scores.endpoints[c.ep];
  const mets = [].concat(ep.metrics || []), head = [].concat(ep.headline || []);
  const tbl = $('sumTable');
  $('sumTitle').textContent = `Summary · ${LEVEL_LABEL[c.lv] || c.lv} · ${c.h === 'joint' ? 'joint over weeks' : `horizon ${hLabel(c.h)}`}`;
  if (!b || !b.summary || !b.summary.length) { tbl.innerHTML = '<tr><td>No scored forecasts for this selection.</td></tr>'; $('sumSub').textContent = ''; return; }
  // the vs-baseline columns are always shown ("—" where the baseline has no forecasts at this horizon)
  const relCols = head;
  const baseHere = b.summary.some(r => r.model === E.scores.meta.baseline);
  const lvAll = (E.files[`${c.ep}/${c.sub}`] || {})[c.lv] || {};
  const baseHs = Object.keys(lvAll.horizons || {}).filter(h => (lvAll.horizons[h].summary || []).some(r => r.model === E.scores.meta.baseline));
  const nounit = ENDPOINTS[c.ep].unit;
  $('sumSub').innerHTML = `Mean score per model over the ${c.lv === 'country' ? 'national' : `${c.lv}`} forecasts it made at this horizon. <b>vs baseline</b> = the model’s mean score divided by the hub baseline’s, over the targets both forecast (n shared); below 1 is better than the baseline; “—” when the model shares no target with the baseline.` +
    (baseHere ? '' : ` <b>The hub baseline has no scored forecasts ${c.h === 'joint' ? 'here' : 'at this horizon'}</b>${baseHs.length && c.h !== 'joint' ? ` (it has at horizon${baseHs.length > 1 ? 's' : ''} ${baseHs.join(', ')} for these rounds)` : ''}, so there is no comparison with it.`) +
    ` n = number of ${nounit} forecasts scored; % of targets = n as a share of the ${nounit} targets any model forecast here.`;
  const cols = [
    { key: 'model', label: 'Model', get: r => r.model },
    ...relCols.map(m => ({ key: `rel_${m}`, label: `${METRICS[m].label} vs baseline`, get: r => r[`rel_${m}`], rel: true, m })),
    { key: 'n_base', label: 'n shared', get: r => r.n_base },
    ...mets.map(m => ({ key: m, label: METRICS[m] ? METRICS[m].label : m, get: r => r[m], m, title: METRICS[m] && METRICS[m].long })),
    { key: 'n', label: 'n', get: r => r.n },
    { key: 'share', label: '% of targets', get: r => r.share, pct: true, title: 'share of the scored targets at this level and horizon (those any model forecast) that the model forecast' },
  ];
  const st = E.sort.sum && cols.some(x => x.key === E.sort.sum.key) ? E.sort.sum : { key: baseHere && relCols.length ? `rel_${relCols[0]}` : c.met, dir: 1 };
  const col = cols.find(x => x.key === st.key) || cols[0];
  const rows = b.summary.slice().sort((r1, r2) => {
    if (col.key === 'model') return st.dir * modelLabel(r1.model).localeCompare(modelLabel(r2.model));
    const a = col.m ? badness(col.m, col.get(r1)) : (col.get(r1) ?? Infinity), z = col.m ? badness(col.m, col.get(r2)) : (col.get(r2) ?? Infinity);
    return (a === z ? 0 : a === Infinity ? 1 : z === Infinity ? -1 : st.dir * (a - z)) || modelLabel(r1.model).localeCompare(modelLabel(r2.model));
  });
  const best = {};
  cols.filter(x => x.m).forEach(x => {
    const vals = rows.map(r => badness(x.m, x.get(r))).filter(v => v !== Infinity);
    best[x.key] = vals.length ? Math.min(...vals) : null;
  });
  tbl.innerHTML = `<thead><tr>${cols.map(x => `<th data-key="${x.key}"${x.title ? ` title="${esc(x.title)}"` : ''} class="${x.key === st.key ? 'sorted' : ''}">${esc(x.label)}${x.key === st.key ? (st.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>` +
    rows.map(r => `<tr>${cols.map(x => {
      if (x.key === 'model') return `<td>${swatch(r.model)}${esc(modelLabel(r.model))}${modelTag(r.model) && modelLabel(r.model) === r.model ? `<span class="tag">${modelTag(r.model)}</span>` : ''}</td>`;
      const v = x.get(r);
      if (x.rel) return `<td class="rel ${v == null ? 'na' : v < 1 ? 'better' : v > 1 ? 'worse' : ''}">${v == null ? '—' : v.toFixed(2)}</td>`;
      const isBest = x.m && v != null && best[x.key] !== null && Math.abs(badness(x.m, v) - best[x.key]) < 1e-12 && !x.rel;
      if (x.pct) return `<td class="${v == null ? 'na' : ''}">${v == null ? '—' : `${Math.round(v * 100)}%`}</td>`;
      return `<td class="${v == null ? 'na' : ''}${isBest ? ' best' : ''}">${x.m ? fmt(v, x.m) : (v ?? '—')}</td>`;
    }).join('')}</tr>`).join('') + '</tbody>';
  tbl.querySelectorAll('th').forEach(th => th.addEventListener('click', () => {
    const k = th.dataset.key;
    E.sort.sum = { key: k, dir: st.key === k ? -st.dir : (k === 'share' || k === 'n' || k === 'n_base' ? -1 : 1) };
    renderSummary();
  }));
}

/* ---------- by-horizon chart ---------- */
function renderHorizon() {
  const c = cur(), b = block(), svg = $('hChart'), card = $('hCard');
  // a chart needs at least two horizons (today the trend has only horizon 0)
  if (!b || !b.by_horizon || new Set(b.by_horizon.map(r => r.horizon)).size < 2) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');
  const m = c.met, allRows = b.by_horizon.filter(r => r[m] !== null && r[m] !== undefined);
  renderModelPicker('hModels', [...new Set(allRows.map(r => r.model))]);
  // the axis follows the models shown, so hiding an outlier rescales the chart
  const rows = allRows.filter(r => !E.hidden.has(r.model));
  if (!rows.length) { svg.setAttribute('height', 40); svg.innerHTML = '<text x="12" y="24">No model selected.</text>'; return; }
  $('hTitle').textContent = `${METRICS[m] ? METRICS[m].label : m} by horizon · ${LEVEL_LABEL[c.lv] || c.lv}`;
  $('hSub').textContent = 'Mean score per model at each horizon: weeks after the round’s reference week (0 = the reference week; negative = nowcasts of weeks already closed when the forecast was made). ' +
    (METRICS[m] && METRICS[m].target !== undefined ? `The dashed line is the ideal value (${fmt(METRICS[m].target, m)}).` : 'Lower is better.') + ' Hover a point for the model and the number of forecasts; the shaded horizon is the one in the tables. Click a model above the chart to hide or show it.';
  const W = svg.clientWidth || 800, H = 300, mL = 52, mR = 16, mT = 12, mB = 34;
  const hs = [...new Set(rows.map(r => r.horizon))].sort((a, z) => a - z);
  const x = h => mL + (hs.length > 1 ? (hs.indexOf(h) / (hs.length - 1)) : 0.5) * (W - mL - mR);
  let ymax = Math.max(...rows.map(r => r[m]), METRICS[m] && METRICS[m].target !== undefined ? METRICS[m].target : 0);
  let ymin = Math.min(0, ...rows.map(r => r[m]));
  if (!(ymax > ymin)) ymax = ymin + 1;
  const y = v => mT + (1 - (v - ymin) / (ymax - ymin)) * (H - mT - mB);
  const ticks = niceTicks(ymin, ymax, 5);
  let s = ticks.map(t => `<line x1="${mL}" x2="${W - mR}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${mL - 6}" y="${y(t) + 4}" text-anchor="end">${METRICS[m] && METRICS[m].pct ? fmt(t, m) : +t.toPrecision(6)}</text>`).join('');
  s += hs.map(h => `<text x="${x(h)}" y="${H - mB + 16}" text-anchor="middle">${h > 0 ? '+' : ''}${h}</text>`).join('');
  s += `<text x="${(mL + W - mR) / 2}" y="${H - 4}" text-anchor="middle">horizon (weeks)</text>`;
  if (hs.includes(0)) s += `<line x1="${x(0)}" x2="${x(0)}" y1="${mT}" y2="${H - mB}" stroke="var(--muted)" stroke-dasharray="2 3"/>`;
  const hSelN = +c.h;
  if (hs.includes(hSelN)) s += `<rect x="${x(hSelN) - 14}" y="${mT}" width="28" height="${H - mT - mB}" fill="var(--accent)" opacity="0.1"/>`;
  if (METRICS[m] && METRICS[m].target !== undefined) s += `<line x1="${mL}" x2="${W - mR}" y1="${y(METRICS[m].target)}" y2="${y(METRICS[m].target)}" stroke="var(--ink)" stroke-dasharray="5 4"/>`;
  const byModel = {};
  rows.forEach(r => (byModel[r.model] = byModel[r.model] || []).push(r));
  Object.entries(byModel).forEach(([id, rs]) => {
    rs.sort((a, z) => a.horizon - z.horizon);
    const col = colorOf(id), dash = (E.scores.meta.models[id] || {}).kind === 'baseline' ? ' stroke-dasharray="5 3"' : '';
    const wide = (E.scores.meta.models[id] || {}).kind === 'ensemble' ? 3 : 1.6;
    s += `<polyline fill="none" stroke="${col}" stroke-width="${wide}"${dash} points="${rs.map(r => `${x(r.horizon)},${y(r[m])}`).join(' ')}"/>`;
    s += rs.map(r => `<circle cx="${x(r.horizon)}" cy="${y(r[m])}" r="3.5" fill="${col}" data-tip="${esc(`${modelLabel(id)} · horizon ${r.horizon > 0 ? '+' : ''}${r.horizon}: ${fmt(r[m], m)} (n = ${r.n})`)}"/>`).join('');
  });
  svg.setAttribute('height', H);
  svg.innerHTML = s;
  svg.querySelectorAll('circle[data-tip]').forEach(el => {
    el.addEventListener('mousemove', e => showTip(e, el.dataset.tip));
    el.addEventListener('mouseleave', hideTip);
  });
}
/** model chips above the chart: click one to show or hide it; All / None. The choice holds across endpoints,
    levels and rounds (a model absent from a view just has no chip there). */
function renderModelPicker(elId, ids) {
  const order = id => ({ ensemble: 0, baseline: 1 }[(E.scores.meta.models[id] || {}).kind] ?? 2);
  ids.sort((a, z) => order(a) - order(z) || modelLabel(a).localeCompare(modelLabel(z)));
  const el = $(elId);
  el.innerHTML = `<span class="lbl">Models in the chart:</span>` +
    ids.map(id => `<button type="button" class="chip${E.hidden.has(id) ? ' off' : ''}" data-model="${esc(id)}" aria-pressed="${!E.hidden.has(id)}">${swatch(id)}${esc(modelLabel(id))}</button>`).join('') +
    `<button type="button" class="linkbtn" data-all="1">All</button><button type="button" class="linkbtn" data-all="0">None</button>`;
  el.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.model;
    if (E.hidden.has(id)) E.hidden.delete(id); else E.hidden.add(id);
    renderCharts();
  }));
  el.querySelectorAll('[data-all]').forEach(b => b.addEventListener('click', () => {
    // All / None act on every model, so both charts stay in step
    if (b.dataset.all === '1') E.hidden.clear(); else Object.keys(E.scores.meta.models).forEach(id => E.hidden.add(id));
    renderCharts();
  }));
}
function niceTicks(lo, hi, n) {
  const span = hi - lo, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(k => span / k <= n) || 10 * mag;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}
/** both charts share the model selection */
function renderCharts() { renderHorizon(); renderCoverage(); }

/* ---------- interval coverage plot (weekly incidence) ---------- */
function renderCoverage() {
  const c = cur(), bl = block(), t = bl && bl.table, card = $('covCard'), svg = $('covChart');
  if (c.ep !== 'incidence' || !t || !t.coverage || !t.coverage.length) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');
  $('covTitle').textContent = `Interval coverage · ${LEVEL_LABEL[c.lv] || c.lv} · horizon ${hLabel(c.h)}`;
  $('covSub').textContent = 'Share of observations inside each central prediction interval, against the interval’s nominal width. A well-calibrated model follows the diagonal; above it the intervals are too wide, below it too narrow. Many places report no cases and are forecast with no cases, so an exact match counts as covered even at width 0. Hover a point for the values.';
  const allRows = t.coverage;
  renderModelPicker('covModels', [...new Set(allRows.map(r => r.model))]);
  const rows = allRows.filter(r => !E.hidden.has(r.model));
  const W = Math.min(svg.clientWidth || 600, 640), H = Math.min(W, 420), mL = 46, mR = 14, mT = 10, mB = 38;
  svg.setAttribute('height', H);
  if (!rows.length) { svg.innerHTML = '<text x="12" y="24">No model selected.</text>'; return; }
  const x = v => mL + v / 100 * (W - mL - mR), y = v => mT + (1 - v) * (H - mT - mB);
  let s = '';
  [0, 20, 40, 60, 80, 100].forEach(v => {
    s += `<line x1="${x(v)}" x2="${x(v)}" y1="${mT}" y2="${H - mB}" stroke="var(--line)"/><text x="${x(v)}" y="${H - mB + 15}" text-anchor="middle">${v}%</text>`;
    s += `<line x1="${mL}" x2="${x(100)}" y1="${y(v / 100)}" y2="${y(v / 100)}" stroke="var(--line)"/><text x="${mL - 6}" y="${y(v / 100) + 4}" text-anchor="end">${v}%</text>`;
  });
  s += `<line x1="${x(0)}" y1="${y(0)}" x2="${x(100)}" y2="${y(1)}" stroke="var(--ink)" stroke-dasharray="5 4"/>`;
  s += `<text x="${(mL + x(100)) / 2}" y="${H - 4}" text-anchor="middle">nominal interval width</text>`;
  s += `<text transform="translate(12,${(mT + H - mB) / 2}) rotate(-90)" text-anchor="middle">observed coverage</text>`;
  const byModel = {};
  rows.forEach(r => (byModel[r.model] = byModel[r.model] || []).push(r));
  Object.entries(byModel).forEach(([id, rs]) => {
    rs.sort((a, z) => a.interval_range - z.interval_range);
    const col = colorOf(id), kind = (E.scores.meta.models[id] || {}).kind;
    const dash = kind === 'baseline' ? ' stroke-dasharray="5 3"' : '', wide = kind === 'ensemble' ? 3 : 1.6;
    s += `<polyline fill="none" stroke="${col}" stroke-width="${wide}"${dash} points="${rs.map(r => `${x(r.interval_range)},${y(r.interval_coverage)}`).join(' ')}"/>`;
    s += rs.map(r => `<circle cx="${x(r.interval_range)}" cy="${y(r.interval_coverage)}" r="2.8" fill="${col}" data-tip="${esc(`${modelLabel(id)} · ${r.interval_range}% interval: ${Math.round(r.interval_coverage * 100)}% of observations inside`)}"/>`).join('');
  });
  svg.innerHTML = s;
  svg.querySelectorAll('circle[data-tip]').forEach(el => {
    el.addEventListener('mousemove', e => showTip(e, el.dataset.tip));
    el.addEventListener('mouseleave', hideTip);
  });
}

function showTip(e, text) {
  const tt = $('tt'); tt.textContent = text; tt.style.display = 'block';
  tt.style.left = Math.min(e.clientX + 12, window.innerWidth - tt.offsetWidth - 8) + 'px';
  tt.style.top = (e.clientY + 12) + 'px';
}
function hideTip() { $('tt').style.display = 'none'; }

/* ---------- by-location table ---------- */
function renderLocations() {
  const c = cur(), bl = block(), b = bl && bl.table, card = $('locCard');
  if (!b || !b.by_location || !b.by_location.length) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');
  const m = c.met, locs = E.scores.meta.locations;
  const models = [...new Set(b.by_location.map(r => r.model))].sort((a, z) => {
    const k = id => ({ ensemble: 0, baseline: 1 }[(E.scores.meta.models[id] || {}).kind] ?? 2);
    return k(a) - k(z) || modelLabel(a).localeCompare(modelLabel(z));
  });
  const grid = {};
  b.by_location.forEach(r => { (grid[r.location] = grid[r.location] || {})[r.model] = r; });
  $('locTitle').textContent = `${METRICS[m] ? METRICS[m].label : m} by location · ${LEVEL_LABEL[c.lv] || c.lv} · ${c.h === 'joint' ? 'joint over weeks' : `horizon ${hLabel(c.h)}`}`;
  $('locSub').textContent = `Mean score per location and model (hover a cell for the number of forecasts); the best in each row is bold. ${Object.keys(grid).length} locations. Click a column to sort.`;
  const st = E.sort.loc || { key: '__name', dir: 1 };
  const name = l => (locs[l] && locs[l].name) || l;
  const keys = Object.keys(grid).sort((a, z) => {
    if (st.key === '__name') return st.dir * name(a).localeCompare(name(z));
    const va = grid[a][st.key] ? badness(m, grid[a][st.key][m]) : Infinity, vz = grid[z][st.key] ? badness(m, grid[z][st.key][m]) : Infinity;
    return (va === vz ? 0 : va === Infinity ? 1 : vz === Infinity ? -1 : st.dir * (va - vz)) || name(a).localeCompare(name(z));
  });
  const th = (k, label) => `<th data-key="${esc(k)}" class="${st.key === k ? 'sorted' : ''}">${label}${st.key === k ? (st.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
  $('locTable').innerHTML = `<thead><tr>${th('__name', 'Location')}${models.map(id => th(id, swatch(id) + esc(modelLabel(id)))).join('')}</tr></thead><tbody>` +
    keys.map(l => {
      const row = grid[l], vals = models.map(id => row[id] ? badness(m, row[id][m]) : Infinity), bestV = Math.min(...vals);
      return `<tr><td>${esc(name(l))}</td>${models.map((id, i) => {
        const r = row[id];
        if (!r) return '<td class="na">·</td>';
        return `<td class="${vals[i] === bestV && bestV !== Infinity && models.filter(x => row[x]).length > 1 ? 'best' : ''}" title="${esc(`${modelLabel(id)} · ${name(l)}: n = ${r.n}`)}">${fmt(r[m], m)}</td>`;
      }).join('')}</tr>`;
    }).join('') + '</tbody>';
  $('locTable').querySelectorAll('th').forEach(h => h.addEventListener('click', () => {
    const k = h.dataset.key;
    E.sort.loc = { key: k, dir: st.key === k ? -st.dir : 1 };
    renderLocations();
  }));
}

/* ---------- page text ---------- */
function renderIntro() {
  const mt = E.scores.meta;
  $('intro').innerHTML = `Forecasts are scored against the target data released <b>${fmtDate(mt.as_of)}</b>. ` +
    `Only weeks ending on or before <b>${fmtDate(mt.cutoff)}</b> are scored: at least ${mt.lag_weeks} weeks before that release’s last closed week (${fmtDate(mt.last_closed_week)}), so their counts have mostly settled. ` +
    `Scores from <a href="https://epiforecasts.io/scoringutils/" target="_blank" rel="noopener">scoringutils</a> ${esc(mt.scoringutils)}; lower is better unless noted. ` +
    `Country, province and health-zone forecasts, and each horizon, are always summarised separately.`;
  if (E.manifest && E.manifest.latest_as_of && E.manifest.latest_as_of !== mt.as_of) {
    $('stale').textContent = `These scores use the release of ${fmtDate(mt.as_of)}; the dashboard already shows the release of ${fmtDate(E.manifest.latest_as_of)}. The scores will catch up on the next successful evaluation run.`;
    $('stale').classList.remove('hidden');
  }
  const ql = (mt.quantile_levels || []).length;
  $('methods').innerHTML = [
    `<b>Weekly incidence.</b> Each model’s 100 (or more) trajectories give a forecast of each week’s confirmed cases. They are turned into ${ql} quantiles (the hub’s levels) and scored with the weighted interval score (WIS), split into over-prediction, under-prediction and dispersion, with the bias, the absolute error of the median and the share of observations inside the 50% and 95% intervals. Horizons count weeks from the round’s reference week; negative horizons are nowcasts of weeks already over when the forecast was made.`,
    `<b>Energy score.</b> Whole trajectories are scored jointly over the round’s scored weeks for a location (the weeks every model that forecast the location covered), so a model is rewarded for the shape of the curve, not only week by week.`,
    `<b>P(≥1 case).</b> The share of trajectories with at least one case in the week, scored against whether a case was reported, with the Brier score and the log score.`,
    `<b>Trend.</b> As on the dashboard: each trajectory’s week R+h against its own value for week R−7 (increase above +${Math.round(mt.trend_threshold * 100)}%, decrease below −${Math.round(mt.trend_threshold * 100)}%, stable otherwise). The observed category compares the same weeks in the release used. Scored with the ranked probability score (decrease < stable < increase) and the log score; only horizons whose week is scored count.`,
    `<b>Probabilities</b> are clamped to [${mt.prob_floor}, ${1 - mt.prob_floor}] before log scores, so one confident miss gives a large but finite score.`,
    `<b>Models.</b> Every team model, the <b>hub baseline</b> (not shown on the dashboard) and the <b>dashboard ensemble</b> (the equal-weight pool of the round’s model trajectories where at least two models forecast the location, as on the dashboard). <b>vs baseline</b> is the ratio of mean scores over the targets the model and the baseline both forecast (scoringutils pairwise comparison).`,
  ].map(x => `<li>${x}</li>`).join('');
}

async function render() {
  try { await loadFile(); } catch (e) { $('sumTable').innerHTML = '<tr><td>Could not load these scores.</td></tr>'; return; }
  renderSummary(); renderCharts(); renderLocations();
}

async function getJSON(p) { const r = await fetch(p, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); }

async function init() {
  const hash = previewHash();
  if (hash) { $('previewBadge').classList.remove('hidden'); await gate(hash); }
  try { E.scores = await getJSON('data/eval/scores.json'); } catch (e) {
    $('intro').textContent = 'No evaluation yet: scores appear once forecasts have target weeks at least four weeks older than the latest data.';
    document.querySelectorAll('.evalcard').forEach(el => el.classList.add('hidden'));
    return;
  }
  try {
    const [manifest, models] = await Promise.all([getJSON('data/manifest.json'), getJSON('data/models.json')]);
    E.manifest = manifest;
    const firstSeen = {};
    (manifest.rounds || []).slice().sort((a, z) => a.reference_date.localeCompare(z.reference_date))
      .forEach(r => (r.models || []).forEach(id => { firstSeen[id] = firstSeen[id] || r.reference_date; }));
    const ens = E.scores.meta.ensemble;
    E.colors = assignColors({ ...models, [ens]: {} }, [ens], firstSeen);
  } catch (e) { /* colours fall back to grey */ }
  E.colors[E.scores.meta.baseline] = '#1b2430';
  fillSelect($('epSel'), Object.keys(ENDPOINTS).filter(k => E.scores.endpoints[k] && E.scores.endpoints[k].subsets).map(k => [k, ENDPOINTS[k].label]));
  fillSelect($('subSel'), [['all', 'All scored rounds']]);
  fillSelect($('lvSel'), [['country', 'Country']]);
  const p = new URLSearchParams(location.search);
  if (p.get('endpoint') && ENDPOINTS[p.get('endpoint')]) $('epSel').value = p.get('endpoint');
  refreshControls();
  $('lvSel').value = p.get('level') && [...$('lvSel').options].some(o => o.value === p.get('level')) ? p.get('level') : ([...$('lvSel').options].some(o => o.value === 'province') ? 'province' : $('lvSel').value);
  refreshControls();   // horizons of that level
  renderIntro();
  $('epSel').addEventListener('change', () => { E.sort = { sum: null, loc: null }; refreshControls(); render(); });
  ['lvSel', 'subSel'].forEach(id => $(id).addEventListener('change', () => { refreshControls(); render(); }));
  $('hSel').addEventListener('change', render);
  $('metSel').addEventListener('change', () => { E.sort.loc = null; render(); });
  window.addEventListener('resize', () => renderCharts());
  render();
}
init();
