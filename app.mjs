import { inspect, geometry } from './engine.mjs'
import { samples, studyLevels } from './examples.mjs'
import { select, report, csv } from './reports.mjs'
import { draw } from './diagram.mjs'
const $ = (id) => document.getElementById(id),
  put = (id, v) => ($(id).textContent = v)
let fit = false,
  zh = false,
  r = null,
  s,
  active = 0,
  worker = null,
  problem = ''
const L = (en, cn) => (zh ? cn : en)
const words = {
  title: ['How tightly can this strip fold?', '这条纸带能折得多紧？'],
  intro: [
    'Compare the stack height and the paper wrapped around each turn.',
    '比较叠层高度与每处折痕需要跨过的层数。',
  ],
  case: ['Example', '示例'],
  lengthLabel: ['Panel lengths', '各段长度'],
  patternLabel: ['Creases', '折痕序列'],
  limitLabel: ['Level limit', '层数上限'],
  run: ['Solve', '求解'],
  reset: ['Reset', '重置'],
  hint: [
    'Enter 2–64 whole lengths, then one mark per join. M mountain · V valley · ? either. Up to 11 levels.',
    '输入 2–64 个正整数长度，每处连接填写一个符号。M 山折 · V 谷折 · ? 任意。最多 11 层。',
  ],
  heading: ['Folded section', '折叠剖面'],
  hTitle: ['Highest slot', '最高层位'],
  bTitle: ['Widest turn', '最宽折痕'],
  tTitle: ['Total width', '总宽度'],
  legend: ['Select a panel to trace its crease in orange', '点选纸段，橙色显示关联折痕'],
  scale: [
    'Schematic · x in input units. Scroll sideways for detail.',
    '示意图 · x 为输入单位。横向滑动查看细节。',
  ],
  choiceTitle: ['Which folds are forced?', '哪些折痕方向已确定？'],
  possible: ['All feasible assignments', '所有可行解'],
  best: ['Minimum-total assignments', '总宽度最小的解'],
  pairHint: [
    'A letter is forced. Each ? admits both directions on its own. Joint choices can still conflict. Change a ? in Creases and solve again to test it.',
    '字母表示必须采用的方向。每个 ? 单独看有两种可能，但组合起来可能冲突。修改上方折痕序列中的 ? 后重新求解即可验证。',
  ],
  frontTitle: ['Best trade-offs', '最优取舍'],
  frontHint: [
    'Each row improves at least one measure. Select a row to trace it.',
    '每行至少有一项指标更优。选择一行查看剖面。',
  ],
  sourceTitle: ['Compare with Figure 2', '对比论文图 2'],
  optimal: ['Optimise at these limits', '按当前限制优化'],
  capsTitle: ['Constraint map', '约束图'],
  capsInfo: [
    'Rows set the height limit. Columns cap the widest turn. Select a cell to see the smallest total width. A dash means no solution at these limits. Scroll sideways for more columns.',
    '行表示高度上限，列表示单处折痕宽度上限。选择单元格查看总宽度最小的布局。短横线代表当前限制下无解。可横向滑动查看更多列。',
  ],
  auditTitle: ['Panel levels and crease widths', '逐段层位与折痕宽度'],
  save: ['Section · replay report · all limits', '剖面图 · 可复核报告 · 全部限制组合'],
  guideTitle: ['Model, limits and sources', '模型、限制与来源'],
  credit: ['Pleatbench · Computed on this device', 'Pleatbench · 在本设备计算'],
  notice: ['Sources & licences', '来源和许可'],
}
const errors = {
  lengths: [
    'Use 2–64 integers from 1 to 10000, separated by spaces.',
    '用空格分隔 2–64 个整数，每个在 1 到 10000 之间。',
  ],
  folds: ['Use one M, V or ? between each pair of panels.', '每两段之间填写一个 M、V 或 ?。'],
  limit: ['Choose a whole level limit from 2 to 11.', '层数上限须为 2 至 11 的整数。'],
  budget: [
    'Search stopped at the work limit. Feasibility is unknown. Lower the limit or fix more creases.',
    '搜索达到计算预算，可行性未知。请降低层数或指定更多折痕方向。',
  ],
  other: ['Calculation interrupted. Reload or run again.', '计算中断。请刷新或重试。'],
}
function translate() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en'
  for (const [k, a] of Object.entries(words)) put(k, L(...a))
  put('lang', L('简体中文', 'English'))
  const sample = $('sample'),
    old = sample.value || 'study'
  sample.replaceChildren()
  for (const [i, k] of ['study', 'choice', 'stamps', 'jam', 'long', 'custom'].entries())
    sample.add(
      new Option(
        L(
          [
            '11 panels · Published example',
            'Four undecided creases',
            'Eight equal stamps',
            'Blocked double valley',
            '64 panels · Long strip',
            'Custom strip',
          ][i],
          [
            '11 段 · 论文示例',
            '四处待定折痕',
            '8 枚等长邮票',
            '冲突的双谷折',
            '64 段 · 长纸带',
            '自定义纸带',
          ][i],
        ),
        k,
      ),
    )
  sample.value = old
  $('diagram').ariaLabel = L('Section diagram', '剖面示意图')
  $('grid').ariaLabel = words.capsTitle[+zh]
  $('guide').innerHTML = L(
    '<p>Start at x = 0 and move right, then reverse at every crease. Levels count upwards from 1. At the first fold, V sends the next panel up and M sends it down. The convention swaps at each step. Intersecting interiors need distinct levels. A turn may wrap other turns on the same side but cannot interleave with them or pass through a continuing panel.</p><p>Width counts the level slots strictly between the two joined panels, including unused slots. Slots are numbered from the bottom. Among designs tying for least total width, the display favours the smallest height cap, then the narrowest peak. The search counts every level vector within the limits, including translations. Opposing turns at the same coordinate have separate schematic lanes. This model does not specify a folding sequence, bend radius or required paper length.</p><p>Based on Demaine et al., Folding a Paper Strip to Minimize Thickness. The example uses grid lengths read from Figure 2. The three drawings illustrate alternatives. Compare the right example with its optimum. SVG saves this section, JSON stores inputs and results, and CSV lists the caps. Refresh resets the page.</p>',
    '<p>从 x = 0 向右出发，在每处折痕反向。层位从 1 向上编号。第一处谷折向上，山折向下，此后规则逐次交替。内部重叠的段必须分层。同侧折痕允许嵌套，不能交错或穿过连续纸段。</p><p>宽度为相连两段之间的层位数，包含空位。总宽度相同时，优先展示最高层位更低的布局，再优先展示最宽折痕更窄的布局。不同层位向量分别计数，包括整体平移。同坐标的反向折痕分开绘制。本模型无法确定折叠步骤、弯折半径或实际耗纸长度。</p><p>模型来自 Demaine 等人的纸带厚度研究，示例尺寸由论文图 2 按网格读出。原图展示三种取舍，可将右图与相同限制下的最优解比较。SVG 保存剖面，JSON 含输入和结果，CSV 列出全部限制组合。刷新后重置。</p>',
  )
  message()
}
function message() {
  $('error').hidden = !problem
  put('error', problem ? L(...(errors[problem] || errors.other)) : '')
  put('busy', worker ? L('Solving…', '求解中…') : '')
}
function clear() {
  fit = false
  worker?.terminate()
  worker = null
  r = null
  problem = ''
  $('workspace').hidden = true
  message()
}
function run() {
  clear()
  if ($('lengths').value.length > 4096) {
    problem = 'lengths'
    message()
    return
  }
  const parts = $('lengths').value.trim().split(/\s+/)
  const input = { lengths: parts.map(Number), folds: $('folds').value, limit: Number($('limit').value) }
  try {
    if (!parts.every((p) => /^\d+$/.test(p))) throw Error('lengths')
    geometry(input)
    worker = new Worker('./worker.mjs', { type: 'module' })
    const w = worker
    function done(data) {
      if (w !== worker) return
      clear()
      if (data.error) {
        problem = data.error
        message()
        return
      }
      r = data.result
      const c = r.cells.at(-1)
      $('workspace').hidden = false
      choose(c.h, c.b)
    }
    worker.onmessage = (e) => done(e.data)
    worker.onerror = () => done({ error: 'other' })
    worker.postMessage(input)
  } catch (err) {
    problem = err.message
  }
  message()
}
function preset(name) {
  clear()
  $('sample').value = name
  if (name === 'custom') return
  const v = samples[name]
  $('lengths').value = v.lengths.join(' ')
  $('folds').value = v.folds
  $('limit').value = v.limit
  run()
}
function choose(h, b, figure = null) {
  s = select(r, h, b, figure)
  if (s.metrics) active = s.metrics.widths.indexOf(s.metrics.peak)
  render()
}
function crease() {
  const m = s.metrics
  $('crease').max = m.widths.length
  $('crease').value = active + 1
  put('creaseLabel', L('Crease ', '折痕 ') + (active + 1) + ' · ' + m.folds[active])
  put(
    'detail',
    s.levels[active] + ' → ' + s.levels[active + 1] + L('   Width ', '   宽度 ') + m.widths[active],
  )
  const d = $('diagram')
  d.innerHTML = draw(r.input, s, active, zh)
  const svg = d.querySelector('svg')
  const w = Number(svg.getAttribute('width'))
  svg.style.minWidth = (w > 1000 ? w : Math.ceil(w * 0.76)) + 'px'
  d.classList.toggle('overview', fit)
  put('fit', fit ? L('Show detail', '查看细节') : L('Fit strip', '查看全图'))
  $('fit').setAttribute('aria-pressed', String(fit))
  const mini = svg.cloneNode(true)
  mini.removeAttribute('style')
  mini.setAttribute('preserveAspectRatio', 'none')
  mini.removeAttribute('aria-label')
  mini.querySelectorAll('text,circle').forEach((el) => el.remove())
  mini.querySelector('#selected').removeAttribute('id')
  mini.querySelectorAll('path:not([stroke-dasharray])').forEach((el) => {
    if (el.getAttribute('stroke-width')) el.setAttribute('stroke-width', 8)
  })
  const lens = document.createElement('span')
  $('locator').replaceChildren(mini, lens)
  const box = d.querySelector('#selected').getBoundingClientRect()
  d.scrollLeft += box.left + box.width / 2 - d.getBoundingClientRect().left - d.clientWidth / 2
  updateLocator()
}
function updateLocator() {
  const d = $('diagram'),
    mini = $('locator')
  mini.hidden = !r || !s.metrics || fit || d.scrollWidth <= d.clientWidth + 1
  if (!mini.hidden) {
    const lens = mini.lastChild
    lens.style.width = (100 * d.clientWidth) / d.scrollWidth + '%'
    lens.style.left = (100 * d.scrollLeft) / d.scrollWidth + '%'
  }
}
$('diagram').onscroll = updateLocator
window.addEventListener('resize', updateLocator)
$('diagram').onclick = (event) => {
  const target = event.target.closest('[data-join]')
  if (!target) return
  active = Number(target.dataset.join)
  crease()
}
function scrollToCell(grid, button) {
  if (!button) return
  grid.scrollLeft +=
    button.getBoundingClientRect().left -
    grid.getBoundingClientRect().left -
    grid.clientWidth / 2 +
    button.clientWidth / 2
}
function action(parent, key, label, fn, selected, desc) {
  const el = document.createElement('button')
  el.id = key
  el.textContent = label
  el.onclick = fn
  el.setAttribute('aria-pressed', String(selected))
  if (desc) el.setAttribute('aria-label', desc)
  parent.append(el)
}
function render() {
  const focus = document.activeElement.id
  const c = r.cells.find((q) => q.h === s.h && q.b === s.b)
  const m = s.metrics,
    ref = s.figure !== null
  $('scene').hidden = !m
  $('empty').hidden = !!m
  $('svg').disabled = !m
  put(
    'empty',
    L(
      'No layout at these limits. At least ' +
        r.depth +
        ' levels are needed just for overlaps. Try a higher limit or replace a crease with ?.',
      '当前限制下无解。仅重叠就至少需要 ' + r.depth + ' 层。可提高上限或将某个折痕改为 ?。',
    ),
  )
  put('tag', ref ? L('Fig. 2', '图 2') : m ? L('Minimum total', '最小总宽度') : L('Infeasible', '无解'))
  $('diagram').replaceChildren()
  $('audit').replaceChildren()
  if (m) {
    put('height', m.height)
    put('peak', m.peak)
    put('total', m.total)
    crease()
    $('audit').innerHTML =
      '<p>' +
      L('Panel levels', '各段层位') +
      ' · ' +
      s.levels.join(' → ') +
      '</p><p>' +
      L('Crease widths', '折痕宽度') +
      ' · ' +
      m.widths.map((w, i) => m.folds[i] + ' ' + w).join(' / ') +
      '</p>'
  } else for (const id of ['height', 'peak', 'total']) put(id, '')
  $('auditTitle').parentElement.hidden = !m
  $('front').replaceChildren()
  for (const p of r.front)
    action(
      $('front'),
      'f' + p.h + '-' + p.b,
      L(
        p.h + ' levels   ·   peak ' + p.b + '   ·   total ' + p.total,
        p.h + ' 层   ·   最宽 ' + p.b + '   ·   总宽 ' + p.total,
      ),
      () => choose(p.h, p.b),
      !!m && !ref && m.height === p.h && m.peak === p.b && m.total === p.total,
    )
  if (!r.front.length) put('frontHint', L('No solution within the height limit.', '高度限制下无解。'))
  else put('frontHint', L(...words.frontHint))
  put(
    'counts',
    L(
      c.count + ' optimal out of ' + c.ways + ' assignments at the selected limits.',
      '当前限制下共 ' + c.ways + ' 种层位分配，其中 ' + c.count + ' 种最优。',
    ),
  )
  $('choices').hidden = !m || !r.input.folds.includes('?')
  put('possibleMarks', c.possibleFolds || '')
  put('bestMarks', c.optimalFolds || '')
  $('source').hidden = $('sample').value !== 'study'
  $('figure').replaceChildren()
  if (!$('source').hidden) {
    studyLevels.forEach((y, i) => {
      const v = inspect(r.input, y)
      action(
        $('figure'),
        'fig' + i,
        L(['Left', 'Middle', 'Right'][i], ['左图', '中图', '右图'][i]),
        () => choose(v.height, v.peak, i),
        s.figure === i,
      )
    })
    put(
      'compare',
      ref
        ? L(
            'Illustrated total ' + m.total + '. The minimum at these limits is ' + c.total + '.',
            '原图总宽度为 ' + m.total + '，相同限制下最小为 ' + c.total + '。',
          )
        : L(
            'Select Right to inspect the published layout, then optimise with the same limits.',
            '选择右图查看论文中的布局，再按同一限制优化。',
          ),
    )
    $('optimal').disabled = !ref
  }
  put(
    'capsNow',
    L(
      'Height ≤ ' + s.h + ' · width ≤ ' + s.b + ' · best total ' + (c.total ?? '—'),
      '高度 ≤ ' + s.h + ' · 宽度 ≤ ' + s.b + ' · 最小总宽度 ' + (c.total ?? '—'),
    ),
  )
  const grid = $('grid')
  grid.replaceChildren()
  const table = document.createElement('table')
  grid.append(table)
  const row = table.insertRow()
  for (let i = -1; i < r.input.limit - 1; i++) row.insertCell().textContent = i < 0 ? '↓ / →' : i
  let line
  for (const p of r.cells) {
    if (!p.b) {
      line = table.insertRow()
      line.insertCell().textContent = p.h
    }
    action(
      line.insertCell(),
      'c' + p.h + '-' + p.b,
      p.total ?? '–',
      () => choose(p.h, p.b),
      p === c && !ref,
      L(
        'Height ' + p.h + ', width ' + p.b + ', minimum ' + (p.total ?? 'infeasible'),
        '高度 ' + p.h + '，宽度 ' + p.b + '，最小值 ' + (p.total ?? '无解'),
      ),
    )
    line.lastChild.firstChild.dataset.feasible = p.levels ? 'yes' : 'no'
  }
  scrollToCell(grid, $('c' + s.h + '-' + s.b))
  if (focus) $(focus)?.focus({ preventScroll: true })
}
$('editor').onsubmit = (e) => {
  e.preventDefault()
  run()
}
for (const id of ['lengths', 'limit', 'folds'])
  $(id).oninput = () => {
    clear()
    $('sample').value = 'custom'
  }
$('sample').onchange = () => preset($('sample').value)
$('reset').onclick = () => preset('study')
$('lang').onclick = () => {
  zh = !zh
  translate()
  if (r) render()
}
$('optimal').onclick = () => choose(s.h, s.b)
$('fit').onclick = () => {
  fit = !fit
  crease()
}
$('crease').oninput = () => {
  active = Number($('crease').value) - 1
  crease()
}
for (const ext of ['json', 'csv', 'svg'])
  $(ext).onclick = () => {
    if (!r) return
    const a = document.createElement('a'),
      url = URL.createObjectURL(
        new Blob(
          [
            ext === 'json'
              ? JSON.stringify(report(r, s))
              : ext === 'csv'
                ? csv(r)
                : draw(r.input, s, active, zh, true),
          ],
          { type: { json: 'application/json', csv: 'text/csv', svg: 'image/svg+xml' }[ext] },
        ),
      )
    a.href = url
    a.download = 'pleatbench.' + ext
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
translate()
preset('study')
