import { beforeJourney } from './prerequisites.mjs'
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
  beforeAdapter(d)
  beforeBridge(d)
  beforeGateway(d)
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
  for (const path of [...protectedPaths, grant, adapterGrant, model, 'tools/admissions/TR-2.json',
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
  for (const p of [...protectedPaths, grant, adapterGrant, 'tools/admissions/TR-2.json', 'tools/admissions/TR-3.json',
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

function beforeGateway(d) {
  const s = d.stories.find(x => x.id === 'TR-5')
  s.status = 'backlog'
  s.refinement.missing = ['Separate offline policy admission and conflict check for TR-5. Earlier grants do not apply.']
  delete s.admission
  delete s.execution
}

const policy = 'src/gateway-policy.mjs'
const gatewayGrant = 'tools/admissions/TR-5.json'
const gatewayApi = () => import('../tools/gateway-admission.mjs')
const gatewayStory = d => d.stories.find(s => s.id === 'TR-5')
const supplied = p => p === policy ? Buffer.from('throw Error("do not import")') : read(p)
function proposed() {
  const d = JSON.parse(read('roadmap.json')), s = gatewayStory(d)
  beforeAdapter(d)
  beforeBridge(d)
  d.stories.find(x => x.id === 'TR-30').status = 'concluida'
  s.status = 'revisao'
  s.refinement.missing = []
  s.admission = JSON.parse(read(gatewayGrant)).id
  delete s.execution
  return d
}

test('TR-30 C1 only the exact gateway grant can resolve the frozen gap', async () => {
  await gatewayApi()
  const { checkOffline, protectedPaths } = await import('../tools/admission.mjs')
  assert.deepEqual(checkOffline(proposed(), supplied), { liveAuthorized: false })
  for (const change of [
    s => s.admission = 'TR-26.TR-4.offline.1', s => s.priority = 'P1',
    s => s.contract.writeScope.pop(), s => s.contract.size.lines++,
    s => s.refinement.tests.pop(), s => s.refinement.missing = ['conflict'],
    s => s.execution = {}, s => s.assignment = 'agent', s => s.status = 'pronta',
    s => s.status = 'concluida', s => s.externalPrerequisites.pop()
  ]) {
    const d = proposed()
    change(gatewayStory(d))
    assert.throws(() => checkOffline(d, supplied))
  }
  for (const p of [...protectedPaths, gatewayGrant, policy])
    assert.throws(() => checkOffline(proposed(), file => file === p ? Buffer.alloc(0) : supplied(file)), p)
  const d = proposed(), s = gatewayStory(d)
  beforeGateway(d)
  assert.deepEqual(checkOffline(d, read), { liveAuthorized: false })
  const [missing] = s.refinement.missing
  for (const value of [[], null, [missing, missing], [missing, 'conflict'], ['other']]) {
    s.refinement.missing = value
    assert.throws(() => checkOffline(d, read))
  }
})

test('TR-30 C2 independent Git history binds one policy and a fresh review', async t => {
  const { checkGatewayTransition: check } = await gatewayApi()
  const { protectedPaths } = await import('../tools/admission.mjs')
  const repo = mkdtempSync(join(tmpdir(), 'tr30-'))
  t.after(() => rmSync(repo, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
  git('init', '-q')
  function put(p, value) {
    mkdirSync(dirname(join(repo, p)), { recursive: true })
    writeFileSync(join(repo, p), value)
  }
  for (const p of [...protectedPaths, adapterGrant, 'docs/specs/TR-2.md', 'docs/specs/TR-3.md',
    'docs/remote-turn.md', 'examples/turn-receipt.json', 'docs/core-boundary.md',
    'test/core-boundary.test.mjs', 'test/remote-turn.test.mjs', model]) put(p, read(p))
  const d = proposed(), s = gatewayStory(d), id = s.admission
  function commit(parent) {
    put('roadmap.json', JSON.stringify(d, null, 2) + '\n')
    git('add', '-A')
    return git('-c', 'user.name=fixture', '-c', 'user.email=fixture.invalid',
      'commit-tree', git('write-tree'), '-m', 'fixture', ...(parent ? ['-p', parent] : []))
  }
  beforeGateway(d)
  const base = commit()
  s.status = 'revisao'
  s.admission = id
  s.refinement.missing = []
  const missing = commit(base)
  put(policy, supplied(policy))
  const reviewed = commit(base)
  s.status = 'concluida'
  s.execution = { scope: 'offline-gateway', outcome: { schema: 'outcome.v1', taskId: 'TR-5',
    commit: reviewed, corrected: { testsPassed: true, openFindings: 0 } } }
  const head = commit(reviewed)
  assert.deepEqual(check(repo, base, head, reviewed), { liveAuthorized: false })
  for (const args of [[base, head, missing], [base, head, base], [head, head, reviewed],
    [reviewed, head, reviewed], [base, head, 'HEAD']]) assert.throws(() => check(repo, ...args))
  for (const path of [gatewayGrant, policy, 'test/gateway-policy.test.mjs', 'tools/gateway-admission.mjs']) {
    put(path, 'changed')
    assert.throws(() => check(repo, base, commit(reviewed), reviewed))
    put(path, supplied(path))
  }
  s.execution.outcome.commit = base
  assert.throws(() => check(repo, base, commit(reviewed), reviewed))
  s.execution.outcome.commit = reviewed
  d.stories[0].title += ' changed'
  assert.throws(() => check(repo, base, commit(reviewed), reviewed))
})

test('TR-30 C3 prior controls and live prerequisites stay in force', async () => {
  await gatewayApi()
  const { checkOffline } = await import('../tools/admission.mjs')
  const { assessStage } = await import('../tools/prerequisites.mjs')
  assert.deepEqual(assessStage(gatewayStory(proposed()), 'live'), { missing: [208], liveAuthorized: false })
  for (const id of ['TR-4', 'TR-26', 'TR-30']) {
    const d = proposed()
    d.stories.find(x => x.id === id).status = 'revisao'
    assert.throws(() => checkOffline(d, supplied))
  }
})

const bridgeGrant = 'tools/admissions/TR-6.json'
const bridge = 'src/local-bridge.mjs'
const bridgeStory = d => d.stories.find(s => s.id === 'TR-6')
const bridgeApi = () => import('../tools/bridge-admission.mjs')
const simulate = p => p === bridge ? Buffer.from('throw Error("never import a proposal")') : read(p)
function beforeBridge(d) {
  const s = bridgeStory(d)
  s.status = 'backlog'
  s.refinement.missing = ['Separate offline bridge admission and conflict check for TR-6. Earlier grants do not apply.']
  delete s.admission
  delete s.execution
}
function bridgeReview() {
  const d = JSON.parse(read('roadmap.json')), s = bridgeStory(d)
  beforeAdapter(d)
  d.stories.find(x => x.id === 'TR-35').status = 'concluida'
  s.status = 'revisao'
  s.refinement.missing = []
  s.admission = JSON.parse(read(bridgeGrant)).id
  delete s.execution
  return d
}

test('TR-35 C1 only the frozen bridge inputs can clear the remaining gap', async () => {
  await bridgeApi()
  const { checkOffline, protectedPaths } = await import('../tools/admission.mjs')
  assert.deepEqual(checkOffline(bridgeReview(), simulate), { liveAuthorized: false })
  for (const mutate of [
    s => s.admission = 'TR-30.TR-5.offline.1', s => s.priority = 'P0',
    s => s.contract.writeScope.pop(), s => s.contract.size.lines++, s => s.dependsOn.pop(),
    s => s.refinement.testFirst = '0'.repeat(40), s => s.refinement.missing = ['conflict'],
    s => s.assignment = 'agent', s => s.execution = {}, s => s.status = 'pronta',
    s => s.status = 'concluida', s => s.externalPrerequisites.pop()
  ]) {
    const d = bridgeReview()
    mutate(bridgeStory(d))
    assert.throws(() => checkOffline(d, simulate))
  }
  for (const path of [...protectedPaths, bridgeGrant, bridge])
    assert.throws(() => checkOffline(bridgeReview(), p => p === path ? Buffer.alloc(0) : simulate(p)), path)
  const d = bridgeReview(), s = bridgeStory(d)
  beforeBridge(d)
  assert.deepEqual(checkOffline(d, read), { liveAuthorized: false })
  const [gap] = s.refinement.missing
  for (const value of [[], null, [gap, gap], [gap, 'extra'], ['other']]) {
    s.refinement.missing = value
    assert.throws(() => checkOffline(d, read))
  }
})

test('TR-35 C2 immutable Git objects anchor a single bridge and fresh review', async t => {
  const { checkBridgeTransition: check } = await bridgeApi()
  const { protectedPaths } = await import('../tools/admission.mjs')
  const repo = mkdtempSync(join(tmpdir(), 'bridge-check-'))
  t.after(() => rmSync(repo, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
  git('init', '-q')
  function put(p, bytes) {
    mkdirSync(dirname(join(repo, p)), { recursive: true })
    writeFileSync(join(repo, p), bytes)
  }
  for (const p of [...protectedPaths, adapterGrant, model, policy, 'docs/specs/TR-2.md',
    'docs/specs/TR-3.md', 'docs/remote-turn.md', 'examples/turn-receipt.json',
    'docs/core-boundary.md', 'test/core-boundary.test.mjs', 'test/remote-turn.test.mjs']) put(p, read(p))
  const d = bridgeReview(), s = bridgeStory(d), id = s.admission
  function commit(parent) {
    put('roadmap.json', JSON.stringify(d, null, 2) + '\n')
    git('add', '-A')
    return git('-c', 'user.name=fixture', '-c', 'user.email=fixture.invalid',
      'commit-tree', git('write-tree'), '-m', 'fixture', ...(parent ? ['-p', parent] : []))
  }
  beforeBridge(d)
  const base = commit()
  s.status = 'revisao'
  s.admission = id
  s.refinement.missing = []
  const missing = commit(base)
  put(bridge, simulate(bridge))
  const reviewed = commit(base)
  s.status = 'concluida'
  s.execution = { scope: 'offline-bridge', outcome: { schema: 'outcome.v1', taskId: 'TR-6',
    commit: reviewed, corrected: { testsPassed: true, openFindings: 0 } } }
  const head = commit(reviewed)
  assert.deepEqual(check(repo, base, head, reviewed), { liveAuthorized: false })
  for (const args of [[base, head, base], [head, head, reviewed], [base, head, 'HEAD'],
    [reviewed, head, reviewed], [base, commit(missing), missing]]) assert.throws(() => check(repo, ...args))
  for (const p of [bridgeGrant, bridge, 'test/local-bridge.test.mjs', 'tools/bridge-admission.mjs']) {
    put(p, 'changed')
    assert.throws(() => check(repo, base, commit(reviewed), reviewed))
    put(p, simulate(p))
  }
  s.execution.outcome.commit = base
  assert.throws(() => check(repo, base, commit(reviewed), reviewed))
  s.execution.outcome.commit = reviewed
  d.stories[0].title += ' changed'
  assert.throws(() => check(repo, base, commit(reviewed), reviewed))
})

test('TR-35 C3 earlier controls and the live block remain in force', async () => {
  await bridgeApi()
  const { checkOffline } = await import('../tools/admission.mjs')
  const { assessStage } = await import('../tools/prerequisites.mjs')
  assert.deepEqual(assessStage(bridgeStory(bridgeReview()), 'live'), { missing: [192, 210], liveAuthorized: false })
  for (const id of ['TR-4', 'TR-5', 'TR-30', 'TR-35']) {
    const d = bridgeReview()
    d.stories.find(s => s.id === id).status = 'revisao'
    assert.throws(() => checkOffline(d, simulate))
  }
})

const adapterGrant = 'tools/admissions/TR-7.json'
const adapter = 'src/adapters/manual-conversation.mjs'
const adapterStory = d => d.stories.find(s => s.id === 'TR-7')
const adapterApi = () => import('../tools/gateway-admission.mjs')
const sample = p => p === adapter ? Buffer.from('throw Error("never import a proposal")') : read(p)
function beforeMobile(d) {
  beforeJourney(d)
  const mobile = d.stories.find(x => x.id === 'TR-8')
  mobile.status = 'backlog'
  mobile.refinement.missing = ['Separate offline supervision admission and conflict check for TR-8. Earlier grants do not apply.']
  delete mobile.admission
  delete mobile.execution
}
function beforeAdapter(d) {
  beforeMobile(d)
  const s = adapterStory(d)
  s.status = 'backlog'
  s.refinement.missing = ['Separate offline adapter admission and conflict check for TR-7. Earlier grants do not apply.']
  delete s.admission
  delete s.execution
}
function adapterReview() {
  const d = JSON.parse(read('roadmap.json')), s = adapterStory(d)
  beforeMobile(d)
  d.stories.find(x => x.id === 'TR-41').status = 'concluida'
  s.status = 'revisao'
  s.refinement.missing = []
  s.admission = JSON.parse(read(adapterGrant)).id
  delete s.execution
  return d
}

test('TR-41 C1 only the frozen adapter inputs can clear the remaining gap', async () => {
  await adapterApi()
  const { checkOffline, protectedPaths } = await import('../tools/admission.mjs')
  assert.deepEqual(checkOffline(adapterReview(), sample), { liveAuthorized: false })
  for (const mutate of [
    s => s.admission = 'TR-35.TR-6.offline.1', s => s.priority = 'P0',
    s => s.contract.writeScope.pop(), s => s.contract.size.lines++, s => s.dependsOn.pop(),
    s => s.refinement.testFirst = '0'.repeat(40), s => s.refinement.missing = ['conflict'],
    s => s.assignment = 'agent', s => s.execution = {}, s => s.status = 'pronta',
    s => s.status = 'concluida', s => s.externalPrerequisites.pop()
  ]) {
    const d = adapterReview()
    mutate(adapterStory(d))
    assert.throws(() => checkOffline(d, sample))
  }
  for (const path of [...protectedPaths, adapterGrant, adapter, policy])
    assert.throws(() => checkOffline(adapterReview(), p => p === path ? Buffer.alloc(0) : sample(p)), path)
  const d = adapterReview(), s = adapterStory(d)
  beforeAdapter(d)
  assert.deepEqual(checkOffline(d, read), { liveAuthorized: false })
  const [gap] = s.refinement.missing
  for (const value of [[], null, [gap, gap], [gap, 'extra'], ['other']]) {
    s.refinement.missing = value
    assert.throws(() => checkOffline(d, read))
  }
})

test('TR-41 C2 immutable Git objects anchor a single adapter and fresh review', async t => {
  const { checkAdapterTransition: check } = await adapterApi()
  const { protectedPaths } = await import('../tools/admission.mjs')
  const repo = mkdtempSync(join(tmpdir(), 'adapter-check-'))
  t.after(() => rmSync(repo, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
  git('init', '-q')
  function put(p, bytes) {
    mkdirSync(dirname(join(repo, p)), { recursive: true })
    writeFileSync(join(repo, p), bytes)
  }
  for (const p of [...protectedPaths, adapterGrant, model, policy, bridge, 'docs/specs/TR-2.md',
    'docs/specs/TR-3.md', 'docs/remote-turn.md', 'examples/turn-receipt.json',
    'docs/core-boundary.md', 'test/core-boundary.test.mjs', 'test/remote-turn.test.mjs']) put(p, read(p))
  const d = adapterReview(), s = adapterStory(d), id = s.admission
  function commit(parent) {
    put('roadmap.json', JSON.stringify(d, null, 2) + '\n')
    git('add', '-A')
    return git('-c', 'user.name=fixture', '-c', 'user.email=fixture.invalid',
      'commit-tree', git('write-tree'), '-m', 'fixture', ...(parent ? ['-p', parent] : []))
  }
  beforeAdapter(d)
  const base = commit()
  s.status = 'revisao'
  s.admission = id
  s.refinement.missing = []
  const missing = commit(base)
  put(adapter, sample(adapter))
  const reviewed = commit(base)
  s.status = 'concluida'
  s.execution = { scope: 'offline-manual', outcome: { schema: 'outcome.v1', taskId: 'TR-7',
    commit: reviewed, corrected: { testsPassed: true, openFindings: 0 } } }
  const head = commit(reviewed)
  assert.deepEqual(check(repo, base, head, reviewed), { liveAuthorized: false })
  for (const args of [[base, head, base], [head, head, reviewed], [base, head, 'HEAD'],
    [reviewed, head, reviewed], [base, commit(missing), missing]]) assert.throws(() => check(repo, ...args))
  for (const p of [adapterGrant, adapter, 'test/remote-adapter.test.mjs', 'tools/admission.mjs',
    'docs/provider-capabilities.md', policy]) {
    put(p, 'changed')
    assert.throws(() => check(repo, base, commit(reviewed), reviewed))
    put(p, sample(p))
  }
  s.execution.outcome.commit = base
  assert.throws(() => check(repo, base, commit(reviewed), reviewed))
  s.execution.outcome.commit = reviewed
  d.stories[0].title += ' changed'
  assert.throws(() => check(repo, base, commit(reviewed), reviewed))
})

test('TR-41 C3 earlier controls and the live block remain in force', async () => {
  await adapterApi()
  const { checkOffline } = await import('../tools/admission.mjs')
  const { assessStage } = await import('../tools/prerequisites.mjs')
  assert.deepEqual(assessStage(adapterStory(adapterReview()), 'live'), { missing: [], liveAuthorized: false })
  for (const id of ['TR-3', 'TR-5', 'TR-35', 'TR-41']) {
    const d = adapterReview()
    d.stories.find(s => s.id === id).status = 'revisao'
    assert.throws(() => checkOffline(d, sample))
  }
})
