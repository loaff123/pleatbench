import { geometry } from './engine.mjs'
// Opposite-facing turns at one event get separate lanes. Outer nested turns
// extend farther than inner ones. Gaps on the x-axis are schematic.
export function draw(input, view, active, zh, exporting = false) {
  const { levels: y, metrics: m } = view
  const { events, x } = geometry(input)
  const pitch = Math.max(122, Math.floor(490 / (events.length - 1)))
  const W = pitch * (events.length - 1) + 98,
    H = Math.max(240, view.h * 30 + 52)
  const pos = (v) => 60 + events.findIndex((e) => e.at === v) * pitch
  const Y = (v) => H - 40 - ((v - 1) * (H - 65)) / (view.h - 1)
  const label = zh ? '折叠剖面，逐段层位' : 'Folded section, panel levels'
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    W +
    '" height="' +
    H +
    '" viewBox="0 0 ' +
    W +
    ' ' +
    H +
    '" role="img" aria-label="' +
    label +
    ' ' +
    y.join(' ') +
    '"><rect width="100%" height="100%" fill="#faf9f4"/>'
  const text = (x, y, s, color = '#4b5a61', sz = 13) =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" fill="' +
    color +
    '" font-family="monospace" font-size="' +
    sz +
    '" text-anchor="middle">' +
    s +
    '</text>'
  for (let i = 1; i <= view.h; i++) {
    const v = Y(i)
    svg +=
      '<path d="M37 ' +
      v +
      'H' +
      (W - 12) +
      '" stroke="#dadfd9" stroke-dasharray="3 4"/>' +
      text(19, v + 4, i)
  }
  svg += text(19, H - 10, 'x')
  for (const e of events) {
    const p = pos(e.at)
    svg += '<path d="M' + p + ' 10V' + (H - 22) + '" stroke="#e6e5dc"/>' + text(p, H - 8, e.at)
  }
  const ink = '#21484d',
    hot = '#b63e11',
    cool = '#147275'
  const points = []
  for (let i = 0; i < y.length; i++) {
    const dir = i % 2 ? -1 : 1,
      a = pos(x[i]) + dir * 40,
      b = pos(x[i + 1]) - dir * 40,
      v = Y(y[i])
    const colour = i === active || i === active + 1 ? hot : ink
    svg += '<g data-join="' + Math.min(i, y.length - 2) + '">'
    svg +=
      '<path stroke="' +
      colour +
      '" stroke-width="6" stroke-linecap="round" d="M' +
      a +
      ' ' +
      v +
      'H' +
      b +
      '"/>'
    svg +=
      '<circle cx="' +
      (a + b) / 2 +
      '" cy="' +
      v +
      '" r="11" fill="' +
      colour +
      '"/>' +
      text((a + b) / 2, v + 4, i + 1, 'white', 12) +
      '</g>'
    points.push({ a, b, v, dir })
  }
  for (let i = 0; i < y.length - 1; i++) {
    const { b, v, dir } = points[i],
      end = points[i + 1].v
    const lo = Math.min(y[i], y[i + 1]),
      hi = Math.max(y[i], y[i + 1])
    let inner = 0
    for (let j = i % 2; j < y.length - 1; j += 2)
      if (x[i + 1] === x[j + 1] && Math.min(y[j], y[j + 1]) > lo && Math.max(y[j], y[j + 1]) < hi)
        inner++
    const z = b + dir * (7 + inner * 7),
      s = Math.sign(end - v) * 5
    svg +=
      '<path data-join="' +
      i +
      '" ' +
      (i === active ? 'id="selected" ' : '') +
      'fill="none" stroke="' +
      (i === active ? hot : cool) +
      '" stroke-width="' +
      (i === active ? 5 : 3.5) +
      '" stroke-linecap="round" d="M' +
      b +
      ' ' +
      v +
      ' H' +
      (z - dir * 5) +
      ' Q' +
      z +
      ' ' +
      v +
      ' ' +
      z +
      ' ' +
      (v + s) +
      ' V' +
      (end - s) +
      ' Q' +
      z +
      ' ' +
      end +
      ' ' +
      (z - dir * 5) +
      ' ' +
      end +
      ' H' +
      b +
      '"/>'
  }
  for (const [p, c] of [
    [points[0].a, points[0].v],
    [points.at(-1).b, points.at(-1).v],
  ])
    svg +=
      '<circle cx="' + p + '" cy="' + c + '" r="5" fill="white" stroke="' + ink + '" stroke-width="3"/>'
  if (exporting) {
    const note = zh
      ? '最高层位 ' + m.height + '   最宽 ' + m.peak + '   总宽 ' + m.total + '   折痕 ' + (active + 1)
      : 'Highest slot ' +
        m.height +
        '   Peak ' +
        m.peak +
        '   Total ' +
        m.total +
        '   Crease ' +
        (active + 1)
    svg = svg
      .replace('height="' + H + '"', 'height="' + (H + 76) + '"')
      .replace('viewBox="0 0 ' + W + ' ' + H + '"', 'viewBox="0 0 ' + W + ' ' + (H + 76) + '"')
    svg +=
      text(W / 2, H + 29, 'Pleatbench   /   ' + note, '#21484d', 15) +
      text(W / 2, H + 53, zh ? '示意图，横轴为输入坐标' : 'Schematic section · x in input units')
  }
  return svg + '</svg>'
}
