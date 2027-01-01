import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync, readFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const fixture = new URL('test/fixtures/hybrid.mjs', root)
const story = JSON.parse(readFileSync(new URL('roadmap.json', root))).stories.find(t => t.id === 'TR-9')
const cases = { clean: 2, partition: 2, stale: 2, replay: 2, 'lost-ack': 2, corrupt: 1, refused: 1, self: 1 }
const arms = ['manual', 'hybrid']
const seeds = [17, 193, 2027]
const load = () => import(fixture.href)

test('TR-9 C3 keep the real trial gated even when the model passes', () => {
  const text = readFileSync(new URL('docs/specs/TR-9.md', root), 'utf8')
  for (const term of ['#192', '#208', '#209', '#210', '#211', 'independent review',
    'explicit owner permission', '25%', 'batched carry', 'separate story']) assert.ok(text.includes(term), term)
})

if (story.status === 'backlog' && !process.env.TR9_PROBE) {
  test('TR-9 C1 freeze the plan before measurement', () => assert.equal(existsSync(fixture), false))
} else {
  test('TR-9 C1 paired workloads, distinct seeds and honest units', async () => {
    const { trial, measure } = await load()
    for (const seed of seeds) for (const fault of Object.keys(cases)) {
      const [a, b] = arms.map(arm => trial(arm, seed, fault))
      assert.deepEqual(a.jobs, b.jobs)
      assert.equal(a.jobs.length, 2)
      assert.deepEqual(a, trial('manual', seed, fault))
      assert.deepEqual(b, trial('hybrid', seed, fault))
      assert.deepEqual([a.pairing, b.pairing], [0, 2])
      if (fault === 'clean') assert.deepEqual([a.steps, b.steps], [4, 2])
    }
    assert.notDeepEqual(trial('manual', 17, 'clean').jobs, trial('manual', 193, 'clean').jobs)
    const report = measure()
    for (const key of ['providerCost', 'humanTime', 'quota', 'independent']) assert.equal(report[key], null)
    assert.equal(report.liveAuthorized, false)
    for (const arm of arms) {
      const r = report[arm]
      assert.equal(r.samples, 720)
      assert.ok(r.p95Us >= r.medianUs && r.medianUs > 0 && r.cpuUs > 0)
      assert.equal(r.rows.length, 24)
      assert.equal(r.rows.reduce((n, row) => n + row.accepted, 0), 39)
    }
    assert.equal(report.advance, false)
  })

  test('TR-9 C2 fault oracle, custody and independent B', async () => {
    const { trial } = await load()
    for (const arm of arms) for (const seed of seeds) for (const [fault, expected] of Object.entries(cases)) {
      const r = trial(arm, seed, fault)
      assert.deepEqual([r.accepted, r.local, r.duplicates, r.lost], [expected, true, 0, 0])
      assert.equal(r.liveAuthorized, false)
      assert.equal(r.distinctReview, fault !== 'self')
      if (expected === 1) assert.equal(r.held, true)
      if (fault === 'partition') assert.ok(r.offlineRefused && r.bBeforeReconnect)
      if (fault === 'stale') assert.ok(r.staleRefused)
      if (fault === 'replay' || fault === 'lost-ack') assert.ok(r.sameReceipt)
      if (fault === 'corrupt') assert.equal(r.restored, false)
      if (fault === 'refused') assert.equal(r.submission, 'held')
    }
    assert.throws(() => trial('manual', 17, 'typo'))
    assert.throws(() => trial('provider', 17, 'clean'))
  })
}
