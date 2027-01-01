import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const roadmap = () => JSON.parse(readFileSync(new URL('../roadmap.json', import.meta.url)))
const story = (d, n) => d.stories.find(s => s.id === 'TR-' + n)
const edges = d => d.stories.flatMap(s => s.externalPrerequisites ?? [])
const edge = (d, n, issue) => story(d, n).externalPrerequisites.find(e => e.issue === issue)
const checks = () => import('../tools/prerequisites.mjs')

test('C1 reviewed inventory, sources, stages and original dependencies', async () => {
  const { checkPrerequisites } = await checks()
  const doc = roadmap()
  assert.equal(edges(doc).length, 44)
  assert.equal(new Set(edges(doc).map(e => e.issue)).size, 17)
  for (const [role, count] of Object.entries({ design: 15, implementation: 20, live: 8, advisory: 1 }))
    assert.equal(edges(doc).filter(e => e.relationship === role).length, count)
  for (const mutate of [
    d => { d.coreReference.commit = d.coreObservation.commit },
    d => { story(d, 3).externalDep.statusUrl = 'https://github.com/crbazevedo/turnmesh/blob/' + d.coreReference.commit + '/roadmap.json' },
    d => { edge(d, 2, 185).repository += '-remote' },
    d => { edge(d, 5, 208).url = edge(d, 5, 207).url },
    d => { edge(d, 9, 193).relationship = 'advisory' },
    d => { story(d, 8).externalDep.stage = 'design' },
    d => { story(d, 6).dependsOn = [] },
    d => { story(d, 4).externalPrerequisites[0] = story(d, 4).externalPrerequisites[1] },
    d => { d.stories.push(structuredClone(story(d, 7))) },
    d => { d.stories = d.stories.filter(s => s.id !== 'TR-8') },
    d => { delete story(d, 8).externalPrerequisites }
  ]) {
    const bad = roadmap()
    mutate(bad)
    assert.throws(() => checkPrerequisites(bad))
  }
  for (const n of [2,3,4,5,6,7,8,9]) {
    for (const e of story(doc, n).externalPrerequisites) {
      const copy = roadmap()
      const row = story(copy, n)
      row.externalPrerequisites = row.externalPrerequisites.filter(x => x.issue !== e.issue)
      assert.throws(() => checkPrerequisites(copy), /inventory/)
    }
  }
})

test('C2 all deliveries require immutable issue-specific evidence, even in backlog', async () => {
  const { checkPrerequisites } = await checks()
  const doc = roadmap()
  const done = edges(doc).filter(e => e.status === 'delivered')
  assert.equal(done.length, 34)
  for (const e of done) {
    const original = e.evidence
    delete e.evidence
    assert.throws(() => checkPrerequisites(doc), /evidence/)
    e.evidence = original
  }
  for (const value of [done[0].url, done[1].evidence, 'https://github.com/crbazevedo/turnmesh/pull/194', 'PASS']) {
    const copy = roadmap()
    edge(copy, 2, 185).evidence = value
    assert.throws(() => checkPrerequisites(copy), /evidence/)
  }
  for (const mutate of [
    d => { d.coreObservation.commit = d.coreReference.commit },
    d => { edge(d, 6, 210).status = 'delivered' },
    d => { edge(d, 9, 211).evidence = done[0].evidence },
    d => { edge(d, 2, 206).status = 'requires_recheck' }
  ]) {
    const copy = roadmap()
    mutate(copy)
    assert.throws(() => checkPrerequisites(copy))
  }
})

test('C3 issue 13 regressions fail in the same check used on the real roadmap', async () => {
  const { checkPrerequisites } = await checks()
  for (const status of ['backlog', 'revisao', 'concluida']) {
    const first = roadmap(), s = story(first, 2)
    story(first, 8).status = status
    // Model only TR-2 in this pre-delivery fixture.
    story(first, 3).status = 'backlog'
    story(first, 7).status = 'backlog'
    delete story(first, 7).admission
    delete story(first, 7).execution
    story(first, 6).status = 'backlog'
    delete story(first, 6).admission
    delete story(first, 6).execution
    story(first, 5).status = 'backlog'
    delete story(first, 5).admission
    delete story(first, 5).execution
    story(first, 4).status = 'backlog'
    delete story(first, 4).admission
    delete story(first, 4).execution
    s.status = 'pronta'
    s.refinement.pending = false
    assert.throws(() => checkPrerequisites(first), /TR-2 missing admission/)
  }
  const second = roadmap()
  for (const e of story(second, 4).externalPrerequisites) {
    e.status = 'delivered'
    delete e.evidence
  }
  assert.throws(() => checkPrerequisites(second), /evidence/)
})

test('C3 cumulative stages preserve mock work, require the benchmark and never authorize live', async () => {
  const { assessStage } = await checks()
  const d = roadmap()
  const missing = (n, stage) => assessStage(story(d, n), stage).missing
  assert.deepEqual(missing(5, 'implementation'), [])
  assert.deepEqual(missing(5, 'live'), [208])
  assert.deepEqual(missing(8, 'implementation'), [])
  assert.deepEqual(missing(9, 'design'), [])
  assert.deepEqual(missing(9, 'implementation'), [193])
  assert.deepEqual(missing(9, 'live'), [192,193,208,209,210,211])
  edge(d, 4, 190).status = 'pending'
  assert.throws(() => missing(4, 'implementation'), /evidence/)
  delete edge(d, 4, 190).evidence
  assert.deepEqual(missing(4, 'implementation'), [190])
  assert.throws(() => missing(2, 'unknown'))
  assert.equal(assessStage(story(d, 2), 'live').liveAuthorized, false)
})

test('C3 trusted mock admission, refinement, dependencies and contract drift', async () => {
  const { checkPrerequisites, admissionKey } = await checks()
  const d = roadmap(), s = story(d, 2)
  const mobile = d.stories.find(x => x.id === 'TR-8')
  mobile.status = 'backlog'
  mobile.refinement.missing = ['Separate offline supervision admission and conflict check for TR-8. Earlier grants do not apply.']
  delete mobile.admission
  delete mobile.execution
  s.status = 'pronta'
  story(d, 3).status = 'backlog'
  story(d, 7).status = 'backlog'
  delete story(d, 7).admission
  delete story(d, 7).execution
  story(d, 6).status = 'backlog'
  delete story(d, 6).admission
  delete story(d, 6).execution
  story(d, 5).status = 'backlog'
  delete story(d, 5).admission
  delete story(d, 5).execution
  story(d, 4).status = 'backlog'
  delete story(d, 4).admission
  delete story(d, 4).execution
  delete story(d, 3).admission
  delete story(d, 3).execution
  Object.assign(s.refinement, { pending: false, missing: [], spec: s.refinement.plannedSpec, tests: s.refinement.plannedTests })
  const receipts = new Set([admissionKey(s, d.coreObservation.commit)])
  assert.doesNotThrow(() => checkPrerequisites(d, receipts))
  assert.throws(() => checkPrerequisites(d), /admission/)
  for (const mutate of [
    x => { story(x, 1).status = 'backlog' },
    x => { story(x, 2).refinement.pending = true },
    x => { story(x, 2).refinement.missing = ['test'] },
    x => { story(x, 2).refinement.tests = [] },
    x => { story(x, 2).contract.doneCriteria.pop() }
  ]) {
    const copy = structuredClone(d)
    mutate(copy)
    assert.throws(() => checkPrerequisites(copy, receipts))
  }
})

test('TR-50 C1 keep the actual dependency even when staging historical tests', async () => {
  const { checkPrerequisites } = await checks()
  for (const status of ['revisao', 'concluida']) {
    const d = roadmap()
    story(d, 8).status = status
    story(d, 5).status = 'revisao'
    assert.throws(() => checkPrerequisites(d), /TR-6 incomplete predecessor/)
    // Isolate the mobile edge while leaving TR-5 unfinished.
    for (const n of [6, 7, 9]) story(d, n).status = 'backlog'
    assert.throws(() => checkPrerequisites(d), /TR-8 incomplete predecessor/)
  }
})
