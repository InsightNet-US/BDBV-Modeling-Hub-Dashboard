/* Team colours. One distinct hue per team, most distinct hues first; teams take them in the order they first
   submitted (then by name), so a model keeps its colour across rounds and a new team does not shift the others.
   Models of the same team get darker / lighter shades of the hue. Blue is reserved for observed data and the
   ensemble (hub or dashboard) and teal is the Rt / trend "declining" colour, so no team hue is either. */
const TEAM_HUES = [
  '#e31a1c',  // red
  '#33a02c',  // green
  '#ff7f00',  // orange
  '#6a3d9a',  // purple
  '#e7298a',  // magenta
  '#8c510a',  // brown
  '#555555',  // grey
  '#b8a000',  // mustard
  '#f781bf',  // pink
  '#6b8e23',  // olive
  '#800026',  // maroon
  '#b294c7',  // lavender
  '#c49a6c',  // tan
  '#1a1a1a',  // black
];
function hexToRgb(h) { return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); }
function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',') + ')';
}
/* t < 0 darkens towards black, t > 0 lightens towards white */
function shade(h, t) { return t < 0 ? mix(h, '#000000', -t) : mix(h, '#ffffff', t); }
/** models: {id: meta}; firstSeen: {id: first round date}. Returns {id: cssColor}. Ensemble ids (one or a list)
    are coloured var(--median). */
function assignColors(models, ensembleId, firstSeen = {}) {
  const ens = new Set([].concat(ensembleId || []).filter(Boolean));
  const teams = {};
  Object.keys(models).sort().forEach(id => {
    if (ens.has(id)) return;
    const t = models[id].team_abbr || id.split('-')[0];
    (teams[t] = teams[t] || []).push(id);
  });
  const out = {};
  ens.forEach(id => { out[id] = 'var(--median)'; });
  const first = t => teams[t].map(id => firstSeen[id] || '9999').sort()[0];
  Object.keys(teams).sort((a, b) => first(a).localeCompare(first(b)) || a.localeCompare(b, 'en', { sensitivity: 'base' })).forEach((t, i) => {
    const hue = TEAM_HUES[i % TEAM_HUES.length], ids = teams[t];
    ids.forEach((id, k) => { out[id] = ids.length === 1 ? hue : shade(hue, -0.3 + 0.75 * k / (ids.length - 1)); });
  });
  return out;
}
/* 0..1 -> single-hue sequential ramp (light to deep purple) for probabilities */
const P_STOPS = ['#f4f1f9', '#cdc0e3', '#9e86c8', '#6f4fa8', '#44207d'];
function colorForP(p) {
  p = Math.max(0, Math.min(1, p));
  const x = p * (P_STOPS.length - 1), i = Math.min(P_STOPS.length - 2, Math.floor(x));
  return mix(P_STOPS[i], P_STOPS[i + 1], x - i);
}
const P_GRADIENT = `linear-gradient(90deg,${P_STOPS.join(',')})`;
/* 0..1 -> diverging at 0.5 for the probability of an increase: teal below even odds (as the trend fans'
   "decrease" arrows; ColorBrewer BrBG), near white at 50%, orange above (ColorBrewer Oranges, the "increase"
   arrows). The legend bar marks the 50% midpoint. */
const I_STOPS = ['#01665e', '#35978f', '#80cdc1', '#c7eae5', '#f7f7f7', '#fdd0a2', '#fd8d3c', '#d94801', '#7f2704'];
const I_GRADIENT = `linear-gradient(90deg,transparent calc(50% - 1px),#1b2430 calc(50% - 1px) calc(50% + 1px),transparent calc(50% + 1px)),linear-gradient(90deg,${I_STOPS.join(',')})`;
function colorForInc(p) {
  p = Math.max(0, Math.min(1, p));
  const x = p * (I_STOPS.length - 1), i = Math.min(I_STOPS.length - 2, Math.floor(x));
  return mix(I_STOPS[i], I_STOPS[i + 1], x - i);
}
/* 0..1 -> ColorBrewer YlOrRd (9 classes, interpolated) for case counts, log-scaled by the caller; a median of
   0 is the pale-yellow start of the scale, not a separate grey, so it does not look like missing data. Close to
   the reds of the INRB epidemic dashboard (inrb-umie.github.io/BDBV2026-Epidemic_Dashboard) without its grey. */
const N_STOPS = ['#ffffcc', '#ffeda0', '#fed976', '#feb24c', '#fd8d3c', '#fc4e2a', '#e31a1c', '#bd0026', '#800026'];
const N_GRADIENT = `linear-gradient(90deg,${N_STOPS.join(',')})`;
function colorFor(p) {
  p = Math.max(0, Math.min(1, p));
  const x = p * (N_STOPS.length - 1), i = Math.min(N_STOPS.length - 2, Math.floor(x));
  return mix(N_STOPS[i], N_STOPS[i + 1], x - i);
}

/* Rt outcomes have scales of their own (no scale is shared across outcomes).
   Median Rt: ColorBrewer PiYG on a log2 scale diverging at 1, green (declining) from RT_MAP_MIN through a pale
   cream at 1 (not white, so it does not read as the grey 'no output' fill) to magenta (growing) at RT_MAP_MAX;
   the legend bar marks Rt = 1. The Rt charts' declining / growing tints
   (rt.js RT_DOWN / RT_UP) are this scale's ends. */
const RT_MAP_MIN = 0.5, RT_MAP_MAX = 2;
const RT_STOPS = ['#276419', '#4d9221', '#7fbc41', '#b8e186', '#e3efb4', '#fbefbe', '#f9d3df', '#f1b6da', '#de77ae', '#c51b7d', '#8e0152'];
const RT_GRADIENT = `linear-gradient(90deg,transparent calc(50% - 1px),#1b2430 calc(50% - 1px) calc(50% + 1px),transparent calc(50% + 1px)),linear-gradient(90deg,${RT_STOPS.join(',')})`;
const ramp = (stops, x) => { x = Math.max(0, Math.min(1, x)) * (stops.length - 1); const i = Math.min(stops.length - 2, Math.floor(x)); return mix(stops[i], stops[i + 1], x - i); };
function colorForRt(r) { return ramp(RT_STOPS, (Math.log2(Math.min(RT_MAP_MAX, Math.max(RT_MAP_MIN, r))) + 1) / 2); }
/* P(Rt > 1): diverging at 50%, blue below (deep navy at 0%: Rt very likely below 1) through a pale cream at even
   odds to gold and dark ochre above (100%); the legend bar marks 50% */
const RTP_STOPS = ['#08306b', '#2171b5', '#4f9fd8', '#9ccbee', '#fbf0c8', '#f6d77a', '#e0ac2b', '#b07d0c', '#6f4e00'];
const RTP_GRADIENT = `linear-gradient(90deg,transparent calc(50% - 1px),#1b2430 calc(50% - 1px) calc(50% + 1px),transparent calc(50% + 1px)),linear-gradient(90deg,${RTP_STOPS.join(',')})`;
function colorForRtP(p) { return ramp(RTP_STOPS, p); }
