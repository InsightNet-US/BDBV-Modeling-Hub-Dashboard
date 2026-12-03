/* Rt view (header toggle Cases | Rt): estimates of the effective reproduction number (hub target `wk R_t`,
   optional) from the models that sent it, with their own ticks and map model (app.js selection block,
   v = 'rt'). Data: models[mid].rt[loc] = {dates, q: [[2.5, 25, 50, 75, 97.5%]], p_gt1} in the round file
   (pipeline/summarize.py rt_summary); models that sent only Rt are in the round with no case output.
   The Rt ensemble (S.rtEnsembleId; pipeline build.attach_rt_ensemble: the dashboard averages the models'
   quantiles where at least ENSEMBLE_MIN_MODELS gave Rt for the location and week) adds n per date and lists
   its members in models[id].rt_members; it is drawn like a model, in the ensemble blue.
   - Rt over time (upper left, drawRtTime): each ticked Rt model's estimates for the selected location at
     every target end date it gave (week 0 and, for some teams, earlier weeks), over an epidemic curve of the
     location's reported cases on the same time axis: the case page's weeks and time window (shared, with the
     same brush strip under the chart). Each week is a box plot (thin 95% bar, 50% box, median dot), the
     models side by side within the week (weeks are not joined). A dark line marks Rt = 1, the growing side
     tinted orange and the declining side teal. The mapped week is highlighted; clicking a week maps it,
     clicking a model's box plot (or legend chip) puts that model on the map.
   - Rt by location (lower left, drawRtLoc): the map model's estimates for the mapped week, one row per
     location (the country and provinces, or the zones of the selected province on the zone layer), sorted
     by median, with the same Rt = 1 line; a click selects the location. */
const RI = { lo95: 0, lo50: 1, med: 2, hi50: 3, hi95: 4 };
const RT_UP = RT_STOPS[9], RT_DOWN = RT_STOPS[1];   // growing / declining: the ends of the median Rt map scale (palette.js)
// intervals kept faint so the medians carry the chart: 95% bar, 50% box fill and edge opacity
const RT_IV = { w95: 0.35, fill50: 0.15, edge50: 0.45 };
/** {dates, q, p_gt1} for a model and location in the current round, or null */
function rtLoc(id, loc) { const m = S.round && S.round.models[id]; return (m && m.rt && m.rt[loc]) || null; }
/** models of the current round with Rt for some location */
function rtModels() { return S.round ? Object.keys(S.round.models).filter(id => Object.keys(S.round.models[id].rt || {}).length).sort(sortModels) : []; }
/** weeks with Rt from any model (or only model `id`) at any location in the current round, oldest first */
function rtWeeks(id) { const set = new Set(); (id ? [id] : rtModels()).forEach(m => Object.values((S.round.models[m] || {}).rt || {}).forEach(d => d.dates.forEach(w => set.add(w)))); return [...set].sort(); }
function roundHasRt() { const info = S.roundRef && S.manifest.rounds.find(r => r.reference_date === S.roundRef); return !!(info && info.rt); }
/** 1.01 / 1,01 */
const fmtR = v => { const s = v.toFixed(2); return LANG === 'fr' ? s.replace('.', ',') : s; };
/** P(Rt > 1) with the clamped tails (pipeline stores 0.99 / 0.01 beyond the submitted quantiles) */
const fmtRtP = p => p >= 0.99 ? `>${fmtPct(0.99)}` : p <= 0.01 ? `<${fmtPct(0.01)}` : fmtPct(p);
/** step of 1, 2, 2.5 or 5 x 10^k at least raw */
function rtStep(raw) {
  const k = Math.pow(10, Math.floor(Math.log10(raw)));
  return [1, 2, 2.5, 5, 10].map(f => f * k).find(s => s >= raw - 1e-12);
}

const rtEsc = x => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** y (or x) range for Rt values: from 0 at the lowest, always including 1; very wide upper intervals are
    cut at twice the highest 50% top. Returns {lo, hi, step, fmt} with round tick steps. */
function rtRange(qs) {
  const hi50 = Math.max(1.1, ...qs.map(q => q[RI.hi50])), hi95 = Math.max(...qs.map(q => q[RI.hi95]));
  const cap = Math.max(1.1, Math.min(hi95, 2 * hi50)), lo = Math.max(0, Math.min(0.9, ...qs.map(q => q[RI.lo95])));
  const step = rtStep((cap - lo) / 5), dec = (String(+step.toFixed(4)).split('.')[1] || '').length;
  return { lo: Math.floor(lo / step) * step, hi: Math.ceil(cap / step) * step, step,
    fmt: v => { const str = v.toFixed(dec); return LANG === 'fr' ? str.replace('.', ',') : str; } };
}
/** a note in place of a chart, wrapped to the panel width (about 5.5 px per character at 11 px italic) */
const rtNote = (svg, msg, legend) => { if (legend) legend.innerHTML = ''; svg.onmousemove = svg.onclick = null; hideTip();
  const per = Math.max(24, Math.floor(((svg.clientWidth || 360) - 16) / 5.5)), lines = [];
  String(msg).split(' ').forEach(wd => { const l = lines.length - 1; if (l >= 0 && (lines[l] + ' ' + wd).length <= per) lines[l] += ' ' + wd; else lines.push(wd); });
  svg.setAttribute('height', 14 + 15 * lines.length);
  svg.innerHTML = `<text x="8" y="20" style="font-size:11px;fill:#5f6b7a;font-style:italic">${lines.map((l, i) => `<tspan x="8" dy="${i ? 15 : 0}">${rtEsc(l)}</tspan>`).join('')}</text>`; };

/** a note wrapped to `width` px at (x, y) as SVG markup (about 5.5 px per character at 11 px italic) */
function rtNoteSvg(msg, x, y, width) {
  const per = Math.max(24, Math.floor(width / 5.5)), lines = [];
  String(msg).split(' ').forEach(wd => { const l = lines.length - 1; if (l >= 0 && (lines[l] + ' ' + wd).length <= per) lines[l] += ' ' + wd; else lines.push(wd); });
  return `<text x="${x}" y="${y}" style="font-size:11px;fill:#5f6b7a;font-style:italic">${lines.map((l, i) => `<tspan x="${x}" dy="${i ? 15 : 0}">${rtEsc(l)}</tspan>`).join('')}</text>`;
}

/* Rt over time: the Rt estimates (top) over an epidemic curve of reported cases (bottom) on one time axis, the
   weeks of the case page's window (timeseries.js weekWindow, shared S.layout.weeks) with the same brush strip
   under it (#rtBrush). */
/** model key in the Rt view (models ribbon, Models menu), drawn like the charts' marks: a small box plot (95%
    bar, 50% box, median dot) in the model's colour; the ensemble too (it is not drawn dashed in the Rt charts) */
const rtGlyph = col => `<svg width="10" height="14" style="vertical-align:middle;margin-right:4px"><line x1="5" y1="0" x2="5" y2="14" stroke="${col}" stroke-width="1.5" opacity="${RT_IV.w95}"/><rect x="2" y="3" width="6" height="8" fill="${col}" fill-opacity="${RT_IV.fill50}" stroke="${col}" stroke-opacity="${RT_IV.edge50}" stroke-width="1.2"/><circle cx="5" cy="7" r="2.6" fill="${col}" stroke="#fff" stroke-width="0.8"/></svg>`;
function drawRtTime() {
  const svg = document.getElementById('rtChart'), legend = document.getElementById('rtLegend');
  if (S.layout.hidden.has('weekly')) return;   // panel hidden: drawn again when shown
  const loc = S.location, R0 = S.roundRef, esc = rtEsc;
  document.getElementById('rtTimeSub').textContent = locName(loc);
  if (!S.obsRound) { svg.innerHTML = legend.innerHTML = ''; clearBrush('rtBrush'); return; }
  const hasRt = !!R0 && roundHasRt();
  const ticked = hasRt ? selectedModels('rt') : [];
  const sel = ticked.map(id => ({ id, d: rtLoc(id, loc) })).filter(x => x.d);

  // weeks: the case page's list and window
  const c = caseObsCtx(loc), { allWeeks, nowIdxAll } = caseWeekList();
  const [i0, i1] = weekWindow(allWeeks, nowIdxAll), weeks = allWeeks.slice(i0, i1 + 1), nowIdx = R0 ? weeks.indexOf(R0) : -1;
  const inWin = sel.map(x => ({ ...x, js: x.d.dates.map((w, j) => weeks.includes(w) ? j : -1).filter(j => j >= 0) }));
  const shown = inWin.filter(x => x.js.length);
  // nothing to draw in the Rt part: say why (the curve is still drawn)
  let note = null;
  if (!hasRt) note = t('rt.noRound');
  else if (!ticked.length) note = noneTickedNote('rt');
  else if (!sel.length) {   // the ticked ensemble has nothing here (fewer than the minimum of models): say who has
    const others = ticked.includes(S.rtEnsembleId) ? rtModels().filter(id => id !== S.rtEnsembleId && rtLoc(id, loc)) : [];
    note = others.length ? t('rt.noEnsLoc', { loc: locName(loc), n: (S.models[S.rtEnsembleId] || {}).min_models || 2, list: others.map(modelLabel).join(', ') })
      : t('rt.noLoc', { loc: locName(loc) });
  } else if (!shown.length) note = t('rt.outsideWindow', { d: [...new Set(sel.flatMap(x => x.d.dates))].sort().map(w => fmtDate(w)).join(', ') });

  // legend: the chart's keys only (interval keys, Rt = 1, the curve's blues), as in the cases view: the models
  // ribbon above the footer is the model legend
  legend.innerHTML = (sel.length ? `<span class="chip"><svg width="10" height="12" style="vertical-align:middle"><rect x="1" y="2" width="8" height="8" fill="#5f6b7a" fill-opacity="${RT_IV.fill50}" stroke="#5f6b7a" stroke-opacity="${RT_IV.edge50}" stroke-width="1.2"/></svg>${t('rt.i50')}</span>`
      + `<span class="chip"><svg width="6" height="14" style="vertical-align:middle"><line x1="3" y1="0" x2="3" y2="14" stroke="#5f6b7a" stroke-width="1.5" opacity="${RT_IV.w95}"/></svg>${t('rt.i95')}</span>` : '')
    + `<span class="chip"><svg width="18" height="8" style="vertical-align:middle"><line x1="0" y1="4" x2="18" y2="4" stroke="#1b2430" stroke-width="1.5"/></svg>${t('rt.one')}</span>`
    + `<span class="chip"><i style="background:var(--past)"></i>${t('ts.leg.reported', { d: fmtDate(c.asOf) })}</span>`
    + (c.older ? `<span class="chip"><i style="background:var(--since)"></i>${t('ts.leg.since', { d: fmtDate(c.latestAsOf) })}</span>` : '');

  // geometry, measured after the legend is in place: Rt area on top, curve below, month labels at the bottom
  // (the curve takes about a quarter of the height, under a divider with its own title)
  const W = svg.clientWidth || 360, H = svg.clientHeight || 300, mL = 42, mR = 12, mT = 10, mB = 22, gap = 34;
  const ph = Math.max(60, H - mT - mB - gap), rtB = mT + ph * 0.75, cT = rtB + gap, cB = H - mB;
  const slot = (W - mL - mR) / weeks.length, bx = i => mL + (i + 0.5) * slot, edge = i => mL + i * slot;
  const textW = (str, fs) => { _mctx.font = `${fs}px ${getComputedStyle(svg).fontFamily}`; return _mctx.measureText(str).width; };

  // Rt y scale: from the values inside the window (rtRange: 0 floor, includes 1, very wide upper intervals cut)
  const rg = rtRange(shown.flatMap(x => x.js.map(j => x.d.q[j]))), y0 = rg.lo, y1 = rg.hi;
  const yOf = v => mT + (1 - (Math.min(v, y1) - y0) / (y1 - y0)) * (rtB - mT);
  let s = caseBarDefs('rt');
  // mapped Rt week across both areas, growing / declining tints, grid and labels
  const mapIdx = hasRt ? weeks.indexOf(S.rtWeek) : -1;
  if (mapIdx >= 0) [[mT, rtB], [cT, cB]].forEach(([a, z]) => { s += `<rect x="${edge(mapIdx)}" y="${a}" width="${slot}" height="${z - a}" fill="var(--accent)" opacity="0.1"/>`; });
  const y1line = yOf(1);
  s += `<rect x="${mL}" y="${mT}" width="${W - mL - mR}" height="${y1line - mT}" fill="${RT_UP}" opacity="0.06"/>`;
  s += `<rect x="${mL}" y="${y1line}" width="${W - mL - mR}" height="${rtB - y1line}" fill="${RT_DOWN}" opacity="0.06"/>`;
  if (shown.length) for (let v = y0; v <= y1 + 1e-9; v += rg.step) { const yy = yOf(v);   // no scale without estimates
    s += `<line x1="${mL}" y1="${yy}" x2="${W - mR}" y2="${yy}" stroke="var(--line)"/>`;
    s += `<text x="${mL - 5}" y="${yy + 3}" text-anchor="end" style="font-size:9px">${rg.fmt(v)}</text>`; }
  s += `<text x="${mL + 5}" y="${mT + 11}" style="font-size:9px;font-style:italic;fill:${RT_UP}">${t('rt.growing')}</text>`;
  s += `<text x="${mL + 5}" y="${rtB - 5}" style="font-size:9px;font-style:italic;fill:${RT_DOWN}">${t('rt.declining')}</text>`;

  // each series: a box plot per week (thin 95% bar, 50% box, median dot), the models side by side in the
  // week's slot (sizes follow the slot so narrow windows stay readable)
  const n = shown.length, bw = Math.min(18, slot * 0.85 / Math.max(1, n)), off = k => (k - (n - 1) / 2) * bw;
  const r = Math.max(1.5, Math.min(4.5, bw * 0.45)), ah = Math.min(3.5, bw / 2);
  const arrow = (xx, col) => `<path d="M${xx - ah} ${yOf(y1) + 5} L${xx} ${yOf(y1)} L${xx + ah} ${yOf(y1) + 5} Z" fill="${col}"/>`;
  shown.forEach((x, k) => { const col = modelColor(x.id), q = x.d.q;
    let g = '';
    x.js.forEach(j => { const cx = bx(weeks.indexOf(x.d.dates[j])) + off(k);
      g += `<line x1="${cx}" y1="${yOf(q[j][RI.lo95])}" x2="${cx}" y2="${yOf(q[j][RI.hi95])}" stroke="${col}" stroke-width="1.5" opacity="${RT_IV.w95}"/>`;
      g += `<rect x="${cx - bw * 0.3}" y="${yOf(q[j][RI.hi50])}" width="${bw * 0.6}" height="${Math.max(1, yOf(q[j][RI.lo50]) - yOf(q[j][RI.hi50]))}" fill="${col}" fill-opacity="${RT_IV.fill50}" stroke="${col}" stroke-opacity="${RT_IV.edge50}" stroke-width="1.2"/>`;
      g += `<circle cx="${cx}" cy="${yOf(q[j][RI.med])}" r="${r}" fill="${col}" stroke="#fff" stroke-width="1.2"/>`;
      if (q[j][RI.hi95] > y1) g += arrow(cx, col); });
    s += `<g class="rtser" data-model="${x.id}">${g}</g>`; });
  // Rt = 1 on top of the series, labelled at the left end (the estimates are at the right, recent end); the
  // label is left out when it would sit on the growing / declining labels
  s += `<line x1="${mL}" y1="${y1line}" x2="${W - mR}" y2="${y1line}" stroke="#1b2430" stroke-width="1.5"/>`;
  if (y1line - mT > 26 && rtB - y1line > 18 && !note) { const oneW = textW(t('rt.one'), 9) + 6;
    s += `<rect x="${mL + 2}" y="${y1line - 12}" width="${oneW}" height="11" fill="var(--panel)" opacity="0.85"/>`;
    s += `<text x="${mL + 5}" y="${y1line - 3}" style="font-size:9px;font-weight:600;fill:#1b2430">${t('rt.one')}</text>`; }
  if (note) s += rtNoteSvg(note, mL + 8, mT + 30, W - mL - mR - 16);

  // epidemic curve: reported cases for the location, bars as on the case page
  const vals = [1]; weeks.forEach(w => { if (c.latest[w] != null) vals.push(c.latest[w]); if (c.obs[w] != null) vals.push(c.obs[w]); });
  const ax = niceAxis(Math.max(...vals) * 1.08), yc = v => cB - (v / ax.top) * (cB - cT);
  // divider between the two charts, the curve's title in the gap
  s += `<line x1="0" y1="${rtB + 11}" x2="${W}" y2="${rtB + 11}" stroke="#c3cbd5" stroke-width="1"/>`;
  s += `<text x="${mL}" y="${cT - 6}" style="font-size:10px;font-weight:600;fill:#3d4856">${t('rt.epiAxis')}</text>`;
  const every = Math.max(1, Math.ceil(18 / ((cB - cT) / ax.n)));   // thin the labels on a short axis
  for (let g = 0; g <= ax.n; g++) { const v = ax.step * g, yy = yc(v);
    if (g) s += `<line x1="${mL}" y1="${yy}" x2="${W - mR}" y2="${yy}" stroke="var(--line)"/>`;
    if (g % every === 0) s += `<text x="${mL - 5}" y="${yy + 3}" text-anchor="end" style="font-size:9px">${fmtN(v)}</text>`; }
  const barW = Math.min(slot * 0.66, 26);
  weeks.forEach((w, i) => { s += caseBarSvg(w, c, bx(i) - barW / 2, barW, yc, cB, 'rt'); });
  s += `<line x1="${mL}" y1="${cB}" x2="${W - mR}" y2="${cB}" stroke="var(--muted)"/>`;
  s += monthLabels(weeks, bx, cB);
  // the reference week (round): faint guide across both areas
  if (nowIdx >= 0) [[mT, rtB], [cT, cB]].forEach(([a, z]) => { s += `<line x1="${edge(nowIdx)}" y1="${a}" x2="${edge(nowIdx)}" y2="${z}" stroke="var(--now)" stroke-width="1" opacity="0.35" stroke-dasharray="2 3"/>`; });
  svg.innerHTML = s;
  drawBrush('rtBrush', allWeeks, i0, i1, c.latest, mL, mR, hasRt ? rtWeeks() : []);

  // tooltip: the hovered week's Rt from every series, then its reported count
  const rtw = new Set(hasRt ? rtWeeks() : []);
  svg.onmousemove = e => { const b = svg.getBoundingClientRect(), i = Math.floor((e.clientX - b.left - mL) / slot), w = weeks[i];
    if (w == null || e.clientX - b.left < mL || e.clientX - b.left > W - mR) return hideTip();
    const rows = shown.map(x => ({ x, j: x.d.dates.indexOf(w) })).filter(o => o.j >= 0);
    const onBox = e.target.closest('.rtser');
    const hint = onBox ? t('tip.clickModelMap') : rtw.has(w) ? t(w === S.rtWeek ? 'tip.shownOnMap' : 'tip.clickMap') : '';
    showTip(`<b>${t('rt.tipHead', { d: fmtDate(w, true) })}</b> <span class="sm">· ${weekRelLabel(w)}</span>`
      + rows.map(({ x, j }) => { const q = x.d.q[j], ens = x.id === S.rtEnsembleId && x.d.n;
        // the ensemble: how many models it averages at this week, and which
        const mem = ens ? ((S.round.models[x.id] || {}).rt_members || []).filter(m => { const rr = rtLoc(m, loc); return rr && rr.dates.includes(w); }) : [];
        return `<div class="row"><span style="color:${modelColor(x.id)}">${esc(modelLabel(x.id))}${ens ? ' ' + esc(tn('rt.ensN', x.d.n[j])) : ''}</span><b>${fmtR(q[RI.med])}</b></div>`
          + (mem.length ? `<div class="sm">${esc(mem.map(modelLabel).join(', '))}</div>` : '')
          + `<div class="sm">${t('rt.tipIv', { r50: `${fmtR(q[RI.lo50])}–${fmtR(q[RI.hi50])}`, r95: `${fmtR(q[RI.lo95])}–${fmtR(q[RI.hi95])}` })} · ${t('rt.pGt1', { p: fmtRtP(x.d.p_gt1[j]) })}</div>`; }).join('')
      + reportedTipRows(w, c, false)
      + (hint ? `<div class="sm" style="margin-top:4px">${hint}</div>` : ''), e.clientX, e.clientY); };
  svg.onmouseleave = hideTip;
  // a click on a week (not on a model's band or interval, which maps the model) maps that week
  svg.onclick = e => { if (e.target.closest('[data-model]')) return;
    const w = weeks[Math.floor((e.clientX - svg.getBoundingClientRect().left - mL) / slot)];
    if (w && rtWeeks().includes(w) && w !== S.rtWeek) setRtWeek(w); };
}

function drawRtLoc() {
  const svg = document.getElementById('rtLocChart');
  if (S.layout.hidden.has('cum')) return;
  const W = svg.clientWidth || 360, m = S.rtMapModel, w = S.rtWeek, esc = rtEsc;
  const zones = S.mapLayer === 'hz' && locProvince(S.location), prov = zones || null;
  // every ticked model with Rt for the mapped week, the map model first (it orders the rows and gives the numbers)
  const ticked = roundHasRt() ? selectedModels('rt') : [];
  const ms = [...new Set([m, ...ticked].filter(Boolean))].filter(id => ticked.includes(id) || id === m);
  document.getElementById('rtLocSub').textContent = m && w
    ? t(ms.length > 1 ? 'rtloc.subMulti' : 'rtloc.sub', { name: modelLabel(m), d: fmtDate(w), rel: weekRelLabel(w) }) : '';
  if (!S.roundRef || !roundHasRt()) return rtNote(svg, t('rt.noRound'));
  if (!m) return rtNote(svg, noneTickedNote('rt'));
  // the level shown on the map: the country and provinces, or a province and its zones
  const head = prov ? [prov] : [NATIONAL], body = prov ? zonesOf(prov).map(l => l.code) : provinces().map(l => l.code);
  const est = (id, code) => { const d = rtLoc(id, code), i = d ? d.dates.indexOf(w) : -1; return i < 0 ? null : { id, q: d.q[i], p: d.p_gt1[i] }; };
  const row = code => { const e = ms.map(id => est(id, code)).filter(Boolean); return e.length ? { code, e, main: e.find(x => x.id === m) || null } : null; };
  const key = r => r.main ? r.main.q[RI.med] : -Infinity;   // rows without the map model's estimate go last
  const top = head.map(row).filter(Boolean), rows = body.map(row).filter(Boolean).sort((a, b) => key(b) - key(a));
  const all = [...top, ...rows], nMissing = body.length - rows.length;
  if (!all.length) return rtNote(svg, t('rtloc.empty', { name: modelLabel(m) }));
  const textW = (str, fs, bold) => { _mctx.font = `${bold ? '600 ' : ''}${fs}px ${getComputedStyle(svg).fontFamily}`; return _mctx.measureText(str).width; };
  const name = code => code === NATIONAL ? t('loc.national') : (locInfo(code) || {}).name || code;
  const val = r => r.main ? `${fmtR(r.main.q[RI.med])}  ${fmtRtP(r.main.p)}` : '';
  // one lane per model inside each row (map model on top), box height from the lane
  const n = ms.length, lane = n > 1 ? Math.max(7, Math.min(11, 40 / n)) : 9, rowH = Math.max(17, n * lane + 10);
  const bh = n > 1 ? lane * 0.55 : 9, dotR = n > 1 ? Math.max(2, Math.min(4.5, lane * 0.33)) : 4.5;
  const laneY = (y, k) => y + (k - (n - 1) / 2) * lane;
  const mL = Math.min(W * 0.32, Math.max(...all.map(r => textW(name(r.code), 10, r.code === S.location))) + 12);
  const mR = Math.max(textW(t('rtloc.colHead'), 8.5), ...all.map(r => textW(val(r), 9.5))) + 22, mT = 26, gap = top.length && rows.length ? 6 : 0;
  const H = mT + all.length * rowH + gap + (nMissing ? 18 : 6);
  svg.setAttribute('height', H);
  const rg = rtRange(all.flatMap(r => r.e.map(x => x.q))), x0 = mL, x1 = W - mR, xOf = v => x0 + (Math.min(v, rg.hi) - rg.lo) / (rg.hi - rg.lo) * (x1 - x0);
  const yEnd = mT + all.length * rowH + gap;
  let s = '';
  s += `<rect x="${x0}" y="${mT - 4}" width="${xOf(1) - x0}" height="${yEnd - mT + 4}" fill="${RT_DOWN}" opacity="0.06"/>`;
  s += `<rect x="${xOf(1)}" y="${mT - 4}" width="${x1 - xOf(1)}" height="${yEnd - mT + 4}" fill="${RT_UP}" opacity="0.06"/>`;
  for (let v = rg.lo; v <= rg.hi + 1e-9; v += rg.step) { const xx = xOf(v);
    s += `<line x1="${xx}" y1="${mT - 4}" x2="${xx}" y2="${yEnd}" stroke="var(--line)"/>`;
    s += `<text x="${xx}" y="${mT - 9}" text-anchor="middle" style="font-size:9px">${rg.fmt(v)}</text>`; }
  s += `<text x="${x1 + 14}" y="${mT - 9}" style="font-size:8.5px;fill:#8a94a3">${t('rtloc.colHead')}</text>`;
  all.forEach((r, k) => { const y = mT + k * rowH + (k >= top.length ? gap : 0) + rowH / 2, sel = r.code === S.location;
    if (sel) s += `<rect x="0" y="${y - rowH / 2}" width="${W}" height="${rowH}" fill="var(--accent)" opacity="0.1"/>`;
    s += `<g class="rtrow" data-loc="${r.code}" style="cursor:pointer"><rect x="0" y="${y - rowH / 2}" width="${W}" height="${rowH}" fill="transparent"/>`;
    s += `<text x="${mL - 8}" y="${y + 3.5}" text-anchor="end" style="font-size:10px;${sel ? 'font-weight:600;fill:#1b2430' : 'fill:#5f6b7a'}">${esc(name(r.code))}</text>`;
    ms.forEach((id, j) => { const x = r.e.find(e => e.id === id); if (!x) return;
      const q = x.q, col = modelColor(id), yy = laneY(y, j);
      s += `<line x1="${xOf(q[RI.lo95])}" y1="${yy}" x2="${xOf(q[RI.hi95])}" y2="${yy}" stroke="${col}" stroke-width="1.5" opacity="${RT_IV.w95}"/>`;
      s += `<rect x="${xOf(q[RI.lo50])}" y="${yy - bh / 2}" width="${Math.max(1, xOf(q[RI.hi50]) - xOf(q[RI.lo50]))}" height="${bh}" fill="${col}" fill-opacity="${RT_IV.fill50}" stroke="${col}" stroke-opacity="${RT_IV.edge50}" stroke-width="1.2"/>`;
      s += `<circle cx="${xOf(q[RI.med])}" cy="${yy}" r="${dotR}" fill="${col}" stroke="#fff" stroke-width="1.2"/>`;
      if (q[RI.hi95] > rg.hi) s += `<path d="M${x1 - 5} ${yy - 3} L${x1} ${yy} L${x1 - 5} ${yy + 3} Z" fill="${col}"/>`; });
    if (r.main) s += `<text x="${x1 + 14}" y="${y + 3.5}" style="font-size:9.5px;fill:#1b2430">${fmtR(r.main.q[RI.med])}<tspan style="fill:#8a94a3"> · ${fmtRtP(r.main.p)}</tspan></text>`;
    s += '</g>'; });
  s += `<line x1="${xOf(1)}" y1="${mT - 4}" x2="${xOf(1)}" y2="${yEnd}" stroke="#1b2430" stroke-width="1.5"/>`;
  if (nMissing) s += `<text x="${mL}" y="${H - 5}" style="font-size:9px;fill:#8a94a3;font-style:italic">${esc(tn(prov ? 'rtloc.missingZones' : 'rtloc.missingProv', nMissing))}</text>`;
  svg.innerHTML = s;
  svg.onclick = e => { const g = e.target.closest('.rtrow'); if (g) selectLocation(g.dataset.loc); };
  svg.onmousemove = e => { const g = e.target.closest('.rtrow'); if (!g) return hideTip();
    const r = all.find(x => x.code === g.dataset.loc);
    showTip(`<b>${esc(locName(r.code))}</b> <span class="sm">· ${t('rt.tipHead', { d: fmtDate(w, true) })}</span>`
      + r.e.map(({ id, q, p }) => `<div class="row"><span style="color:${modelColor(id)}">${esc(modelLabel(id))}</span><b>${fmtR(q[RI.med])}</b></div>`
        + `<div class="sm">${t('rt.tipIv', { r50: `${fmtR(q[RI.lo50])}–${fmtR(q[RI.hi50])}`, r95: `${fmtR(q[RI.lo95])}–${fmtR(q[RI.hi95])}` })} · ${t('rt.pGt1', { p: fmtRtP(p) })}</div>`).join('')
      + `<div class="sm" style="margin-top:4px">${t(r.code === S.location ? 'rtloc.selected' : 'rtloc.click')}</div>`, e.clientX, e.clientY); };
  svg.onmouseleave = hideTip;
}
