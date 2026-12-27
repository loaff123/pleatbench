import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { solve, inspect, geometry } from '../engine.mjs'
import { samples, studyLevels } from '../examples.mjs'
import { report, replay, select } from '../reports.mjs'

const observations = {}
function measure(name, input) {
  const start = performance.now()
  const r = solve(input)
  const ms = Number((performance.now() - start).toFixed(3))
  observations[name] = {
    ms,
    peakMiB: process.resourceUsage().maxRSS / 1024,
    ways: r.cells.at(-1).ways,
    ...r.stats,
  }
  assert(ms < 10000 && observations[name].peakMiB < 384)
  return r
}
const r = measure('study', samples.study)
assert.deepEqual(
  r.front.map((p) => [p.h, p.b, p.total]),
  [
    [8, 6, 12],
    [9, 6, 9],
    [11, 4, 7],
  ],
)
assert.equal(r.cells.at(-1).ways, '1865')
for (const [i, y] of studyLevels.entries()) {
  const m = inspect(samples.study, y)
  assert.deepEqual(
    [m.height, m.peak, m.total],
    [
      [9, 6, 9],
      [8, 6, 12],
      [11, 5, 11],
    ][i],
  )
  const s = select(r, m.height, m.peak, i)
  assert(replay(report(r, s)))
  assert(select(r, s.h, s.b).metrics.total <= s.metrics.total)
}
const long = measure('long', samples.long)
// For repeated lengths 3,1 each pair of successive turns forces the
// three neighbouring panels into strictly monotone order. At height H,
// from a to c there are |a-c|-1 intermediate choices if positive.
// The last short panel wraps no continuing panel, giving H-1 choices.
for (let h = 2; h <= 6; h++) {
  let tally = Array(h).fill(1n)
  for (let k = 0; k < 31; k++)
    tally = tally.map((_, c) =>
      tally.reduce((s, v, a) => s + v * BigInt(Math.max(0, Math.abs(c - a) - 1)), 0n),
    )
  const expected = tally.reduce((x, y) => x + y) * BigInt(h - 1)
  assert.equal(long.cells.find((p) => p.h === h && p.b === h - 2).ways, String(expected))
}
assert(BigInt(long.cells.at(-1).ways) > 2n ** 53n)
// Independently check labelled stamp totals against A000136.
const stamps = {}
for (let n = 2; n <= 11; n++) {
  const input = { lengths: Array(n).fill(1), folds: '?'.repeat(n - 1), limit: n }
  const last = measure('stamps' + n, input).cells.at(-1)
  stamps[n] = Number(last.ways)
  assert.equal(last.count, '2')
  assert.equal(last.total, 0)
}
assert.deepEqual(Object.values(stamps), [2, 6, 16, 50, 144, 462, 1392, 4536, 14060, 46310])
const test = { lengths: [2, 1, 2], folds: '??', limit: 3 }
const free = solve(test).cells.at(-1)
assert.equal(free.optimalFolds, '??')
assert.equal(free.ways, '2')
assert.equal(solve({ ...test, folds: 'VV' }).cells.at(-1).total, null)
assert.equal(solve({ ...test, folds: 'MM' }).cells.at(-1).total, null)
assert.equal(solve({ ...test, folds: 'MV' }).cells.at(-1).total, 0)
const choice = solve(samples.choice).cells.at(-1)
assert.deepEqual(
  [choice.total, choice.ways, choice.count, choice.possibleFolds, choice.optimalFolds],
  [4, '60', '3', 'V?VMVVM?MM', 'VMVMVVMVMM'],
)
assert.equal(
  Math.max(...solve({ lengths: [1, 1, 2, 1], folds: 'M?M', limit: 5 }).cells.at(-1).levels),
  4,
)
const malformed = [
  {},
  null,
  [],
  1,
  'a',
  { ...test, a: 1 },
  ...[null, [], [1], [1, 0], [1, 1.5], [2, -1], [10001, 2], ['1', 2], [1, null], Array(65).fill(1)].map(
    (lengths) => ({ ...test, lengths }),
  ),
  ...[0, 1, 4.5, 12, '5', null].map((limit) => ({ ...test, limit })),
  ...['', '?', '???', 'mV', 'VV\n', 'XX', 0, ['M', 'V']].map((folds) => ({ ...test, folds })),
]
for (const d of malformed) assert.throws(() => solve(d))
const jam = solve(samples.jam)
const j = report(jam, select(jam, 5, 3))
const overflow = JSON.parse(JSON.stringify(j).replace('"metrics":null', '"metrics":1e400'))
assert.throws(() => replay(overflow), /view/)
const bad = [
  (d) => (d.solution.input.lengths[0] = 999),
  (d) => d.solution.front.shift(),
  (d) => d.solution.cells.pop(),
  (d) => d.solution.depth--,
  (d) => d.solution.stats.merges++,
  (d) => d.solution.cells.at(-1).levels[0]++,
  (d) => d.solution.cells.at(-1).total--,
  (d) => (d.solution.cells.at(-1).possibleFolds = ''),
  (d) => (d.solution.cells.at(-1).optimalFolds = ''),
  (d) => (d.solution.cells.at(-1).ways = '0'),
  (d) => (d.solution.cells.at(-1).count = '2'),
  (d) => (d.view.h = 8),
  (d) => (d.view.figure = 1),
  (d) => d.view.metrics.widths[0]++,
  (d) => d.view.levels[0]++,
  (d) => (d.view.extra = null),
]
const doc = report(r, select(r, 11, 9))
for (const mutate of bad) {
  const d = JSON.parse(JSON.stringify(doc))
  mutate(d)
  assert.throws(() => replay(d))
}
const equal = { lengths: [1, 1, 1, 1], folds: '???', limit: 4 }
assert.throws(() => inspect(equal, [1, 3, 2, 4]), /crossing/)
assert.throws(() => inspect(equal, [1, 1, 3, 4]), /overlap/)
assert.throws(() => inspect(test, [1, 3, 2]), /crossing/)
assert.throws(() => inspect({ ...test, folds: 'MM' }, [1, 2, 3]), /direction/)
assert.throws(() => inspect(test, [1, 2, 4]), /levels/)
assert.throws(() => inspect(test, [1, 2]), /levels/)
assert.deepEqual(geometry({ ...test, lengths: [1, 10000, 2] }).x, [0, 1, -9999, -9997])
const seed = 409963
let state = seed
const draw = (n) => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) >>> 8) % n
const flip = (f) => f.replace(/[MV]/g, (v) => (v === 'M' ? 'V' : 'M'))
const rev = (v) => v.split('').reverse().join('')
const signature = (z) => z.cells.map((c) => [c.total, c.count, c.ways, c.optimalFolds, c.possibleFolds])
for (let i = 0; i < 200; i++) {
  const n = 2 + draw(8)
  const d = {
    lengths: Array.from({ length: n }, () => 1 + draw(5)),
    folds: Array.from({ length: n - 1 }, () => 'MV??'[draw(4)]).join(''),
    limit: 2 + draw(5),
  }
  const a = signature(solve(d))
  for (const [lengths, transform] of [
    [d.lengths, flip],
    [d.lengths.map((l) => l * 5), (v) => v],
    [d.lengths.slice().reverse(), rev],
  ]) {
    const expect = a.map(([t, c, w, o, p]) => [t, c, w, o && transform(o), p && transform(p)])
    assert.deepEqual(signature(solve({ ...d, lengths, folds: transform(d.folds) })), expect)
  }
}
const over = { lengths: [9, 7, 9, 7, 9, 7, 9, 7], folds: '???????', limit: 11 }
assert.throws(() => solve(over), /budget/)
const stats = {
  node: process.version,
  seed,
  symmetries: 600,
  malformed: malformed.length,
  corruptions: bad.length + 1,
  observations,
  budgetStop: over,
}
console.log(JSON.stringify(stats))
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(stats, null, 2) + '\n')
