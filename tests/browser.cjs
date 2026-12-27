// node tests/browser.cjs [deployed URL]. Without a URL serve just the public files.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { readFile, mkdir } = require('node:fs/promises')
const { createServer } = require('node:http')
const { once } = require('node:events')
const path = require('node:path')
const { chromium } = require('playwright')

const project = path.resolve(__dirname, '..')
const root = path.resolve(process.env.STATIC_ROOT || project)
const capture = process.env.CAPTURE
const files = new Set([
  'index.html',
  'style.css',
  'app.mjs',
  'worker.mjs',
  'diagram.mjs',
  'engine.mjs',
  'examples.mjs',
  'reports.mjs',
  'LICENSE',
  '.nojekyll',
  'NOTICE.md',
])
const mime = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript' }

async function serve(req, res) {
  const prefix = '/pleatbench/'
  const { pathname } = new URL(req.url, 'http://localhost')
  const file = pathname.slice(prefix.length) || 'index.html'
  if (req.method === 'GET' && pathname.startsWith(prefix) && files.has(file)) {
    try {
      const content = await readFile(path.join(root, file))
      res.setHeader('Content-Type', (mime[path.extname(file)] || 'text/plain') + '; charset=utf-8')
      return res.end(content)
    } catch (e) {
      console.error(e.message)
    }
  }
  res.writeHead(404).end()
}

function cli(...args) {
  return execFileSync(process.execPath, [path.join(project, 'cli.mjs'), ...args], { encoding: 'utf8' })
}

async function run(browser, url, width) {
  const mobile = width < 768
  const page = await browser.newPage({
    viewport: { width, height: mobile ? 844 : 900 },
    isMobile: mobile,
    hasTouch: mobile,
    locale: 'en-AU',
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(12000)
  const issues = []
  const seen = new Set()
  page.context().on('request', (req) => {
    if (req.url().startsWith('blob:')) return
    const name = req.url().slice(url.length)
    if (!req.url().startsWith(url) || req.method() !== 'GET' || (name && !files.has(name)))
      issues.push('unexpected ' + req.url())
    seen.add(name)
  })
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) issues.push(m.text())
  })
  page.on('requestfailed', (r) => issues.push(r.url() + ' ' + r.failure().errorText))
  page.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.url() + ' ' + r.status())
  })

  const find = (selector) => page.locator(selector)
  const activate = (control) => (mobile ? control.tap() : control.press('Enter'))
  const visible = (selector) => find(selector).waitFor({ state: 'visible' })
  const hidden = (selector) => find(selector).waitFor({ state: 'hidden' })
  async function total(expected, height, peak) {
    await visible('#workspace')
    await visible('#diagram svg')
    assert.equal((await find('#total').innerText()).trim(), String(expected))
    if (height) {
      assert.equal(await find('#height').innerText(), String(height))
      assert.equal(await find('#peak').innerText(), String(peak))
    }
  }
  async function layout(name, audit = false) {
    const dimensions = await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])
    assert.deepEqual(dimensions, [width, width], name + ' viewport or overflow')
    if (capture)
      await page.screenshot({ path: path.join(capture, width + '-' + name + '.png'), fullPage: true })
    if (audit) {
      const problems = await page.evaluate(async () =>
        (await axe.run()).violations.map((v) => [
          v.id,
          v.nodes.map((n) => [n.target, n.failureSummary]),
        ]),
      )
      if (problems.length) issues.push({ name, problems })
    }
  }
  async function download(ext, name = 'demo') {
    const [file] = await Promise.all([page.waitForEvent('download'), activate(find('#' + ext))])
    assert.ok(file.suggestedFilename().endsWith('.' + ext))
    if (capture) await file.saveAs(path.join(capture, width + '-' + name + '.' + ext))
    const dest = await file.path()
    if (ext === 'json') assert.match(cli('--verify', dest), /Verified/)
    return readFile(dest, 'utf8')
  }

  try {
    assert.ok((await page.goto(url)).ok())
    await total(7, 11, 4)
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
    assert.equal(await find('html').getAttribute('lang'), 'en')
    await layout('demo', true)
    if (!mobile) {
      await find('#lang').focus()
      for (const id of ['sample', 'lengths', 'folds', 'limit', 'run', 'reset']) {
        await page.keyboard.press('Tab')
        assert.equal(await page.evaluate(() => document.activeElement.id), id)
      }
    }
    const doc = JSON.parse(await download('json'))
    assert.deepEqual(doc, JSON.parse(cli('--json', 'study')))
    assert.equal(await download('csv'), cli('--csv', 'study'))
    const svg = await download('svg')
    assert.ok(
      await page.evaluate((text) => {
        const xml = new DOMParser().parseFromString(text, 'image/svg+xml')
        const root = xml.documentElement
        return (
          !xml.querySelector('parsererror') &&
          root.localName === 'svg' &&
          root.namespaceURI === 'http://www.w3.org/2000/svg' &&
          root.querySelectorAll('path').length >= 11 &&
          root.getAttribute('aria-label') ===
            document.querySelector('#diagram svg').getAttribute('aria-label')
        )
      }, svg),
      'invalid or empty SVG export',
    )

    assert(svg.includes('Pleatbench') && svg.includes('Total 7'))
    await find('#diagram g[data-join="0"] text').click()
    assert.equal(await find('#crease').inputValue(), '1')
    await activate(find('#c2-0'))
    await visible('#empty')
    assert.equal(await find('#diagram svg').count(), 0)
    assert.ok(await find('#svg').isDisabled())
    await activate(find('#front button').first())
    await total(12, 8, 6)
    await activate(find('#figure button').nth(2))
    await total(11, 11, 5)
    const figure = JSON.parse(await download('json', 'right')).view
    assert.deepEqual([figure.figure, figure.metrics.total], [2, 11])
    await activate(find('#optimal'))
    await total(7, 11, 4)
    const best = JSON.parse(await download('json', 'optimal')).view
    assert.deepEqual([best.h, best.b, best.figure], [figure.h, figure.b, null])
    await find('#crease').press('Home')
    const first = await find('#diagram').innerHTML()
    await find('#crease').press('ArrowRight')
    assert.equal(await find('#crease').inputValue(), '2')
    assert.notEqual(await find('#diagram').innerHTML(), first)

    const english = await find('#run').innerText()
    await activate(find('#lang'))
    assert.equal(await find('html').getAttribute('lang'), 'zh-CN')
    assert.notEqual(await find('#run').innerText(), english)
    await total(7, 11, 4)
    await activate(find('#auditTitle'))
    await activate(find('#guideTitle'))
    await visible('#audit')
    await visible('#guide')
    await layout('zh', true)
    await activate(find('#auditTitle'))
    await activate(find('#guideTitle'))
    await activate(find('#lang'))
    assert.equal(await find('#run').innerText(), english)

    await find('#lengths').fill('1 0 bad')
    await hidden('#workspace')
    await activate(find('#run'))
    await visible('#error')
    await hidden('#workspace')
    await layout('invalid', true)
    await find('#lengths').fill('1 1')
    await find('#folds').fill('X')
    await activate(find('#run'))
    await visible('#error')
    await hidden('#workspace')
    await find('#folds').fill('M')
    await find('#limit').fill('12')
    await activate(find('#run'))
    await visible('#error')
    await hidden('#workspace')
    await find('#limit').fill('2')
    await activate(find('#run'))
    await total(0)
    await hidden('#error')
    assert.equal(await find('#sample').inputValue(), 'custom')

    await find('#lengths').fill('9 7 9 7 9 7 9 7')
    await find('#folds').fill('???????')
    await find('#limit').fill('11')
    await activate(find('#run'))
    await visible('#error')
    assert.match(await find('#error').innerText(), /work limit/)
    await hidden('#workspace')
    await find('#sample').selectOption('choice')
    await total(4, 9, 2)
    assert.equal(await find('#possibleMarks').innerText(), 'V?VMVVM?MM')
    assert.equal(await find('#bestMarks').innerText(), 'VMVMVVMVMM')
    await layout('choice')
    assert.deepEqual(JSON.parse(await download('json', 'choice')), JSON.parse(cli('--json', 'choice')))
    for (const sample of ['jam', 'stamps', 'long']) {
      await find('#sample').selectOption(sample)
      if (sample === 'jam') {
        await visible('#workspace')
        await visible('#empty')
        assert.equal(await find('#diagram svg').count(), 0)
        assert.ok(await find('#svg').isDisabled())
      } else {
        await total(0)
        await hidden('#empty')
      }
      await layout(sample, sample === 'jam')
      if (sample === 'long') {
        // A whole-page overflow check misses diagrams compressed to a few pixels high.
        const box = await find('#diagram svg').boundingBox()
        assert.ok(box.height >= 120, 'Long strip reduced to ' + box.height + 'px tall')
        await find('#crease').press('End')
        assert.equal(await find('#crease').inputValue(), '63')
        await page.waitForFunction(() => {
          const el = document.querySelector('#diagram')
          return el.scrollLeft > 0 && el.scrollLeft + el.clientWidth >= el.scrollWidth * 0.9
        })
        await layout('last')
        await activate(find('#fit'))
        await page.waitForFunction(() => {
          const el = document.querySelector('#diagram')
          return el.scrollWidth <= el.clientWidth + 1
        })
        await activate(find('#fit'))
        assert.ok(await find('#diagram').evaluate((el) => el.scrollWidth > el.clientWidth))
      }
      assert.deepEqual(JSON.parse(await download('json', sample)), JSON.parse(cli('--json', sample)))
    }
    await activate(find('#reset'))
    await total(7, 11, 4)
    await find('#lengths').fill('2 1')
    await hidden('#workspace')
    await page.reload()
    await total(7, 11, 4)
    assert.equal(await find('#sample').inputValue(), 'study')
    for (const asset of [
      '',
      'engine.mjs',
      'worker.mjs',
      'app.mjs',
      'diagram.mjs',
      'style.css',
      'examples.mjs',
      'reports.mjs',
    ])
      assert(seen.has(asset), 'missing ' + asset)
    assert.equal(issues.length, 0, 'Browser or accessibility problems')
    console.log(
      width +
        'px ' +
        (mobile ? 'touch' : 'keyboard') +
        ' passed, 4 axe scans, exports, edits, presets, reload',
    )
  } catch (e) {
    if (issues.length) console.error(JSON.stringify(issues))
    throw e
  } finally {
    await page.close()
  }
}

async function main() {
  const server = createServer(serve)
  let url = process.argv[2]
  if (capture) await mkdir(capture, { recursive: true })
  if (!url) {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    url = 'http://127.0.0.1:' + server.address().port + '/pleatbench/'
  }
  try {
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    })
    try {
      console.log('Chromium ' + browser.version())
      for (const width of [1280, 390, 320]) await run(browser, url, width)
    } finally {
      await browser.close()
    }
  } finally {
    if (server.listening) server.close()
  }
}

main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
