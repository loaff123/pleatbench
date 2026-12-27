// Pleatbench. Levels increase upwards. Segment zero runs to the right.
const requireThat = (ok, key) => {
  if (!ok) throw Error(key)
}
const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi
export function geometry(input) {
  requireThat(
    input && typeof input === 'object' && Object.keys(input).sort().join() === 'folds,lengths,limit',
    'schema',
  )
  const { lengths, folds, limit } = input
  requireThat(
    Array.isArray(lengths) &&
      int(lengths.length, 2, 64) &&
      Array.from(lengths).every((x) => int(x, 1, 10000)),
    'lengths',
  )
  requireThat(
    typeof folds === 'string' && folds.length === lengths.length - 1 && !/[^MV?]/.test(folds),
    'folds',
  )
  requireThat(int(limit, 2, 11), 'limit')
  const x = [0]
  for (const [i, l] of lengths.entries()) x.push(x[i] + (i % 2 ? -l : l))
  const ends = [...new Set(x)].sort((a, b) => a - b)
  const panels = lengths.map((_, i) => ({
    i,
    lo: Math.min(x[i], x[i + 1]),
    hi: Math.max(x[i], x[i + 1]),
  }))
  const events = ends.map((at) => {
    const through = panels.filter((s) => s.lo < at && s.hi > at).map((s) => s.i)
    const open = [],
      close = [],
      single = []
    x.forEach((v, j) => {
      if (v !== at) return
      if (j === 0 || j === lengths.length) {
        const i = j === 0 ? 0 : j - 1
        if (panels[i].lo === at) single.push(i)
      } else (j % 2 ? close : open).push(j - 1)
    })
    return { at, through, open, close, single }
  })
  const depth = Math.max(...events.map((e) => e.through.length + e.open.length * 2 + e.single.length))
  return { x, events, panels, depth }
}
function fold(i, a, b) {
  return b > a === (i % 2 === 0) ? 'V' : 'M'
}
const between = (v, a, b) => (a < v && v < b) || (b < v && v < a)
function accepts(y, i, through, peers, k) {
  const a = y[i],
    b = y[i + 1]
  for (const j of through) if (between(y[j], a, b)) return false
  for (let m = 0; m < k; m++) {
    const j = peers[m]
    if (between(y[j], a, b) !== between(y[j + 1], a, b)) return false
  }
  return true
}
export function inspect(input, y) {
  const g = geometry(input)
  requireThat(
    Array.isArray(y) &&
      y.length === input.lengths.length &&
      Array.from(y).every((v) => int(v, 1, input.limit)),
    'levels',
  )
  for (const a of g.panels)
    for (const b of g.panels) {
      if (a.i < b.i && a.lo < b.hi && a.hi > b.lo) requireThat(y[a.i] !== y[b.i], 'overlap')
    }
  const widths = [],
    directions = []
  for (let i = 0; i < y.length - 1; i++) {
    directions.push(fold(i, y[i], y[i + 1]))
    requireThat(input.folds[i] === '?' || input.folds[i] === directions[i], 'direction')
    widths.push(Math.abs(y[i + 1] - y[i]) - 1)
  }
  for (const e of g.events)
    for (const side of [e.open, e.close])
      side.forEach((i, k) => requireThat(accepts(y, i, e.through, side, k), 'crossing'))
  return {
    height: Math.max(...y),
    peak: Math.max(...widths),
    total: widths.reduce((a, b) => a + b, 0),
    widths,
    folds: directions.join(''),
  }
}

// A prefix is distinguished by levels on through panels, highest occupied
// slot and largest width so far. For equal keys carry both total multiplicity
// and the minimum-cost subpopulation. Witnesses use four bits per panel.
function sweep(input, g) {
  const H = input.limit,
    N = input.lengths.length
  const stats = { branches: 0, merges: 0, peakLabels: 0 }
  const initial = { height: 0, peak: 0, total: 0, ways: 1n, count: 1n, code: 0n, any: 0n, best: 0n }
  let states = new Map([[0, new Map([[0, initial]])]])
  if (g.depth > H) return { labels: [], stats }
  const y = Array(N).fill(0)
  const shifts = y.map((_, i) => BigInt(4 * i))
  const flags = y.map((_, i) => Array.from({ length: H + 1 }, (_, v) => BigInt(v) << shifts[i]))
  for (let t = 0; t < g.events.length - 1; t++) {
    const e = g.events[t],
      next = g.events[t + 1]
    // As soon as two turns on the far side are complete we can reject
    // interleaving, before allocating remaining levels. Interior panels
    // may still be absent, so their checks stay in finish().
    const ready = new Map(e.through.map((i) => [i, -1]))
    e.open.forEach((i, k) => {
      ready.set(i, k)
      ready.set(i + 1, k)
    })
    e.single.forEach((i, k) => ready.set(i, e.open.length + k))
    const last = (i) => Math.max(ready.get(i), ready.get(i + 1))
    const checks = e.open.map((_, k) =>
      next.close
        .filter((i) => last(i) === k)
        .map((i) => ({
          i,
          prior: next.close.filter((j) => last(j) < k || (last(j) === k && j < i)),
        })),
    )
    const turns = [...e.open, ...next.close]
    let size = 0
    const out = new Map()
    for (const [key, labels] of states) {
      let used = 0,
        v = key
      for (const i of e.through) {
        y[i] = v % 16
        v = Math.floor(v / 16)
        used |= 1 << y[i]
      }
      function finish(top, high, total, code) {
        for (let k = 0; k < next.close.length; k++) {
          const i = next.close[k],
            a = y[i],
            b = y[i + 1]
          if (input.folds[i] !== '?' && input.folds[i] !== fold(i, a, b)) return
          if (!accepts(y, i, next.through, next.close, k)) return
          const w = Math.abs(a - b) - 1
          high = Math.max(high, w)
          total += w
        }
        // Two bits per crease. Union is marginal, not a Cartesian product.
        let local = 0n
        for (const i of turns) local |= (fold(i, y[i], y[i + 1]) === 'M' ? 1n : 2n) << BigInt(2 * i)
        let id = 0
        for (let k = next.through.length - 1; k >= 0; k--) id = id * 16 + y[next.through[k]]
        let group = out.get(id)
        if (!group) out.set(id, (group = new Map()))
        for (const p of labels.values()) {
          if (++stats.merges > 5000000) throw Error('budget')
          const height = Math.max(top, p.height),
            peak = Math.max(high, p.peak),
            j = height * 16 + peak
          const sum = p.total + total
          const old = group.get(j)
          if (!old) {
            if (++size > 120000) throw Error('budget')
            group.set(j, {
              height,
              peak,
              total: sum,
              ways: p.ways,
              count: p.count,
              code: p.code | code,
              any: p.any | local,
              best: p.best | local,
            })
          } else {
            old.ways += p.ways
            old.any |= p.any | local
            if (old.total > sum) {
              old.total = sum
              old.count = p.count
              old.code = p.code | code
              old.best = p.best | local
            } else if (old.total === sum) {
              old.count += p.count
              old.best |= p.best | local
            }
          }
        }
      }
      function visit(k, taken, top, high, total, code) {
        if (++stats.branches > 4000000) throw Error('budget')
        if (k < e.open.length) {
          const i = e.open[k]
          for (let a = 1; a <= H; a++) {
            if (taken & (1 << a)) continue
            y[i] = a
            for (let b = 1; b <= H; b++) {
              if (b === a || taken & (1 << b)) continue
              if (input.folds[i] !== '?' && input.folds[i] !== fold(i, a, b)) continue
              y[i + 1] = b
              if (!accepts(y, i, e.through, e.open, k)) continue
              let ok = true
              for (const { i: j, prior } of checks[k]) {
                if (
                  (input.folds[j] !== '?' && input.folds[j] !== fold(j, y[j], y[j + 1])) ||
                  !accepts(y, j, [], prior, prior.length)
                ) {
                  ok = false
                  break
                }
              }
              if (!ok) continue
              const w = Math.abs(a - b) - 1
              visit(
                k + 1,
                taken | (1 << a) | (1 << b),
                Math.max(top, a, b),
                Math.max(high, w),
                total + w,
                code | flags[i][a] | flags[i + 1][b],
              )
            }
          }
        } else if (k < e.open.length + e.single.length) {
          const i = e.single[k - e.open.length]
          for (let a = 1; a <= H; a++)
            if (!(taken & (1 << a))) {
              y[i] = a
              visit(k + 1, taken | (1 << a), Math.max(top, a), high, total, code | flags[i][a])
            }
        } else finish(top, high, total, code)
      }
      visit(0, used, 0, 0, 0, 0n)
    }
    stats.peakLabels = Math.max(stats.peakLabels, size)
    states = out
    if (!states.size) break
  }
  return { labels: Array.from(states.get(0)?.values() ?? []), stats }
}
export function solve(input) {
  const g = geometry(input)
  const { labels, stats } = sweep(input, g),
    cells = []
  // Tied solutions count separately. Display one using the lowest ceiling,
  // then the narrowest single turn.
  labels.sort((a, b) => a.height - b.height || a.peak - b.peak)
  for (let h = 2; h <= input.limit; h++)
    for (let b = 0; b <= h - 2; b++) {
      let any = 0n,
        best = 0n
      let ways = 0n,
        count = 0n,
        total = null,
        levels = null
      for (const p of labels) {
        if (p.height > h || p.peak > b) continue
        ways += p.ways
        any |= p.any
        if (total === null || p.total < total) {
          total = p.total
          count = p.count
          best = p.best
          levels = input.lengths.map((_, i) => Number((p.code >> BigInt(4 * i)) & 15n))
        } else if (p.total === total) {
          count += p.count
          best |= p.best
        }
      }
      if (levels) {
        const m = inspect(input, levels)
        requireThat(m.height <= h && m.peak <= b && m.total === total, 'trace')
      }
      const directions = (bits) =>
        levels
          ? Array.from(input.folds, (_, i) => '-MV?'[Number((bits >> BigInt(2 * i)) & 3n)]).join('')
          : null
      cells.push({
        h,
        b,
        total,
        possibleFolds: directions(any),
        optimalFolds: directions(best),
        count: String(count),
        ways: String(ways),
        levels,
      })
    }
  const front = cells.filter(
    (c) =>
      c.levels &&
      !cells.some((d) => d !== c && d.levels && d.h <= c.h && d.b <= c.b && d.total <= c.total),
  )
  return { format: 'pleatbench/1', input: structuredClone(input), depth: g.depth, stats, cells, front }
}
export const same = (a, b) =>
  a === b ||
  !!(
    a &&
    b &&
    typeof a === 'object' &&
    typeof b === 'object' &&
    Array.isArray(a) === Array.isArray(b) &&
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((k) => Object.hasOwn(b, k) && same(a[k], b[k]))
  )
export function verify(r) {
  requireThat(r?.format === 'pleatbench/1' && same(solve(r.input), r), 'report')
  return true
}
