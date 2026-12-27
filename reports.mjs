import { inspect, verify, same } from './engine.mjs'
import { samples, studyLevels } from './examples.mjs'
export function select(r, h, b, figure = null) {
  const cell = r.cells.find((c) => c.h === h && c.b === b)
  if (!cell) throw Error('caps')
  let levels = cell.levels
  if (figure !== null) {
    if (
      !Number.isInteger(figure) ||
      figure < 0 ||
      figure > 2 ||
      r.input.folds !== samples.study.folds ||
      r.input.lengths.join() !== samples.study.lengths.join()
    )
      throw Error('figure')
    levels = studyLevels[figure]
  }
  const metrics = levels ? inspect(r.input, levels) : null
  if (metrics && (metrics.height > h || metrics.peak > b)) throw Error('caps')
  return { h, b, figure, levels, metrics }
}
export function report(r, s) {
  return { solution: r, view: s }
}
export function replay(doc) {
  if (!doc || Object.keys(doc).sort().join() !== 'solution,view' || !doc.view) throw Error('file')
  const { solution: r, view: s } = doc
  verify(r)
  const expected = select(r, s.h, s.b, s.figure)
  if (!same(expected, s)) throw Error('view')
  return true
}
export function csv(r) {
  return (
    [
      'height_cap,width_cap,min_total,optimal_assignments,all_assignments,levels,possible_folds,optimal_folds',
      ...r.cells.map((c) =>
        [c.h, c.b, c.total, c.count, c.ways, c.levels?.join(' '), c.possibleFolds, c.optimalFolds].join(
          ',',
        ),
      ),
    ].join('\n') + '\n'
  )
}
