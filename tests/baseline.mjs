// node tests/baseline.mjs [timing.json] > results.json
// Independent strip-order DFS. No cached prefixes, DP, or solver geometry.
import { writeFileSync } from 'node:fs'
import { cpus, release } from 'node:os'
import { samples } from '../examples.mjs'
import { solve } from '../engine.mjs'

const seed = 0x57415645
let state = seed
function pick(n) {
  state ^= state << 13
  state ^= state >>> 17
  state ^= state << 5
  return Math.floor(((state >>> 0) * n) / 2 ** 32)
}

// Equal strata per n: free directions, mixed directions, and strips
// alternating long and short runs to admit many local placements.
function specimen(i) {
  const n = 5 + (i % 5)
  const group = Math.floor(i / 5) % 3
  return {
    lengths: Array.from({ length: n }, (_, k) =>
      group === 2 ? (k % 2 ? 1 : 4) + pick(2) : 1 + pick(5),
    ),
    folds: Array.from({ length: n - 1 }, () =>
      group === 0 ? '?' : (group === 1 ? 'MV?' : 'MV??')[pick(group + 2)],
    ).join(''),
    limit: 7 - pick([3, 5, 4][group]),
  }
}

function geometry({ lengths, folds }) {
  const x = [0]
  for (const [i, length] of lengths.entries()) x.push(x[i] + (i % 2 ? -length : length))
  const spans = lengths.map((_, i) => [Math.min(x[i], x[i + 1]), Math.max(x[i], x[i + 1])])
  const inside = (v, a, b) => (v - a) * (v - b) < 0

  // Turn k joins panels k-1 and k. Check each constraint when its
  // last participant is assigned, including crossings in both orders.
  const rules = spans.map(([a, b], k) => {
    const overlap = [],
      oldTurns = [],
      through = [],
      sameSide = []
    for (let j = 0; j < k; j++) {
      const [c, d] = spans[j]
      if (c < b && a < d) overlap.push(j)
      if (j && inside(x[j], a, b)) oldTurns.push(j)
      if (inside(x[k], c, d)) through.push(j)
      if (j && x[j] === x[k] && (j + k) % 2 === 0) sameSide.push(j)
    }
    const sign = folds[k - 1] === '?' ? 0 : (folds[k - 1] === 'V' ? 1 : -1) * (k % 2 ? 1 : -1)
    return { sign, overlap, oldTurns, through, sameSide }
  })
  return (y, k) => {
    if (!k) return true
    const p = y[k - 1],
      q = y[k]
    const { sign, overlap, oldTurns, through, sameSide } = rules[k]
    if (sign && sign * (q - p) <= 0) return false
    for (const j of overlap) if (q === y[j]) return false
    for (const j of oldTurns) if (inside(q, y[j - 1], y[j])) return false
    for (const j of through) if (inside(y[j], p, q)) return false
    for (const j of sameSide) if (inside(y[j - 1], p, q) !== inside(y[j], p, q)) return false
    return true
  }
}

function enumerate(input, checkTime) {
  const { lengths, limit } = input
  // Bounded benchmark only. Even the number of unpruned leaves fits exactly.
  if (!Number.isSafeInteger(limit ** lengths.length)) throw Error('unsafe count')
  const valid = geometry(input)
  const y = Array(lengths.length)
  // Avoid allocating strings at every leaf. One half-word each for
  // the mountain and valley indicators in the small reference suite.
  if (lengths.length > 16) throw Error('reference size')
  const decode = (bits) =>
    bits
      ? Array.from(input.folds, (_, i) => {
          const mountain = bits & (1 << i)
          const valley = bits & (1 << (16 + i))
          return mountain ? (valley ? '?' : 'M') : 'V'
        }).join('')
      : null
  const histogram = Array.from({ length: limit + 1 }, () => [])
  let prefixes = 0,
    leaves = 0
  function visit(k, height, width, total) {
    if ((++prefixes & 32767) === 0) checkTime()
    if (k === y.length) {
      leaves++
      const bin = (histogram[height][width] ??= {
        height,
        width,
        possible: 0,
        optimal: 0,
        ways: 0,
        total,
        count: 0,
        order: leaves,
        first: total,
        firstLevels: y.slice(),
      })
      let marks = 0
      for (let j = 1; j < k; j++)
        marks |= 1 << (j - 1 + ((y[j] - y[j - 1]) * (j % 2 ? 1 : -1) > 0 ? 16 : 0))
      bin.possible |= marks
      bin.ways++
      if (total < bin.total) {
        bin.total = total
        bin.count = 0
        bin.optimal = 0
      }
      if (total === bin.total) {
        bin.count++
        bin.optimal |= marks
      }
      return
    }
    for (let level = 1; level <= limit; level++) {
      y[k] = level
      if (!valid(y, k)) continue
      const gap = k ? Math.abs(level - y[k - 1]) - 1 : 0
      visit(k + 1, Math.max(height, level), Math.max(width, gap), total + gap)
    }
  }
  visit(0, 0, 0, 0)
  const bins = histogram.flat()
  const cells = []
  for (let h = 2; h <= limit; h++) {
    for (let b = 0; b <= h - 2; b++) {
      let possibleFolds = 0,
        optimalFolds = 0,
        earliest,
        total = null,
        ways = 0,
        count = 0
      for (const bin of bins) {
        if (bin.height > h || bin.width > b) continue
        if (!earliest || bin.order < earliest.order) earliest = bin
        ways += bin.ways
        possibleFolds |= bin.possible
        if (total === null || bin.total < total) {
          total = bin.total
          count = 0
          optimalFolds = 0
        }
        if (bin.total === total) {
          count += bin.count
          optimalFolds |= bin.optimal
        }
      }
      cells.push({
        h,
        b,
        total,
        possibleFolds: decode(possibleFolds),
        optimalFolds: decode(optimalFolds),
        count: String(count),
        ways: String(ways),
        first: earliest?.first ?? null,
        firstLevels: earliest?.firstLevels ?? null,
        regret: earliest ? earliest.first - total : null,
      })
    }
  }
  return { cells, prefixes }
}

function replay(valid, n, { h, b, total }, y) {
  if (total === null) return y === null
  if (!Array.isArray(y) || y.length !== n) return false
  let sum = 0
  for (let k = 0; k < n; k++) {
    if (!Number.isInteger(y[k]) || y[k] < 1 || y[k] > h || !valid(y, k)) return false
    const gap = k ? Math.abs(y[k] - y[k - 1]) - 1 : 0
    if (gap > b) return false
    sum += gap
  }
  return sum === total
}

const randomCases = 150
const inputs = [...Array.from({ length: randomCases }, (_, i) => specimen(i)), samples.study]
const budgetMs = 30000,
  warmups = 3,
  measured = process.argv[2] ? 9 : 1
const timing = {
  node: process.version,
  platform: process.platform,
  release: release(),
  arch: process.arch,
  cpu: cpus()[0]?.model,
  warmups,
  measured,
  budgetMs,
  batches: {},
  medians: {},
}
function batch(name, method) {
  const start = process.cpuUsage()
  function elapsed() {
    const { user, system } = process.cpuUsage(start)
    return (user + system) / 1000
  }
  function checkTime() {
    if (elapsed() > budgetMs) throw Error(name + ' exceeded CPU budget')
  }
  const runs = (timing.batches[name] = [])
  let results
  for (let run = 0; run < warmups + measured; run++) {
    const before = elapsed(),
      wall = performance.now()
    results = inputs.map((input) => {
      const result = method(input, checkTime)
      checkTime()
      return result
    })
    runs.push({ cpuMs: elapsed() - before, wallMs: performance.now() - wall })
  }
  const median = (key) =>
    runs
      .slice(warmups)
      .map((run) => run[key])
      .sort((a, b) => a - b)[Math.floor(measured / 2)]
  timing.medians[name] = { cpuMs: median('cpuMs'), wallMs: median('wallMs') }
  return results
}

const report = { seed, randomCases, failures: [], cases: [] }
try {
  const reference = batch('dfs', enumerate)
  const actual = batch('solve', (input) => solve(input))
  let compared = 0
  for (const [id, input] of inputs.entries()) {
    const { cells, prefixes } = reference[id]
    const got = actual[id]?.cells
    const valid = geometry(input)
    if (cells.length !== got?.length)
      report.failures.push({ id, expectedCells: cells.length, actualCells: got?.length ?? null })
    for (const [index, expected] of cells.entries()) {
      const cell = got?.[index]
      const matches = ['h', 'b', 'total', 'count', 'ways', 'possibleFolds', 'optimalFolds'].every(
        (key) => cell?.[key] === expected[key],
      )
      if (!matches || !replay(valid, input.lengths.length, expected, cell.levels))
        report.failures.push({ id, expected, actual: cell ?? null })
      compared++
    }
    report.cases.push({
      id,
      input,
      prefixes,
      checked: cells.length,
      unrestricted: cells.at(-1),
      ...(id === randomCases ? { studyCells: cells } : {}),
    })
  }
  const regrets = report.cases
    .slice(0, randomCases)
    .map((c) => c.unrestricted.regret)
    .filter((r) => r !== null)
  report.summary = {
    compared,
    randomFeasible: regrets.length,
    randomImpossible: randomCases - regrets.length,
    firstOptimal: regrets.filter((r) => r === 0).length,
    firstWorse: regrets.filter((r) => r > 0).length,
    maxRegret: Math.max(...regrets),
    sumRegret: regrets.reduce((a, b) => a + b, 0),
  }
} catch (error) {
  report.failures.push({ error: error.message })
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(timing, null, 2) + '\n')
console.log(JSON.stringify(report))
if (report.failures.length) process.exitCode = 1
