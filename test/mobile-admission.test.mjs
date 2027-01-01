import { beforeJourney } from './prerequisites.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { checkOffline, protectedPaths } from '../tools/admission.mjs'

const read = p => readFileSync(new URL('../' + p, import.meta.url))
const grant = 'tools/admissions/TR-8.v2.json'
const page = 'panel/index.html'
const guides = ['README.md', 'docs/architecture.md', 'docs/claims.md']
const sample = p => p === page ? Buffer.from('<p>fixture</p>') : read(p)
const mobile = d => d.stories.find(s => s.id === 'TR-8')
const gap = 'Separate offline supervision admission and conflict check for TR-8. Earlier grants do not apply.'
function snapshot(status) {
  const d = JSON.parse(read('roadmap.json'))
  beforeJourney(d)
  const s = mobile(d)
  d.stories.find(x => x.id === 'TR-47').status = 'concluida'
  d.stories.find(x => x.id === 'TR-50').status = 'concluida'
  delete s.execution
  s.status = status
  s.refinement.missing = status === 'backlog' ? [gap] : []
  if (status === 'backlog') delete s.admission
  else s.admission = JSON.parse(read(grant)).id
  return d
}

test('TR-47 C1 grant, fixture and frozen contract bind only this exercise', () => {
  assert.deepEqual(checkOffline(snapshot('revisao'), sample), { liveAuthorized: false })
  for (const edit of [
    s => s.admission = 'TR-41.TR-7.offline.1', s => s.priority = 'P0',
    s => s.contract.writeScope.pop(), s => s.contract.size.lines++, s => s.dependsOn.pop(),
    s => s.refinement.testFirst = 'a'.repeat(40), s => s.refinement.missing.push(gap),
    s => s.assignment = {}, s => s.execution = {}, s => s.status = 'pronta',
    s => s.externalPrerequisites.pop(), s => s.status = 'concluida'
  ]) {
    const d = snapshot('revisao')
    edit(mobile(d))
    assert.throws(() => checkOffline(d, sample))
  }
  for (const p of [...protectedPaths, grant, page, 'examples/turn-receipt.json'])
    assert.throws(() => checkOffline(snapshot('revisao'), f => f === p ? Buffer.alloc(0) : sample(f)), p)
  for (const value of [[], null, [gap, gap], ['other']]) {
    const d = snapshot('backlog')
    mobile(d).refinement.missing = value
    assert.throws(() => checkOffline(d, read))
  }
})

test('TR-47 C2 pin the page and three guides across Git snapshots', async t => {
  const { checkMobileTransition: check } = await import('../tools/gateway-admission.mjs')
  assert.equal(typeof check, 'function')
  const repo = mkdtempSync(join(tmpdir(), 'mobile-'))
  t.after(() => rmSync(repo, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
  git('init', '-q')
  function put(path, bytes) {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), bytes)
  }
  for (const path of [...protectedPaths, grant, ...guides, 'src/turn-ledger.mjs', 'src/gateway-policy.mjs',
    'src/local-bridge.mjs', 'src/adapters/manual-conversation.mjs', 'docs/specs/TR-2.md', 'docs/specs/TR-3.md',
    'docs/remote-turn.md', 'examples/turn-receipt.json', 'docs/core-boundary.md', 'test/core-boundary.test.mjs',
    'test/remote-turn.test.mjs']) put(path, read(path))
  function commit(d, parent) {
    put('roadmap.json', JSON.stringify(d, null, 2) + '\n')
    git('add', '-A')
    return git('-c', 'user.name=fixture', '-c', 'user.email=fixture.invalid',
      'commit-tree', git('write-tree'), '-m', 'fixture', ...(parent ? ['-p', parent] : []))
  }
  const base = commit(snapshot('backlog')), proposal = snapshot('revisao')
  put(page, sample(page))
  const missingGuide = commit(proposal, base)
  for (const guide of guides) put(guide, 'updated')
  put('extra', 'other')
  const extra = commit(proposal, base)
  rmSync(join(repo, 'extra'))
  const reviewed = commit(proposal, base), final = snapshot('concluida')
  const complete = sha => {
    mobile(final).execution = { scope: 'offline-supervision', outcome: { schema: 'outcome.v1', taskId: 'TR-8',
      commit: sha, corrected: { testsPassed: true, openFindings: 0 } } }
    return commit(final, sha)
  }
  for (const invalid of [missingGuide, extra])
    assert.throws(() => check(repo, base, complete(invalid), invalid))
  const head = complete(reviewed)
  assert.deepEqual(check(repo, base, head, reviewed), { liveAuthorized: false })
  for (const args of [[base, head, 'HEAD'], [head, head, reviewed], [base, reviewed, reviewed]])
    assert.throws(() => check(repo, ...args))
  for (const p of [page, ...guides, grant, 'test/mobile-view.test.mjs']) {
    put(p, 'late')
    assert.throws(() => check(repo, base, commit(final, reviewed), reviewed))
    put(p, guides.includes(p) ? 'updated' : sample(p))
  }
  mobile(final).execution.outcome.commit = base
  assert.throws(() => check(repo, base, commit(final, reviewed), reviewed))
  final.stories[0].title += ' changed'
  assert.throws(() => check(repo, base, complete(reviewed), reviewed))
})

test('TR-47 C3 enforce predecessors and preserve the offline boundary', () => {
  assert.deepEqual(checkOffline(snapshot('backlog'), read), { liveAuthorized: false })
  for (const id of ['TR-3', 'TR-5', 'TR-14', 'TR-47']) {
    const d = snapshot('revisao')
    d.stories.find(s => s.id === id).status = 'revisao'
    assert.throws(() => checkOffline(d, sample), id)
  }
})

test('TR-50 C2 require the corrected policy and preserve the prior record', () => {
  const prior = 'tools/admissions/TR-8.json'
  const d = snapshot('revisao')
  const old = JSON.parse(read(prior))
  assert.notEqual(mobile(d).admission, old.id)
  const current = JSON.parse(read(grant))
  for (const field of ['spec', 'test', 'receipt', 'observation', 'revision', 'inputs', 'key', 'repository', 'story', 'use'])
    assert.equal(current[field], old[field], field)
  for (const field of ['policy', 'coreContract']) assert.notEqual(current[field], old[field], field)
  assert.deepEqual(checkOffline(d, sample), { liveAuthorized: false })
  mobile(d).admission = old.id
  assert.throws(() => checkOffline(d, sample))
  const early = snapshot('revisao')
  early.stories.find(s => s.id === 'TR-50').status = 'revisao'
  assert.throws(() => checkOffline(early, sample))
})
