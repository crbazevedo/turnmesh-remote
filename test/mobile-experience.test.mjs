import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const page = new URL('../panel/index.html', import.meta.url)
const html = readFileSync(page, 'utf8')
const receipt = JSON.parse(readFileSync(new URL('../examples/turn-receipt.json', import.meta.url)))
function first(text) {
  assert.ok(text.trim().split(/\s+/).length <= 36, 'owner view exceeds reading budget')
  for (const term of ['Synthetic', 'Read only', '20 min', 'Out of date', 'Approval is on hold',
    'Checks passed', 'coordinator', 'review', 'See what happened']) assert.ok(text.includes(term), term)
  assert.doesNotMatch(text, /TR-|#\d|commit|node|quota|gate|UTC|reconciliation|PR\b|CI\b/i)
}

test('C1 one decision before one closed disclosure, even without scripts', () => {
  assert.equal(html.match(/<details\b/g)?.length, 1)
  assert.match(html, /<details>/)
  const text = html.split('<body>')[1].replace(/<\/summary>[^]*?<\/details>/, '')
  first(text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '))
})
test('C2 decorative scene, no accent bars, respect display settings', () => {
  assert.match(html, /aria-hidden="true"/)
  assert.doesNotMatch(html, /border-(?:left|inline-start)\s*:/)
  assert.match(html, /prefers-reduced-motion:\s*no-preference/)
  assert.match(html, /forced-colors:\s*active/)
})

if (process.env.TR8_BROWSER) test('C3 offline touch, keyboard, reflow and evidence', async t => {
  const { chromium } = createRequire(import.meta.url)('playwright')
  const browser = await chromium.launch({ executablePath: process.env.TR8_BROWSER })
  t.after(() => browser.close())
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [768, 900], [1280, 800]]) {
    const p = await browser.newPage({ viewport: { width, height }, hasTouch: true, offline: true,
      reducedMotion: 'reduce', forcedColors: width === 768 ? 'active' : 'none' })
    const requests = []
    p.on('request', r => requests.push(r.url()))
    await p.goto(page.href)
    const body = p.locator('body'), toggle = p.locator('summary')
    first(await body.innerText())
    const box = await toggle.boundingBox()
    assert.ok(box.height >= 44 && box.width >= 44 && box.y + box.height <= height, String(width))
    assert.equal(await p.evaluate(() => document.getAnimations().length), 0)
    await p.keyboard.press('Tab')
    assert.ok(await toggle.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'))
    await p.keyboard.press('Space')
    const history = await body.innerText()
    for (const item of [receipt.candidate, receipt.proposal.base, 'Comment', 'Pending', 'Connection unknown',
      'Quota unknown', 'Stop status unknown', 'project owner', 'Stale']) assert.ok(history.includes(item), item)
    await p.evaluate(() => { document.documentElement.style.fontSize = '200%' })
    const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    assert.ok(await fits(), String(width))
    await toggle.tap()
    first(await body.innerText())
    assert.ok(await fits(), String(width))
    await toggle.tap()
    assert.ok((await body.innerText()).includes(receipt.candidate))
    await p.keyboard.press('Enter')
    first(await body.innerText())
    assert.deepEqual(requests, [page.href])
    await p.close()
  }
})
