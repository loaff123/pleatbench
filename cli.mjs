import { readFileSync, statSync } from 'node:fs'
import { solve, inspect } from './engine.mjs'
import { samples, studyLevels } from './examples.mjs'
import { select, report, replay, csv } from './reports.mjs'
function json(file) {
  const f = statSync(file)
  if (!f.isFile() || f.size > 250000) throw Error('file')
  return JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(readFileSync(file)))
}
const help =
  'node cli.mjs [--demo|--json|--csv] [study|jam|stamps|long|input.json] or node cli.mjs --verify report.json'
function main([mode = '--demo', key, ...extra]) {
  if (mode === '--help') return console.log(help)
  if (extra.length) throw Error(help)
  if (mode === '--verify' && key) {
    replay(json(key))
    return console.log('Verified by recomputation.')
  }
  if (!['--demo', '--json', '--csv'].includes(mode)) throw Error(help)
  key ??= 'study'
  const input = Object.hasOwn(samples, key) ? samples[key] : json(key)
  const r = solve(input),
    last = r.cells.at(-1)
  if (mode === '--json') return console.log(JSON.stringify(report(r, select(r, last.h, last.b))))
  if (mode === '--csv') return process.stdout.write(csv(r))
  console.log(
    'Overlap lower bound ' + r.depth + ' | Height cap ' + input.limit + ' | Assignments ' + last.ways,
  )
  if (!r.front.length) return console.log('No feasible layout within the cap.')
  console.log('Height / peak / total | optimal count | panel levels')
  for (const c of r.front)
    console.log([c.h, c.b, c.total].join(' / ') + ' | ' + c.count + ' | ' + c.levels.join(' '))
  if (input.folds.includes('?'))
    console.log('At full caps | possible ' + last.possibleFolds + ' | optimal ' + last.optimalFolds)
  if (key === 'study') {
    const m = inspect(input, studyLevels[2])
    const c = r.cells.find((c) => c.h === m.height && c.b === m.peak)
    console.log('Figure 2 right | total ' + m.total + ' | optimum at those caps ' + c.total)
  }
}
try {
  main(process.argv.slice(2))
} catch (e) {
  console.error(e instanceof SyntaxError ? 'Invalid JSON' : e.code || e.message)
  process.exitCode = e.message === 'budget' ? 2 : 1
}
