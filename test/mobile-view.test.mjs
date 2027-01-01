import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const root = new URL('../', import.meta.url)
const page = new URL('panel/index.html', root)
const read = path => readFileSync(new URL(path, root), 'utf8')
const receipt = JSON.parse(read('examples/turn-receipt.json'))
const story = JSON.parse(read('roadmap.json')).stories.find(s => s.id === 'TR-8')
const html = () => readFileSync(page, 'utf8')
const words = source => source.replace(/<style>[^]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
const contains = (text, terms) => { for (const term of terms) assert.ok(text.includes(term), term) }

test('C3 later approval stays with the gateway and owner', () => {
  contains(words(read('docs/specs/TR-8.md')), ['separate activation', 'authenticated owner',
    'explicit confirmation', 'revocation', 'candidate', 'attempt epoch', 'replayed', 'durable receipt'])
})

if (story.status === 'backlog' && !process.env.TR8_PROBE) {
  test('C2 no page before admission', () => assert.equal(existsSync(page), false))
} else {
  test('C1 receipt matches the synthetic turn and explains the hold', () => {
    const text = words(html()), p = receipt.proposal
    const [draft, review, ci] = receipt.evidence
    for (const e of receipt.evidence) assert.equal(e.candidate, receipt.candidate)
    assert.deepEqual([receipt.nextGate, receipt.landGate, receipt.reconciliation, receipt.mergeAuthorized,
      receipt.liveAuthorized, review.event, review.openFindings, ci.conclusion],
    ['record-outcome', 'missing-outcome', 'pending', false, false, 'COMMENTED', 0, 'success'])
    contains(text, [p.project, p.task, 'Attempt ' + p.attempt, 'Draft PR #' + draft.id, 'Review #' + review.id,
      'Comment', 'CI #' + ci.id, 'Passed', receipt.candidate, 'Ready', 'Pending', 'Approval blocked',
      'record the review outcome', 'project owner', 'Local reconciliation'])
  })

  test('C1 freshness distinguishes a stale snapshot from missing observations', () => {
    assert.equal(receipt.quota, null)
    contains(words(html()), ['Synthetic', 'Read only', '14 May 2026', '14:00 UTC', '14:20 UTC',
      'Stale', '20 min', '10 min', 'Local node', 'Connection unknown', 'Stop status unknown', 'Quota unknown'])
  })

  test('C2 semantics keep the receipt readable and expandable', () => {
    const source = html()
    contains(source, ['<html lang="en"', 'name="viewport" content="width=device-width, initial-scale=1"',
      '<title>', '<main', '<h1', '<h2', '<details', '<summary', ':focus-visible', 'overflow-wrap', '@media'])
    assert.equal(source.match(/<h1\b/g)?.length, 1)
    assert.doesNotMatch(source, /user-scalable|maximum-scale/i)
    for (const guide of ['README.md', 'docs/claims.md', 'docs/architecture.md'])
      assert.ok(read(guide).includes('panel/index.html'), guide)
  })

  function inert(source) {
    contains(source, ["default-src 'none'", "style-src 'unsafe-inline'", "form-action 'none'", "base-uri 'none'"])
    assert.doesNotMatch(source, /<(?:script|form|button|input|select|textarea|a|link|iframe|object|embed|svg|img|video|audio|base)\b/i)
    assert.doesNotMatch(source, /\s(?:on\w+|href|src|contenteditable)\s*=|@import|url\s*\(|refresh|role=["']button/i)
  }
  test('C3 read only even when disconnected', () => {
    inert(html())
    for (const extra of ['<button>Approve</button>', '<form>', '<script>', '<p onclick="submit()">', '<link>'])
      assert.throws(() => inert(html() + extra))
  })

  if (process.env.TR8_BROWSER) test('C2 browser reflow, focus, touch and offline evidence', async t => {
    const { chromium } = createRequire(import.meta.url)('playwright')
    const browser = await chromium.launch({ executablePath: process.env.TR8_BROWSER })
    t.after(() => browser.close())
    const requests = []
    for (const width of [320, 390, 768, 1280]) {
      const tab = await browser.newPage({ viewport: { width, height: 800 }, hasTouch: true, offline: true })
      tab.on('request', r => requests.push(r.url()))
      await tab.goto(page.href)
      const summary = tab.locator('summary').first()
      const details = tab.locator('details').first()
      const fits = async () => {
        assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
        assert.ok((await summary.boundingBox()).height >= 44)
      }
      await fits()
      await tab.keyboard.press('Tab')
      assert.ok(await summary.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'))
      await tab.keyboard.press('Enter')
      assert.equal(await details.evaluate(el => el.open), true)
      assert.ok((await tab.locator('body').innerText()).includes(receipt.candidate))
      await fits()
      await tab.evaluate(() => { document.documentElement.style.fontSize = '200%' })
      await fits()
      await summary.tap()
      assert.equal(await details.evaluate(el => el.open), false)
      await tab.close()
    }
    assert.deepEqual(requests, Array(4).fill(page.href))
  })
}
