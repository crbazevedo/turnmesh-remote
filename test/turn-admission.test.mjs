import { beforeJourney } from './prerequisites.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'

const api = () => import('../tools/turn-admission.mjs')
const read = p => readFileSync(new URL('../' + p, import.meta.url))
const grant = 'tools/admissions/TR-3.json'
const doc = () => JSON.parse(read('roadmap.json'))
const turn = d => d.stories.find(s => s.id === 'TR-3')
const gap = 'Separate offline admission and conflict check for TR-3. TR-2 admission cannot be reused.'
const delivery = ['docs/remote-turn.md', 'examples/turn-receipt.json']
const fixture = p => delivery.includes(p) ? Buffer.from('fixture') : read(p)

function reviewing() {
  const d = doc(), s = turn(d)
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
  d.stories.find(x => x.id === 'TR-22').status = 'concluida'
  s.status = 'revisao'
  s.refinement.missing = []
  s.admission = JSON.parse(read(grant)).id
  delete s.execution
  return d
}

test('C1 only the explicit turn is eligible', async () => {
  const { checkOffline, protectedPaths } = await import('../tools/admission.mjs')
  await api()
  assert.equal(checkOffline(reviewing(), fixture).liveAuthorized, false)
  for (const mutate of [
    s => s.admission = 'TR-18.TR-2.offline.1', s => s.contract.size.lines++,
    s => s.priority = 'P1', s => s.dependsOn.pop(), s => s.contract.doneCriteria.pop(),
    s => s.refinement.tests = [], s => s.refinement.missing.push('conflict'),
    s => s.assignment = 'agent', s => s.status = 'pronta', s => s.status = 'concluida',
    s => s.execution = { scope: 'refinement-only' }
  ]) {
    const d = reviewing()
    mutate(turn(d))
    assert.throws(() => checkOffline(d, fixture))
  }
  for (const file of [grant, 'tools/admissions/TR-2.json', ...protectedPaths,
    'docs/specs/TR-3.md', 'test/remote-turn.test.mjs', ...delivery])
    assert.throws(() => checkOffline(reviewing(), p => p === file ? Buffer.alloc(0) : fixture(p)), file)
})

test('C2 coordinator compares Git snapshots and an external blind result', async t => {
  const { checkTurnTransition } = await api()
  const repo = mkdtempSync(join(tmpdir(), 'turn-'))
  t.after(() => rmSync(repo, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
  git('init', '-q')
  function put(p, bytes) {
    mkdirSync(dirname(join(repo, p)), { recursive: true })
    writeFileSync(join(repo, p), bytes)
  }
  const { protectedPaths } = await import('../tools/admission.mjs')
  for (const p of [...protectedPaths, grant, 'tools/admissions/TR-7.json', 'tools/admissions/TR-4.json', 'tools/admissions/TR-2.json', 'docs/core-boundary.md',
    'docs/specs/TR-2.md', 'test/core-boundary.test.mjs', 'docs/specs/TR-3.md', 'test/remote-turn.test.mjs'])
    put(p, read(p))
  const d = reviewing(), s = turn(d)
  function commit() {
    put('roadmap.json', JSON.stringify(d, null, 2) + '\n')
    git('add', '-A')
    git('-c', 'user.name=fixture', '-c', 'user.email=fixture.invalid', 'commit', '-qm', 'fixture')
    return git('rev-parse', 'HEAD')
  }
  const id = s.admission
  s.status = 'backlog'
  delete s.admission
  s.refinement.missing = [gap]
  const base = commit()
  s.refinement.missing = []
  s.admission = id
  s.status = 'revisao'
  for (const p of delivery) put(p, fixture(p))
  const reviewed = commit()
  const blind = { candidate: reviewed, challenge: 101, response: 102, commitment: 'a'.repeat(64),
    session: 'reader', firstAttempt: true, passed: true, liveAuthorized: false }
  s.execution = { scope: 'offline-turn', blind, outcome: { schema: 'outcome.v1', taskId: 'TR-3',
    commit: reviewed, corrected: { testsPassed: true, openFindings: 0 } } }
  s.status = 'concluida'
  const head = commit()
  const check = (b, h, r, expected) => checkTurnTransition(repo, b, h, r, expected)
  assert.equal(check(base, head, reviewed, blind).liveAuthorized, false)
  for (const args of [[head, head, reviewed, blind], [base, head, base, blind],
    [base, head, reviewed, null], [base, head, reviewed, { ...blind, response: 999 }]])
    assert.throws(() => check(...args))
  for (const path of [...delivery, grant, 'tools/turn-admission.mjs']) {
    git('reset', '--hard', head)
    put(path, 'changed')
    assert.throws(() => check(base, commit(), reviewed, blind))
  }
  git('reset', '--hard', head)
  blind.passed = false
  assert.throws(() => check(base, commit(), reviewed, blind))
})

test('C3 prevent reuse across stories or before the separately reviewed grant', async () => {
  const { checkOffline } = await import('../tools/admission.mjs')
  await api()
  for (const [id, status] of [['TR-22', 'revisao'], ['TR-2', 'backlog'], ['TR-4', 'pronta']]) {
    const d = reviewing()
    d.stories.find(s => s.id === id).status = status
    assert.throws(() => checkOffline(d, fixture))
  }
})

test('C1 only the recorded admission gap may be cleared (F1)', async () => {
  const { checkOffline } = await import('../tools/admission.mjs')
  const d = reviewing(), s = turn(d)
  s.status = 'backlog'
  delete s.admission
  s.refinement.missing = [gap]
  assert.equal(checkOffline(d, fixture).liveAuthorized, false)
  for (const missing of [[], ['conflict'], [gap, 'conflict'], [gap, gap], null]) {
    s.refinement.missing = missing
    assert.throws(() => checkOffline(d, fixture), /admission gap/)
  }
})
