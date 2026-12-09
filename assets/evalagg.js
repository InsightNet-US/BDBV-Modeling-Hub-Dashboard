/* Aggregation of per-target forecast scores (data/eval/<endpoint>/<level>.json, format 2) for evaluation.html.
   Plain script: in the page it defines window.EvalAgg; in node (tests) it is module.exports.
   A file holds one geographic level, so nothing here ever pools levels. Rows are pooled over whatever rounds,
   horizons and locations the caller selects.

   File layout: { models, rounds, locations, weeks?, cols: { m, r, l, w?, h?, <score columns>, cov? } }
   with m / r / l / w 0-based indices into the lookup lists, h the horizon, scores null for NA, and `cov` (weekly
   incidence) a bitmask over meta.ranges: bit i set when the observation is inside the ranges[i]% interval. */
(function (root) {
  'use strict';

  /** row count of a file */
  const nRows = D => D.cols.m.length;

  /** identity of a target (the forecast unit without the model): round, location, week, horizon (each one
      present in the file). Numeric so it can key a Map quickly. */
  function targetKey(D) {
    const c = D.cols, nL = D.locations.length, nW = (D.weeks || []).length || 1;
    return i => ((c.r[i] * nL + c.l[i]) * nW + (c.w ? c.w[i] : 0)) * 128 + (c.h ? c.h[i] + 64 : 0);
  }

  /** a score of row i: a stored column, or interval_coverage_<range> read from the coverage bitmask */
  function getter(D, metric, ranges) {
    const c = D.cols;
    if (c[metric]) { const col = c[metric]; return i => col[i]; }
    const m = /^interval_coverage_(\d+)$/.exec(metric);
    if (m && c.cov && ranges) {
      const bit = ranges.indexOf(+m[1]);
      if (bit < 0) return () => null;
      const cov = c.cov;
      return i => (cov[i] == null ? null : ((cov[i] >> bit) & 1));
    }
    return () => null;
  }

  /** row indices kept by a selection; each of rounds / horizons / locations is a Set of round indices,
      horizons and location indices, or null for "all" */
  function select(D, sel) {
    const c = D.cols, out = [], n = nRows(D);
    const R = sel.rounds, H = c.h ? sel.horizons : null, L = sel.locations;
    for (let i = 0; i < n; i++) {
      if (R && !R.has(c.r[i])) continue;
      if (H && !H.has(c.h[i])) continue;
      if (L && !L.has(c.l[i])) continue;
      out.push(i);
    }
    return out;
  }

  /** mean of each metric per group (NA ignored; null when every value is NA); n = rows in the group */
  function means(D, rows, metrics, groupOf, ranges) {
    const gets = metrics.map(m => getter(D, m, ranges));
    const acc = new Map();
    for (const i of rows) {
      const g = groupOf(i);
      let a = acc.get(g);
      if (!a) { a = { n: 0, s: new Float64Array(metrics.length), k: new Uint32Array(metrics.length) }; acc.set(g, a); }
      a.n++;
      for (let j = 0; j < metrics.length; j++) {
        const v = gets[j](i);
        if (v != null && isFinite(v)) { a.s[j] += v; a.k[j]++; }
      }
    }
    const out = new Map();
    acc.forEach((a, g) => {
      const r = { n: a.n };
      metrics.forEach((m, j) => { r[m] = a.k[j] ? a.s[j] / a.k[j] : null; });
      out.set(g, r);
    });
    return out;
  }

  /** Summary per model over the selected rows:
      n (rows), the mean of each metric, share = n / targets any model forecast here,
      rel_<headline> = Σ model / Σ baseline over the targets where both have a value (scoringutils'
      get_pairwise_comparisons mean_scores_ratio against the baseline; 1 for the baseline itself; null with no
      shared target or a zero baseline sum), n_base = targets the model shares with the baseline. */
  function summary(D, rows, opt) {
    const c = D.cols, key = targetKey(D), base = D.models.indexOf(opt.baseline);
    const byModel = means(D, rows, opt.metrics, i => c.m[i], opt.ranges);
    const targets = new Set();
    for (const i of rows) targets.add(key(i));
    // baseline's rows by target
    const bRow = new Map();
    if (base >= 0) for (const i of rows) if (c.m[i] === base) bRow.set(key(i), i);
    const head = (opt.headline || []).map(m => ({ m, get: getter(D, m, opt.ranges) }));
    const rel = new Map();   // model -> {n_base, sums per headline}
    if (bRow.size) {
      for (const i of rows) {
        const j = bRow.get(key(i));
        if (j === undefined) continue;
        let r = rel.get(c.m[i]);
        if (!r) { r = { n: 0, num: head.map(() => 0), den: head.map(() => 0), k: head.map(() => 0) }; rel.set(c.m[i], r); }
        r.n++;
        head.forEach((h, q) => {
          const a = h.get(i), b = h.get(j);
          if (a == null || b == null || !isFinite(a) || !isFinite(b)) return;
          r.num[q] += a; r.den[q] += b; r.k[q]++;
        });
      }
    }
    const out = [];
    byModel.forEach((s, mi) => {
      const row = { model: D.models[mi], ...s, share: targets.size ? s.n / targets.size : null };
      const r = rel.get(mi);
      row.n_base = r ? r.n : null;
      head.forEach((h, q) => {
        let v = null;
        if (mi === base && r) v = 1;
        else if (r && r.k[q] && r.den[q] > 0) { v = r.num[q] / r.den[q]; if (!isFinite(v)) v = null; }
        row[`rel_${h.m}`] = v;
      });
      out.push(row);
    });
    return out;
  }

  /** mean per model and horizon (for the chart): [{model, horizon, n, <metrics>}] */
  function byHorizon(D, rows, metrics, ranges) {
    const c = D.cols;
    if (!c.h) return [];
    const res = means(D, rows, metrics, i => c.m[i] * 1000 + (c.h[i] + 500), ranges);
    return [...res].map(([g, s]) => ({ model: D.models[Math.floor(g / 1000)], horizon: (g % 1000) - 500, ...s }));
  }

  /** mean per model and location: [{model, location, n, <metrics>}] */
  function byLocation(D, rows, metrics, ranges) {
    const c = D.cols, nL = D.locations.length;
    const res = means(D, rows, metrics, i => c.m[i] * nL + c.l[i], ranges);
    return [...res].map(([g, s]) => ({ model: D.models[Math.floor(g / nL)], location: D.locations[g % nL], ...s }));
  }

  /** interval coverage per model: share of targets (with a coverage value) inside each central interval:
      [{model, interval_range, interval_coverage, n}] */
  function coverage(D, rows, ranges) {
    const c = D.cols;
    if (!c.cov || !ranges) return [];
    const acc = new Map();
    for (const i of rows) {
      const v = c.cov[i];
      if (v == null) continue;
      let a = acc.get(c.m[i]);
      if (!a) { a = { n: 0, k: new Uint32Array(ranges.length) }; acc.set(c.m[i], a); }
      a.n++;
      for (let b = 0; b < ranges.length; b++) if ((v >> b) & 1) a.k[b]++;
    }
    const out = [];
    acc.forEach((a, mi) => ranges.forEach((r, b) => out.push({ model: D.models[mi], interval_range: r, interval_coverage: a.k[b] / a.n, n: a.n })));
    return out;
  }

  const EvalAgg = { nRows, targetKey, getter, select, means, summary, byHorizon, byLocation, coverage };
  if (typeof module === 'object' && module.exports) module.exports = EvalAgg;
  else root.EvalAgg = EvalAgg;
})(typeof window !== 'undefined' ? window : this);
