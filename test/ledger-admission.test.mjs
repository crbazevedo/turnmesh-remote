import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'

const api = () => import('../tools/ledger-admission.mjs')
const read = p => readFileSync(new URL('../' + p, import.meta.url))
const grant = 'tools/admissions/TR-4.json'
const model = 'src/turn-ledger.mjs'
const gap = 'Separate offline ledger admission and conflict check for TR-4. Earlier receipts do not apply.'
const story = d => d.stories.find(x => x.id === 'TR-4')
const fixture = p => p === model ? Buffer.from('fixture') : read(p)
function reviewing() {
  const d = JSON.parse(read('roadmap.json')), s = story(d)
  d.stories.find(x => x.id === 'TR-26').status = 'concluida'
  s.status = 'revisao'
  s.admission = JSON.parse(read(grant)).id
  s.refinement.missing = []
  delete s.execution
  return d
}

test('C1 only the approved experiment can clear the recorded gap', async () => {
  await api()
  const { checkOffline, protectedPaths } = await import('../tools/admission.mjs')
  assert.equal(checkOffline(reviewing(), fixture).liveAuthorized, false)
  for (const mutate of [
    s => s.admission = 'TR-22.TR-3.offline.1', s => s.priority = 'P1',
    s => s.contract.size.lines++, s => s.contract.writeScope.pop(), s => s.dependsOn.pop(),
    s => s.refinement.missing = [gap], s => s.status = 'pronta', s => s.assignment = {},
    s => s.execution = { scope: 'refinement-only' }, s => s.status = 'concluida'
  ]) {
    const d = reviewing()
    mutate(story(d))
    assert.throws(() => checkOffline(d, fixture))
  }
  for (const path of [...protectedPaths, grant, model, 'tools/admissions/TR-2.json',
    'tools/admissions/TR-3.json', 'docs/specs/TR-4.md', 'test/turn-ledger.test.mjs'])
    assert.throws(() => checkOffline(reviewing(), p => p === path ? Buffer.alloc(0) : fixture(p)))
  const d = reviewing(), s = story(d)
  delete s.admission
  s.status = 'backlog'
  s.refinement.missing = [gap]
  assert.equal(checkOffline(d, read).liveAuthorized, false)
  for (const missing of [[], [gap, 'conflict'], ['different'], [gap, gap], null]) {
    s.refinement.missing = missing
    assert.throws(() => checkOffline(d, read))
  }
})

test('C2 compare Git objects from outside the candidate', async t => {
  const { checkLedgerTransition: verify } = await api()
  const { protectedPaths } = await import('../tools/admission.mjs')
  const repo = mkdtempSync(join(tmpdir(), 'ledger-check-'))
  t.after(() => rmSync(repo, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
  git('init', '-q')
  function put(p, bytes) {
    mkdirSync(dirname(join(repo, p)), { recursive: true })
    writeFileSync(join(repo, p), bytes)
  }
  for (const p of [...protectedPaths, grant, 'tools/admissions/TR-2.json', 'tools/admissions/TR-3.json',
    'docs/specs/TR-2.md', 'docs/specs/TR-3.md', 'docs/specs/TR-4.md', 'docs/core-boundary.md',
    'test/core-boundary.test.mjs', 'test/remote-turn.test.mjs', 'test/turn-ledger.test.mjs',
    'docs/remote-turn.md', 'examples/turn-receipt.json']) put(p, read(p))
  const d = reviewing(), s = story(d), id = s.admission
  function commit() {
    put('roadmap.json', JSON.stringify(d, null, 2) + '\n')
    git('add', '-A')
    git('-c', 'user.name=fixture', '-c', 'user.email=fixture.invalid', 'commit', '-qm', 'fixture')
    return git('rev-parse', 'HEAD')
  }
  s.status = 'backlog'
  s.refinement.missing = [gap]
  delete s.admission
  const base = commit()
  s.status = 'revisao'
  s.refinement.missing = []
  s.admission = id
  put(model, fixture(model))
  const reviewed = commit()
  s.status = 'concluida'
  s.execution = { scope: 'offline-ledger', outcome: { schema: 'outcome.v1', taskId: 'TR-4',
    commit: reviewed, corrected: { testsPassed: true, openFindings: 0 } } }
  const head = commit()
  assert.equal(verify(repo, base, head, reviewed).liveAuthorized, false)
  for (const args of [[base, head, base], [reviewed, head, reviewed], [base, reviewed, reviewed],
    [head, head, reviewed], [base, head, 'HEAD']]) assert.throws(() => verify(repo, ...args))
  for (const path of [model, grant, 'test/turn-ledger.test.mjs', 'tools/ledger-admission.mjs', 'other']) {
    git('reset', '--hard', reviewed)
    put(path, 'changed')
    assert.throws(() => verify(repo, base, commit(), reviewed))
  }
  git('reset', '--hard', reviewed)
  s.execution.outcome.commit = base
  assert.throws(() => verify(repo, base, commit(), reviewed))
})

test('C3 predecessors and grant must already be complete', async () => {
  await api()
  const { checkOffline } = await import('../tools/admission.mjs')
  for (const id of ['TR-2', 'TR-3', 'TR-26']) {
    const d = reviewing()
    d.stories.find(x => x.id === id).status = 'revisao'
    assert.throws(() => checkOffline(d, fixture))
  }
})
