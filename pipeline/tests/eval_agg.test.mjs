// Tests of assets/evalagg.js (the evaluation page's aggregation of per-target scores). Run: node --test
// pipeline/tests/eval_agg.test.mjs (pytest runs it through test_eval_agg_node in test_evaluate.py).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const A = createRequire(import.meta.url)('../../assets/evalagg.js');

// one level, two rounds, two locations, weeks by horizon; model 0 = A, 1 = base, 2 = B (B lacks location 1)
// rows: (m, r, l, w, h, wis, cov)
const rows = [
  [0, 0, 0, 0, -1, 2, 0b011], [0, 0, 0, 1, 0, 4, 0b001], [0, 0, 1, 0, -1, 6, 0b111], [0, 1, 0, 1, -1, 8, null],
  [1, 0, 0, 0, -1, 4, 0b111], [1, 0, 0, 1, 0, 4, 0b111], [1, 0, 1, 0, -1, 2, 0b000],
  [2, 0, 0, 0, -1, 1, 0b001], [2, 0, 0, 1, 0, null, 0b001],
];
const D = {
  models: ['A', 'base', 'B'], rounds: ['r1', 'r2'], locations: ['L0', 'L1'], weeks: ['w0', 'w1'],
  cols: Object.fromEntries(['m', 'r', 'l', 'w', 'h', 'wis', 'cov'].map((k, j) => [k, rows.map(x => x[j])])),
};
const ranges = [0, 50, 90];
const opt = { metrics: ['wis', 'interval_coverage_50'], headline: ['wis'], baseline: 'base', ranges };
const by = (s, m) => s.find(r => r.model === m);

test('horizons pooled when several are selected', () => {
  const s = A.summary(D, A.select(D, { rounds: null, horizons: new Set([-1, 0]), locations: null }), opt);
  assert.equal(by(s, 'A').n, 4);
  assert.equal(by(s, 'A').wis, 5);                       // (2+4+6+8)/4
  assert.equal(by(s, 'B').n, 2);
  assert.equal(by(s, 'B').wis, 1);                       // NA ignored in the mean, still counted in n
  assert.equal(by(s, 'A').share, 4 / 4);                 // 4 targets in all
  // vs baseline over shared targets: A's 3 targets with base -> (2+4+6)/(4+4+2)
  assert.equal(by(s, 'A').rel_wis, 12 / 10);
  assert.equal(by(s, 'A').n_base, 3);
  // B: shares 2 targets, but only one where both have a value -> 1/4
  assert.equal(by(s, 'B').rel_wis, 1 / 4);
  assert.equal(by(s, 'B').n_base, 2);
  assert.equal(by(s, 'base').rel_wis, 1);
});

test('a single horizon and a location subset', () => {
  const s = A.summary(D, A.select(D, { rounds: new Set([0]), horizons: new Set([-1]), locations: new Set([0]) }), opt);
  assert.deepEqual(s.map(r => r.model).sort(), ['A', 'B', 'base']);
  assert.equal(by(s, 'A').wis, 2);
  assert.equal(by(s, 'A').rel_wis, 0.5);
  assert.equal(by(s, 'A').interval_coverage_50, 1);      // bit 1 of 0b011
  assert.equal(by(s, 'B').interval_coverage_50, 0);
});

test('no shared target or zero baseline gives no ratio', () => {
  const s = A.summary(D, A.select(D, { rounds: new Set([1]), horizons: null, locations: null }), opt);
  assert.equal(by(s, 'A').rel_wis, null);
  assert.equal(by(s, 'A').n_base, null);
});

test('coverage skips targets without a value; by horizon and location', () => {
  const sel = A.select(D, { rounds: null, horizons: null, locations: null });
  const cv = A.coverage(D, sel, ranges).filter(r => r.model === 'A');
  assert.deepEqual(cv.map(r => r.interval_coverage), [1, 2 / 3, 1 / 3]);
  assert.equal(cv[0].n, 3);
  const bh = A.byHorizon(D, sel, ['wis']);
  assert.equal(bh.find(r => r.model === 'A' && r.horizon === -1).wis, (2 + 6 + 8) / 3);
  const bl = A.byLocation(D, sel, ['wis']);
  assert.equal(bl.find(r => r.model === 'A' && r.location === 'L1').wis, 6);
});

test('energy-like file without week or horizon columns', () => {
  const E = { models: ['A', 'base'], rounds: ['r1'], locations: ['L0', 'L1'],
              cols: { m: [0, 0, 1], r: [0, 0, 0], l: [0, 1, 0], energy_score: [3, 5, 6] } };
  const s = A.summary(E, A.select(E, { rounds: null, horizons: new Set([0]), locations: null }),
                      { metrics: ['energy_score'], headline: ['energy_score'], baseline: 'base' });
  assert.equal(by(s, 'A').n, 2);
  assert.equal(by(s, 'A').rel_wis, undefined);
  assert.equal(by(s, 'A').rel_energy_score, 0.5);
  assert.deepEqual(A.byHorizon(E, [0, 1, 2], ['energy_score']), []);
});
