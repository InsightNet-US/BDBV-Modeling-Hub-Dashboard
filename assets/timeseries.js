/* Weekly confirmed cases by week of symptom onset: reported counts from the latest release (the part
   known at round time in blue, cases reported since the round stacked on top in a lighter blue),
   nowcast/forecast from the ensemble (hub or dashboard; dotted outline + optional interval) and
   selected team models (points + 50% and 95% intervals). The legend keys the chart only; the models'
   colours are in the ribbon above the footer (app.js drawRibbon). */
function drawTS() {
  const svg = document.getElementById('tsChart'), empty = document.getElementById('tsEmpty');
  const R = S.roundRef, loc = S.location, maxH = Math.max(0, ...(S.manifest.horizons || [3]));
  const legend = document.getElementById('tsLegend');
  if (S.layout.hidden.has('weekly')) return;   // panel hidden: drawn again when shown
  svg.innerHTML = ''; empty.style.display = 'none';
  if (!S.obsRound) { clearBrush('tsBrush'); return; }

  const c = caseObsCtx(loc), { obs, latest, asOf, latestAsOf, older, lastComplete, knownAtRound } = c;
  const { allWeeks, nowIdxAll } = caseWeekList();
  const [i0, i1] = weekWindow(allWeeks, nowIdxAll);   // the brush strip's window (default: recent weeks)
  const weeks = allWeeks.slice(i0, i1 + 1);
  const nowIdx = R ? weeks.indexOf(R) : -1;
  const total = weeks.length;
  const mapIdx = S.mapWeek ? weeks.indexOf(S.mapWeek) : -1, mappable = S.round ? new Set(roundWeeks()) : new Set();

  // models
  const ens = S.ensembleId ? modelLoc(S.ensembleId, loc) : null;
  const showEnsCI = !!(ens && isTicked(S.ensembleId)), dash = S.ensembleSource === 'dashboard';
  const teams = selectedModels().filter(id => id !== S.ensembleId).map(id => ({ id, name: modelLabel(id), color: modelColor(id), m: modelLoc(id, loc) })).filter(tm => tm.m);
  const anyModel = ens || teams.length;
  const qAt = (m, w) => { const i = m.weeks.indexOf(w); return i < 0 ? null : m.q[i]; };

  document.getElementById('tsSub').textContent = locName(loc);   // round and data dates are in the header strip and the legend
  legend.innerHTML = `<span class="chip"><i style="background:var(--past)"></i>${t('ts.leg.reported', { d: fmtDate(asOf) })}</span>`
    + (older ? `<span class="chip"><i style="background:var(--since)"></i>${t('ts.leg.since', { d: fmtDate(latestAsOf) })}</span>` : '')
    + `<span class="chip"><i style="background:repeating-linear-gradient(135deg,var(--past) 0 2px,#fff 2px 4px)"></i>${t('ts.leg.inProgress')}</span>`
    + (ens ? `<span class="chip"><i style="border:1.5px dashed var(--median);background:transparent"></i>${dash ? t(showEnsCI ? 'ts.leg.ensMedianCIDash' : 'ts.leg.ensMedianDash') : t(showEnsCI ? 'ts.leg.ensMedianCI' : 'ts.leg.ensMedian')}</span>` : '')
    + (mapIdx >= 0 ? `<span class="chip"><i style="background:var(--accent);opacity:.35"></i>${t('ts.leg.weekOnMap')}</span>` : '');

  if (S.round && !anyModel && roundModels().length) {
    empty.style.display = 'block';
    const others = modelsForLocation(loc).filter(id => id !== S.ensembleId);
    if (others.length) empty.innerHTML = tn('ts.emptyOthers', others.length, { loc: locName(loc), list: others.map(modelLabel).join(', ') });
    else empty.innerHTML = t(loc === NATIONAL ? 'ts.emptyNational' : 'ts.emptyLoc', { loc: locName(loc) });
  } else if (!S.round) {
    empty.style.display = 'block';
    empty.innerHTML = t('ts.emptyNoSub', { d: fmtDate(S.manifest.accepted_reference_dates[0] || '', true) });
  }
  // measure after the header (sub + legend) has been updated, since it can wrap and change the height
  const W = svg.clientWidth || 600, H = svg.clientHeight || 300;
  const mL = 42, mR = 12, mT = 18, mB = 36, iw = W - mL - mR, ih = H - mT - mB;

  // y scale
  let vals = [1];
  weeks.forEach(w => {
    if (obs[w] != null) vals.push(obs[w]);
    if (latest[w] != null) vals.push(latest[w]);
    if (ens) { const q = qAt(ens, w); if (q) vals.push(q[QI.med], showEnsCI ? q[QI.hi95] : 0); }
    teams.forEach(tm => { const q = qAt(tm.m, w); if (q) vals.push(q[QI.hi95]); });
  });
  // round ticks (niceAxis in app.js): 4 to 8 of them, axis top at most 25% above the data max
  const ax = niceAxis(Math.max(...vals) * 1.08), step = ax.step, ticks = ax.n, ymax = ax.top;
  const slotW = iw / total, barW = Math.min(slotW * 0.66, 26);
  const bx = i => mL + (i + 0.5) * slotW, edge = i => mL + i * slotW;
  const y = v => mT + ih - (v / ymax) * ih, y0 = y(0);

  let s = caseBarDefs('');
  for (let g = 0; g <= ticks; g++) { const val = step * g, yy = y(val);
    s += `<line x1="${mL}" y1="${yy}" x2="${W - mR}" y2="${yy}" stroke="var(--line)"/>`;
    s += `<text x="${mL - 6}" y="${yy + 3}" text-anchor="end">${fmtN(val)}</text>`; }
  s += `<line x1="${mL}" y1="${y0}" x2="${W - mR}" y2="${y0}" stroke="var(--muted)"/>`;
  s += monthLabels(weeks, bx, y0);
  s += `<text x="${mL}" y="${H - 4}" style="fill:#5b6675;font-size:9px">${t('ts.axis')}</text>`;

  // forecast window shading: week 0 (the reference week) through the longest horizon
  if (nowIdx >= 0) {
    const hx0 = edge(nowIdx), hx1 = edge(Math.min(total, nowIdx + 1 + maxH));
    if (hx1 > hx0) s += `<rect x="${hx0}" y="${mT}" width="${hx1 - hx0}" height="${ih}" fill="var(--accent)" opacity="0.07"/>`;
  }
  // the week currently shown on the map
  if (mapIdx >= 0) {
    s += `<rect x="${edge(mapIdx)}" y="${mT}" width="${slotW}" height="${ih}" fill="var(--accent)" opacity="0.13"/>`;
    s += `<rect x="${edge(mapIdx)}" y="${mT}" width="${slotW}" height="3" fill="var(--accent)" opacity="0.6"/>`;
  }

  // bars
  weeks.forEach((w, i) => {
    const cx = bx(i), x0 = cx - barW / 2, cur = latest[w];
    const eq = ens ? qAt(ens, w) : null;
    s += caseBarSvg(w, c, x0, barW, y, y0, '');
    // ensemble median: dotted outline drawn over the bars (a reported count can exceed the median), with a
    // white halo so the dashes read over either blue
    if (eq) { const top = y(eq[QI.med]), h = Math.max(0, y0 - top);
      if (cur > 0 && y(cur) < y0) s += `<rect x="${x0}" y="${top}" width="${barW}" height="${h}" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="3 3" opacity="0.8" rx="2"/>`;
      s += `<rect x="${x0}" y="${top}" width="${barW}" height="${h}" fill="none" stroke="var(--median)" stroke-width="1.5" stroke-dasharray="3 3" rx="2"/>`; }
    // ensemble intervals: thin 95% whisker with caps, thicker 50% segment over it
    if (showEnsCI && eq && eq[QI.hi95] > eq[QI.lo95]) { const yl = y(eq[QI.lo95]), yh = y(eq[QI.hi95]), cap = Math.min(barW * 0.32, 7);
      s += `<line x1="${cx}" y1="${yh}" x2="${cx}" y2="${yl}" stroke="var(--muted)" stroke-width="1.5"/>`;
      s += `<line x1="${cx - cap}" y1="${yh}" x2="${cx + cap}" y2="${yh}" stroke="var(--muted)" stroke-width="1.5"/>`;
      s += `<line x1="${cx - cap}" y1="${yl}" x2="${cx + cap}" y2="${yl}" stroke="var(--muted)" stroke-width="1.5"/>`;
      s += `<line x1="${cx}" y1="${y(eq[QI.hi50])}" x2="${cx}" y2="${y(eq[QI.lo50])}" stroke="var(--muted)" stroke-width="5" stroke-linecap="butt" opacity="0.55"/>`; }
    // ensemble size: "n=9" just above the 95% whisker (or the median outline when the intervals are off)
    if (eq && ens.n_models_wk) { const k = ens.weeks.indexOf(w), n = k >= 0 ? ens.n_models_wk[k] : null;
      if (n != null) { const yt = y(showEnsCI && eq[QI.hi95] > eq[QI.lo95] ? eq[QI.hi95] : eq[QI.med]);
        s += `<text x="${cx}" y="${Math.max(mT + 8, yt - 5)}" text-anchor="middle" style="font-size:8px;fill:#6b7684">n=${n}</text>`; } }
    // team overlays
    const nB = teams.length, jw = slotW * 0.26;
    teams.forEach((tm, k) => { const q = qAt(tm.m, w); if (!q) return;
      const off = (nB <= 1 ? 0 : (k / (nB - 1) - 0.5)) * 2 * jw, x = cx + off;
      s += `<line x1="${x}" y1="${y(q[QI.hi95])}" x2="${x}" y2="${y(q[QI.lo95])}" stroke="${tm.color}" stroke-width="1.5" opacity="0.6"/>`;
      s += `<line x1="${x - 2}" y1="${y(q[QI.hi95])}" x2="${x + 2}" y2="${y(q[QI.hi95])}" stroke="${tm.color}" stroke-width="1.5" opacity="0.8"/>`;
      s += `<line x1="${x - 2}" y1="${y(q[QI.lo95])}" x2="${x + 2}" y2="${y(q[QI.lo95])}" stroke="${tm.color}" stroke-width="1.5" opacity="0.8"/>`;
      s += `<line x1="${x}" y1="${y(q[QI.hi50])}" x2="${x}" y2="${y(q[QI.lo50])}" stroke="${tm.color}" stroke-width="4.5" opacity="0.55"/>`;
      s += `<circle cx="${x}" cy="${y(q[QI.med])}" r="3" fill="${tm.color}" stroke="#fff" stroke-width="0.6"/>`; });
    s += `<rect class="hit" data-i="${i}" x="${cx - slotW / 2}" y="${mT}" width="${slotW}" height="${ih}" fill="transparent"/>`;
  });

  if (nowIdx >= 0) {
    // faint guide between the last closed week (nowcast) and the reference week (forecast week 0)
    const nx = edge(nowIdx);
    s += `<line x1="${nx}" y1="${mT}" x2="${nx}" y2="${mT + ih}" stroke="var(--now)" stroke-width="1" opacity="0.35" stroke-dasharray="2 3"/>`;
  }
  svg.innerHTML = s;
  drawBrush('tsBrush', allWeeks, i0, i1, latest, mL, mR, S.round ? roundWeeks() : []);

  svg.querySelectorAll('.hit').forEach(r => {
    r.addEventListener('mousemove', e => {
      const i = +r.dataset.i, w = weeks[i], rel = nowIdx >= 0 ? i - nowIdx : null;
      const hasModelHere = (ens && qAt(ens, w)) || teams.some(tm => qAt(tm.m, w));
      const kind = rel == null ? '' : rel === 0 ? t('tip.kindFc0') : rel > 0 ? t('tip.kindFc', { n: rel }) : hasModelHere ? t('tip.kindNc') : '';
      let rows = reportedTipRows(w, c, rel != null && rel <= 0);
      if (ens) {
        const q = qAt(ens, w), nm = ens.n_models_wk ? ens.n_models_wk[ens.weeks.indexOf(w)] : null;
        if (q) rows += `<div class="row"><span style="color:var(--median)">${t(dash ? 'tip.ensembleDash' : 'tip.ensemble')}${nm ? ` <span class="sm">${tn('tip.ensModels', nm)}</span>` : ''}</span><b>${fmtN(q[QI.med])} <span class="sm">${t('tip.ranges', { r50: fmtRange(q, 50), r95: fmtRange(q) })}</span></b></div>`;
      }
      teams.forEach(tm => { const q = qAt(tm.m, w); if (q) rows += `<div class="row"><span style="color:${tm.color}">${tm.name}</span><b>${fmtN(q[QI.med])} <span class="sm">${t('tip.ranges', { r50: fmtRange(q, 50), r95: fmtRange(q) })}</span></b></div>`; });
      const hasModel = (ens && qAt(ens, w)) || teams.some(tm => qAt(tm.m, w));
      const mapHint = mappable.has(w) ? `<div class="sm" style="margin-top:4px">${t(w === S.mapWeek ? 'tip.shownOnMap' : 'tip.clickMap')}</div>` : '';
      showTip(`<b>${t('tip.weekEnding', { d: fmtDate(w, true) })}</b>${kind}${rows}${mapHint}`, e.clientX, e.clientY);
    });
    r.addEventListener('mouseleave', hideTip);
    r.addEventListener('click', () => { const w = weeks[+r.dataset.i]; if (mappable.has(w) && w !== S.mapWeek) setMapWeek(w); });
  });
}

/* ---------- reported cases, shared with the Rt view's epidemic curve (rt.js drawRtTime) ---------- */
/** observed counts for a location: the round's release (obs) and the latest (latest), with the flags the bars
    and tooltips need */
function caseObsCtx(loc) {
  const obs = obsMap(S.obsRound, loc), latest = obsMap(S.obsLatest, loc);
  const asOf = S.obsRound.as_of, latestAsOf = S.obsLatest.as_of, older = latestAsOf !== asOf;   // older: a round before the latest release
  const lastComplete = S.obsLatest.last_complete_week;   // "week in progress" follows the latest release
  // observed versions share one zero-padded week list, so "known at round time" is a date test: the week had
  // started by that release (last_complete_week is the Saturday strictly before as_of)
  const knownAtRound = w => older && w <= addDays(S.obsRound.last_complete_week, 7);
  return { obs, latest, asOf, latestAsOf, older, lastComplete, knownAtRound };
}
/** weeks: union of observed weeks and round weeks, contiguous Saturdays; nowIdxAll = the reference week (or
    the last complete week without a round) */
function caseWeekList() {
  const R = S.roundRef, lastComplete = S.obsLatest.last_complete_week;
  let allWeeks = S.round ? S.round.weeks.slice() : S.obsRound.weeks.slice();
  if (S.round) { const ow = S.obsRound.weeks; if (ow[0] < allWeeks[0]) { let w = ow[0]; const pre = []; while (w < allWeeks[0]) { pre.push(w); w = addDays(w, 7); } allWeeks = pre.concat(allWeeks); } }
  if (S.round) { const lw = S.obsLatest.weeks, lastL = lw[lw.length - 1]; let w = allWeeks[allWeeks.length - 1]; while (w < lastL) { w = addDays(w, 7); allWeeks.push(w); } }   // observed weeks past the horizon of an old round
  const nowIdxAll = R ? allWeeks.indexOf(R) : allWeeks.indexOf(lastComplete);
  return { allWeeks, nowIdxAll };
}
/** hatch patterns for weeks in progress; p prefixes the ids (one set per SVG: a pattern inside a hidden SVG
    does not paint) */
function caseBarDefs(p) {
  return `<defs><pattern id="${p}hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#fff"/><rect width="2" height="4" fill="var(--past)"/></pattern>`
    + `<pattern id="${p}hatchSince" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#fff"/><rect width="2" height="4" fill="var(--since)"/></pattern></defs>`;
}
/** one week's bar: current count; the part known at round time in --past, cases reported since the round in
    --since, the week in progress hatched; a downward revision as a hollow outline */
function caseBarSvg(w, c, x0, barW, y, y0, p) {
  const { obs, latest, older, lastComplete, knownAtRound } = c;
  const cur = latest[w], known = knownAtRound(w), atRound = older ? (obs[w] || 0) : cur, partial = w > lastComplete;
  let s = '';
  if (cur > 0) { const top = y(cur), base = Math.min(atRound, cur);
    if (cur > base) {
      s += `<rect x="${x0}" y="${top}" width="${barW}" height="${y0 - top}" fill="${partial ? `url(#${p}hatchSince)` : 'var(--since)'}" rx="2"/>`;
      if (partial) s += `<rect x="${x0}" y="${top}" width="${barW}" height="${y0 - top}" fill="none" stroke="var(--since)" stroke-width="1" rx="2"/>`; }
    if (base > 0) { const bt = y(base), rx = cur > base ? '' : ' rx="2"';   // square junction when stacked
      s += `<rect x="${x0}" y="${bt}" width="${barW}" height="${y0 - bt}" fill="${partial ? `url(#${p}hatch)` : 'var(--past)'}"${rx}/>`;
      if (partial) s += `<rect x="${x0}" y="${bt}" width="${barW}" height="${y0 - bt}" fill="none" stroke="var(--past)" stroke-width="1"${rx}/>`; } }
  if (known && atRound > (cur || 0) && y(cur || 0) - y(atRound) >= 2)
    s += `<rect x="${x0}" y="${y(atRound)}" width="${barW}" height="${y(cur || 0) - y(atRound)}" fill="none" stroke="var(--past)" stroke-width="1"/>`;
  return s;
}
/** x axis: a tick every week, the first Saturday of each month labelled (a label that would collide with the
    previous one is skipped) */
function monthLabels(weeks, bx, y0) {
  let s = '', lastMonth = weeks.length ? weeks[0].slice(0, 7) : null, lastLabelX = -Infinity;
  weeks.forEach((w, i) => {
    s += `<line x1="${bx(i)}" y1="${y0}" x2="${bx(i)}" y2="${y0 + 4}" stroke="var(--muted)"/>`;
    const m = w.slice(0, 7);
    if (m !== lastMonth && bx(i) - lastLabelX > (LANG === 'fr' ? 52 : 44)) { s += `<text x="${bx(i)}" y="${y0 + 16}" text-anchor="middle">${fmtDate(w)}</text>`; lastLabelX = bx(i); }
    lastMonth = m;
  });
  return s;
}
/** tooltip rows for a week's reported count (latest release, the change since the round's release); noData:
    say "no data" when nothing was reported */
function reportedTipRows(w, c, noData) {
  const { obs, latest, asOf, latestAsOf, lastComplete, knownAtRound } = c;
  let rows = '';
  if (latest[w] != null) {
    const known = knownAtRound(w), diff = known ? latest[w] - obs[w] : 0;
    rows += `<div class="row"><span>${t('tip.reported', { d: fmtDate(latestAsOf) })}${w > lastComplete ? ` <span class="sm">${t('tip.inProgress')}</span>` : ''}</span><b>${fmtN(latest[w])}${diff ? ` <span class="sm">${t('tip.since', { n: (diff > 0 ? '+' : '\u2212') + fmtN(Math.abs(diff)) })}</span>` : ''}</b></div>`;
    if (known) rows += `<div class="row"><span>${t('tip.atRound', { d: fmtDate(asOf) })}</span><b>${fmtN(obs[w])}</b></div>`;
  } else if (noData) rows += `<div class="row"><span>${t('tip.reportedLbl')}</span><b>${t('tip.noData')}</b></div>`;
  return rows;
}

/* ---------- week-window brush under the chart ----------
   S.layout.weeks is null (default window) or {start, end} with ISO Saturdays or the sentinels 'first' /
   'last' (a side dragged to the strip's end follows the data as new weeks arrive). Persisted with the
   panel layout (bdbv-layout, ?weeks=start,end, Reset layout). The same window drives the Rt view's strip
   (#rtBrush under the Rt chart and epidemic curve, rt.js). */
const BRUSH_MIN = 4;
const BRUSH = {};   // per strip id, what drawBrush last rendered: {weeks, n, i0, i1, mL, mR}
function clearBrush(id) { const b = document.getElementById(id); if (b) b.innerHTML = ''; BRUSH[id] = null; }

/** [i0, i1] inclusive indices into allWeeks. Default: 24 weeks ending 4 weeks after the reference week. */
function weekWindow(allWeeks, nowIdxAll) {
  const n = allWeeks.length, minW = Math.min(BRUSH_MIN, n);
  const end = Math.min(n, (nowIdxAll >= 0 ? nowIdxAll : n - 1) + 4);
  const dflt = [Math.max(0, end - 24), Math.max(0, end - 1)];
  const w = S.layout.weeks;
  if (!w || !n) return dflt;
  let i0 = w.start === 'first' ? 0 : allWeeks.findIndex(x => x >= w.start);
  let i1 = w.end === 'last' ? n - 1 : -1;
  if (w.end !== 'last') allWeeks.forEach((x, k) => { if (x <= w.end) i1 = k; });
  if (i0 < 0) i0 = n - 1;   // start after the last week
  if (i1 < 0) i1 = 0;       // end before the first week
  if (i0 > i1 || i1 - i0 + 1 < minW) return dflt;
  return [i0, i1];
}

/** the strip `id`: observed counts over all weeks, the window [i0, i1], and a band over `band` (the weeks
    with model output, or with Rt) */
function drawBrush(id, allWeeks, i0, i1, obs, mL, mR, band) {
  const b = document.getElementById(id); if (!b) return;
  const W = b.clientWidth || 600, H = b.clientHeight || 38, n = allWeeks.length;
  const labels = W >= 320, top = 3, bh = H - top - (labels ? 12 : 3);
  const slot = (W - mL - mR) / Math.max(1, n), x = i => mL + i * slot;
  const vals = allWeeks.map(w => obs[w] || 0), vmax = Math.max(1, ...vals);
  let s = '';
  const rw = band || [];   // band over the weeks with model output (nowcast + forecast) or Rt
  if (rw.length) { const a = allWeeks.indexOf(rw[0]), z = allWeeks.indexOf(rw[rw.length - 1]);
    if (a >= 0 && z >= 0) s += `<rect x="${x(a)}" y="${top}" width="${x(z + 1) - x(a)}" height="${bh}" fill="var(--now)" opacity="0.1"/>`; }
  vals.forEach((v, i) => { if (v > 0) { const h = Math.max(1, v / vmax * bh);
    s += `<rect x="${x(i) + slot * 0.15}" y="${top + bh - h}" width="${Math.max(1, slot * 0.7)}" height="${h}" fill="var(--past)" opacity="0.45"/>`; } });
  s += `<line x1="${mL}" y1="${top + bh}" x2="${W - mR}" y2="${top + bh}" stroke="var(--line)"/>`;
  const wx0 = x(i0), wx1 = x(i1 + 1);
  s += `<rect class="brush-win" x="${wx0}" y="${top - 1}" width="${wx1 - wx0}" height="${bh + 2}" rx="2"/>`;
  s += `<rect class="brush-h" data-side="start" x="${wx0 - 3.5}" y="${top + 1}" width="7" height="${bh - 2}" rx="2"/>`;
  s += `<rect class="brush-h" data-side="end" x="${wx1 - 3.5}" y="${top + 1}" width="7" height="${bh - 2}" rx="2"/>`;
  if (labels) s += `<text x="${mL}" y="${H - 2}">${fmtDate(allWeeks[0], true)}</text><text x="${W - mR}" y="${H - 2}" text-anchor="end">${fmtDate(allWeeks[n - 1], true)}</text>`;
  const label = `${t('ts.brush')} · ${fmtDate(allWeeks[i0])} – ${fmtDate(allWeeks[i1], true)}`;
  b.innerHTML = `<title>${label}</title>` + s;
  b.setAttribute('aria-label', label);
  BRUSH[id] = { weeks: allWeeks, n, i0, i1, mL, mR };
}

/** pointer handling on the strip root (its content is re-rendered every frame, so nothing is attached
 *  to the handles themselves): handles resize, the window pans, a drag elsewhere draws a new window; a
 *  plain click does nothing; double-click restores the default window. */
function wireBrush(id, redraw) {
  const b = document.getElementById(id); if (!b) return;
  let drag = null, raf = null;
  const st = () => BRUSH[id];
  const idxAt = cx => { const B = st(), r = b.getBoundingClientRect(), slot = (r.width - B.mL - B.mR) / B.n;
    return Math.max(0, Math.min(B.n - 1, Math.floor((cx - r.left - B.mL) / slot))); };
  const set = (i0, i1) => { const B = st();
    S.layout.weeks = { start: i0 <= 0 ? 'first' : B.weeks[i0], end: i1 >= B.n - 1 ? 'last' : B.weeks[i1] };
    if (!raf) raf = requestAnimationFrame(() => { raf = null; redraw(); });
  };
  b.addEventListener('pointerdown', e => {
    const B = st(); if (!B || e.button !== 0) return;
    const h = e.target.closest('.brush-h'), win = e.target.closest('.brush-win'), i = idxAt(e.clientX);
    drag = { mode: h ? h.dataset.side : win ? 'pan' : 'new', x0: e.clientX, i0: B.i0, i1: B.i1, anchor: i, grab: i - B.i0, moved: false };
    b.setPointerCapture(e.pointerId); e.preventDefault();
  });
  b.addEventListener('pointermove', e => {
    if (!drag || !st()) return;
    if (!drag.moved) { if (Math.abs(e.clientX - drag.x0) < 4) return; drag.moved = true; document.body.classList.add('brushing'); document.body.dataset.brush = drag.mode === 'pan' ? 'pan' : 'resize'; }
    const n = st().n, minW = Math.min(BRUSH_MIN, n), i = idxAt(e.clientX);
    let i0 = drag.i0, i1 = drag.i1;
    if (drag.mode === 'start') i0 = Math.min(i, drag.i1 - minW + 1);
    else if (drag.mode === 'end') i1 = Math.max(i, drag.i0 + minW - 1);
    else if (drag.mode === 'pan') { const w = drag.i1 - drag.i0; i0 = Math.max(0, Math.min(n - 1 - w, i - drag.grab)); i1 = i0 + w; }
    else { i0 = Math.min(drag.anchor, i); i1 = Math.max(drag.anchor, i);
      if (i1 - i0 + 1 < minW) { i1 = Math.min(n - 1, i0 + minW - 1); i0 = Math.max(0, i1 - minW + 1); } }
    set(Math.max(0, i0), Math.min(n - 1, i1));
  });
  const end = () => { if (!drag) return; const moved = drag.moved; drag = null;
    document.body.classList.remove('brushing'); delete document.body.dataset.brush; if (moved) saveLayout(); };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => b.addEventListener(ev, end));
  b.addEventListener('dblclick', () => { S.layout.weeks = null; redraw(); saveLayout(); });
}
