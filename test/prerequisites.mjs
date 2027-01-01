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
  assert.equal(done.length, 35)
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

// These two experiments predate every delivery after TR-2.
function boundaryOnly(doc) {
  for (const n of [3, 4, 5, 6, 7, 8, 9]) {
    const item = story(doc, n)
    item.status = 'backlog'
    delete item.admission
    delete item.execution
  }
}

test('C3 issue 13 regressions fail in the same check used on the real roadmap', async () => {
  const { checkPrerequisites } = await checks()
  for (const status of ['backlog', 'revisao', 'concluida']) {
    const first = roadmap(), s = story(first, 2)
    story(first, 8).status = status
    boundaryOnly(first)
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
  assert.deepEqual(missing(9, 'implementation'), [])
  assert.deepEqual(missing(9, 'live'), [192,208,209,210,211])
  edge(d, 9, 193).status = 'pending'
  delete edge(d, 9, 193).evidence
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
  for (const status of ['backlog', 'revisao', 'concluida']) {
    const d = roadmap(), s = story(d, 2)
    story(d, 8).status = status
    boundaryOnly(d)
    s.status = 'pronta'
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

// Historical fixtures must rewind the dependent story with its predecessors.
export function beforeJourney(d) {
  const s = story(d, 9)
  s.status = 'backlog'
  s.refinement.missing = ['Separate delivery-only Core #193 observation and isolated hybrid admission for TR-9.']
  delete s.execution
  delete s.admission
}

const read = p => readFileSync(new URL('../' + p, import.meta.url))
const hybrid = 'test/fixtures/hybrid.mjs'
const report = 'docs/research/hybrid-validation.md'
const stub = p => [hybrid, report].includes(p) ? Buffer.from('fixture') : read(p)
function reviewing() {
  const d = roadmap(), s = story(d, 9)
  beforeJourney(d)
  story(d, 54).status = 'concluida'
  s.status = 'revisao'
  s.admission = 'TR-54.TR-9.offline.1'
  s.refinement.missing = []
  return d
}

test('TR-54 C1 additive observation only for the experiment', async () => {
  const { checkOffline } = await import('../tools/admission.mjs')
  const d = reviewing()
  assert.equal(story(d, 9).benchmarkObservation.commit, '2b513bd970ea239a20a8ee632b783f6bd56f5918')
  assert.equal(edge(d, 8, 193).status, 'pending')
  for (const change of [
    x => x.benchmarkObservation.commit = d.coreReference.commit,
    x => x.benchmarkObservation.roadmapBlob = d.coreObservation.roadmapBlob,
    x => x.externalPrerequisites.find(e => e.issue === 193).evidence = edge(d, 3, 185).evidence
  ]) {
    const copy = structuredClone(d)
    change(story(copy, 9))
    assert.throws(() => checkOffline(copy, stub))
  }
})

test('TR-54 C2 and C3 protect the reviewed inputs and actual predecessors', async () => {
  const { checkOffline, protectedPaths } = await import('../tools/admission.mjs')
  const d = reviewing()
  assert.deepEqual(checkOffline(d, stub), { liveAuthorized: false })
  for (const change of [
    v => story(v, 54).status = 'revisao', v => story(v, 8).status = 'revisao',
    v => story(v, 9).contract.writeScope.pop(), v => story(v, 9).assignment = {},
    v => story(v, 9).admission = story(v, 8).admission, v => story(v, 9).execution = {},
    v => story(v, 9).refinement.testFirst = '0'.repeat(40)
  ]) {
    const copy = structuredClone(d)
    change(copy)
    assert.throws(() => checkOffline(copy, stub))
  }
  for (const path of [...protectedPaths, hybrid, report, 'examples/turn-receipt.json'])
    assert.throws(() => checkOffline(d, p => p === path ? Buffer.alloc(0) : stub(p)), path)
})

test('TR-54 C2 bind one reviewed delivery and one outcome from immutable objects', async t => {
  const { checkHybridTransition: check } = await import('../tools/admission.mjs')
  assert.equal(typeof check, 'function')
  const { execFileSync } = await import('node:child_process')
  const { mkdtempSync, writeFileSync, mkdirSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, dirname } = await import('node:path')
  const repo = mkdtempSync(join(tmpdir(), 'hybrid-'))
  t.after(() => rmSync(repo, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
  const put = (p, v) => {
    mkdirSync(dirname(join(repo, p)), { recursive: true })
    writeFileSync(join(repo, p), v)
  }
  git('init', '-q')
  const paths = execFileSync('git', ['ls-files', '-z'], { cwd: new URL('../', import.meta.url), encoding: 'utf8' })
  for (const p of paths.split('\0').filter(Boolean)) if (![report, hybrid].includes(p)) put(p, read(p))
  function commit(d, parent) {
    put('roadmap.json', JSON.stringify(d, null, 2) + '\n')
    git('add', '-A')
    return git('-c', 'user.name=fixture', '-c', 'user.email=fixture.invalid',
      'commit-tree', git('write-tree'), '-m', 'fixture', ...(parent ? ['-p', parent] : []))
  }
  const d = reviewing(), b = structuredClone(d)
  beforeJourney(b)
  const base = commit(b)
  put(hybrid, 'throw Error("never execute a proposal")')
  const partial = commit(d, base)
  put(report, 'fixture')
  const reviewed = commit(d, base)
  const finish = parent => {
    const f = structuredClone(d), s = story(f, 9)
    s.status = 'concluida'
    s.execution = { scope: 'offline-comparison', outcome: { schema: 'outcome.v1', taskId: s.id,
      commit: parent, corrected: { testsPassed: true, openFindings: 0 } } }
    return commit(f, parent)
  }
  const head = finish(reviewed)
  assert.deepEqual(check(repo, base, head, reviewed), { liveAuthorized: false })
  assert.throws(() => check(repo, base, head, 'HEAD'))
  assert.throws(() => check(repo, base, head, base))
  assert.throws(() => check(repo, base, finish(partial), partial))
  put('other', 'extra')
  const extra = commit(d, base)
  assert.throws(() => check(repo, base, finish(extra), extra))
  assert.throws(() => check(repo, base, finish(reviewed), reviewed))
})
