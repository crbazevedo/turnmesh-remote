import { beforeJourney } from './prerequisites.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const api = () => import('../tools/admission.mjs')
const read = path => readFileSync(new URL('../' + path, import.meta.url))
const story = d => d.stories.find(s => s.id === 'TR-2')
const grant = 'tools/admissions/TR-2.json'
const report = 'docs/core-boundary.md'
const doc = () => JSON.parse(read('roadmap.json'))

function reviewing(id) {
  const d = doc(), s = story(d)
  beforeJourney(d)
  const mobile = d.stories.find(x => x.id === 'TR-8')
  mobile.status = 'backlog'
  mobile.refinement.missing = ['Separate offline supervision admission and conflict check for TR-8. Earlier grants do not apply.']
  delete mobile.admission
  delete mobile.execution
  const adapter = d.stories.find(x => x.id === 'TR-7')
  adapter.status = 'backlog'
  adapter.refinement.missing = ['Separate offline adapter admission and conflict check for TR-7. Earlier grants do not apply.']
  delete adapter.admission
  delete adapter.execution
  const bridge = d.stories.find(x => x.id === 'TR-6')
  bridge.status = 'backlog'
  bridge.refinement.missing = ['Separate offline bridge admission and conflict check for TR-6. Earlier grants do not apply.']
  delete bridge.admission
  delete bridge.execution
  // Restore the pre-delivery gateway in historical fixtures.
  const gateway = d.stories.find(x => x.id === 'TR-5')
  gateway.status = 'backlog'
  gateway.refinement.missing = ['Separate offline policy admission and conflict check for TR-5. Earlier grants do not apply.']
  delete gateway.admission
  delete gateway.execution
  // This fixture predates ledger delivery.
  const ledger = d.stories.find(x => x.id === 'TR-4')
  ledger.status = 'backlog'
  ledger.refinement.missing = ['Separate offline ledger admission and conflict check for TR-4. Earlier receipts do not apply.']
  delete ledger.admission
  delete ledger.execution
  d.stories.find(x => x.id === 'TR-18').status = 'concluida'
  // Snapshot the TR-2 exercise before its successor starts.
  const turn = d.stories.find(x => x.id === 'TR-3')
  turn.status = 'backlog'
  turn.refinement.missing = ['Separate offline admission and conflict check for TR-3. TR-2 admission cannot be reused.']
  delete turn.admission
  delete turn.execution
  s.refinement.missing = []
  s.admission = id
  s.status = 'revisao'
  delete s.execution
  return d
}

test('C1 exact story and actual bytes bind the receipt', async () => {
  const { checkOffline, protectedPaths } = await api()
  const id = JSON.parse(read(grant)).id
  const files = p => p === report ? Buffer.from('Fixture report') : read(p)
  assert.equal(checkOffline(reviewing(id), files).liveAuthorized, false)
  for (const change of [
    s => s.contract.doneCriteria.pop(), s => s.contract.size.lines++,
    s => s.contract.writeScope.push('other'), s => s.refinement.tests.pop(),
    s => s.dependsOn.pop(), s => s.priority = 'P1', s => s.admission += 'x',
    s => s.refinement.profile.use = 'live', s => s.externalPrerequisites.pop(),
    s => s.refinement.missing.push('conflict'), s => s.assignment = 'worker',
    s => s.status = 'pronta', s => s.status = 'concluida'
  ]) {
    const d = reviewing(id)
    change(story(d))
    assert.throws(() => checkOffline(d, files))
  }
  for (const path of [...protectedPaths, 'docs/specs/TR-2.md', 'test/core-boundary.test.mjs'])
    assert.throws(() => checkOffline(reviewing(id), p => p === path ? Buffer.from('other') : files(p)), path)
  assert.throws(() => checkOffline(reviewing(id), p => p === report ? Buffer.alloc(0) : files(p)))
})

test('C2 read trusted base and reviewed Git objects separately from the candidate', async t => {
  const { checkTransition, protectedPaths } = await api()
  const repo = mkdtempSync(join(tmpdir(), 'tr18-'))
  t.after(() => rmSync(repo, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
  git('init', '-q')
  function put(p, bytes) {
    mkdirSync(dirname(join(repo, p)), { recursive: true })
    writeFileSync(join(repo, p), bytes)
  }
  for (const path of [...protectedPaths, grant, 'tools/admissions/TR-7.json', 'tools/admissions/TR-4.json', 'tools/admissions/TR-3.json',
    'docs/specs/TR-3.md', 'test/remote-turn.test.mjs', 'docs/specs/TR-2.md', 'test/core-boundary.test.mjs'])
    put(path, read(path))
  const id = JSON.parse(read(grant)).id
  const d = reviewing(id), s = story(d)
  function commit() {
    put('roadmap.json', JSON.stringify(d, null, 2) + '\n')
    git('add', '-A')
    git('-c', 'user.name=fixture', '-c', 'user.email=fixture.invalid', 'commit', '-qm', 'fixture')
    return git('rev-parse', 'HEAD')
  }
  s.status = 'backlog'
  delete s.admission
  const base = commit()
  Object.assign(s, { status: 'revisao', admission: id })
  const missing = commit()
  put(report, 'Fixture report')
  const reviewed = commit()
  s.status = 'concluida'
  s.execution = { scope: 'offline-investigation', outcome: {
    schema: 'outcome.v1', taskId: 'TR-2', commit: reviewed,
    corrected: { testsPassed: true, openFindings: 0 }
  } }
  const head = commit()
  const verify = (b, h, r) => checkTransition(repo, b, h, r)
  assert.equal(verify(base, head, reviewed).liveAuthorized, false)
  const { fileURLToPath } = await import('node:url')
  const cli = fileURLToPath(new URL('../tools/admission.mjs', import.meta.url))
  const output = execFileSync(process.execPath, [cli, repo, base, head, reviewed], { encoding: 'utf8' })
  assert.deepEqual(JSON.parse(output), { liveAuthorized: false })
  for (const args of [[base, head, missing], [base, head, base], [base, reviewed, reviewed],
    [head, head, reviewed], [missing, head, reviewed], [base, head, 'HEAD']])
    assert.throws(() => verify(...args))
  for (const path of [grant, report, 'tools/admission.mjs', 'docs/specs/TR-2.md']) {
    git('reset', '--hard', head)
    put(path, 'changed')
    assert.throws(() => verify(base, commit(), reviewed))
  }
  git('reset', '--hard', head)
  story(d).execution.outcome.commit = base
  assert.throws(() => verify(base, commit(), reviewed))
})

test('C3 no self-issued approval, claim, substitute observation or other story admission', async () => {
  const { checkOffline } = await api()
  const files = p => p === report ? Buffer.from('Fixture report') : read(p)
  for (const change of [
    d => d.coreReference.commit = d.coreObservation.commit,
    d => d.coreObservation.commit = d.coreReference.commit,
    d => d.stories.find(x => x.id === 'TR-18').status = 'backlog',
    d => d.stories.find(x => x.id === 'TR-3').status = 'pronta',
    d => story(d).admission = { verified: true }, d => d.stories.push(story(d))
  ]) {
    const d = reviewing(JSON.parse(read(grant)).id)
    change(d)
    assert.throws(() => checkOffline(d, files))
  }
})
