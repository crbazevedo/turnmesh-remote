import test from 'node:test'
import assert from 'node:assert/strict'
import { manualConversation } from '../src/adapters/manual-conversation.mjs'

const reply = (status, fields = {}) => ({ v: 1, status, liveAuthorized: false, ...fields })
const held = reply('held')
const read = { v: 1, kind: 'read', op: 'view' }
function fixture() {
  const turn = { project: 'p', task: 't', base: 'b', contract: 'v1', candidate: 'c', revision: 4, epoch: 2 }
  const propose = { v: 1, kind: 'propose', op: 'ask', turn: { ...turn } }
  const submit = { v: 1, kind: 'submit', op: 'send', turn: { ...turn }, artifact: 'note' }
  const session = { principal: 'W', role: 'worker', authenticated: true, revoked: false,
    generation: 3, expires: 10, project: 'p', task: 't', actions: ['read', 'submit'] }
  const proof = { verified: true, owner: 'H', principal: 'W', request: { ...turn, op: 'send', action: 'submit' } }
  const roles = { owner: 'H', coordinator: 'C', worker: 'W', reviewer: 'R', 'evidence-publisher': 'P' }
  const facts = { target: { ...turn }, session, proof, roles, holder: 'W', generation: 3, now: 9 }
  const result = { verified: true, op: 'send', artifact: 'note', turn: { ...turn }, principal: 'W' }
  const host = { optIn: 'chatgpt-manual/v1', state: 'active', mode: 'simulate', facts, result }
  const spent = new Set(), calls = []
  const resolve = (...args) => { calls.push(args); return host }
  const { exchange, capabilities } = manualConversation(resolve, spent)
  return { turn, propose, submit, host, facts, result, spent, resolve, calls, exchange, capabilities }
}

test('C1 manual proposal only, no invocation or synthetic telemetry', () => {
  const f = fixture()
  assert.deepEqual(f.capabilities, { v: 1, provider: 'ChatGPT', mode: 'manual',
    conversation: ['propose'], local: ['read', 'propose', 'submit'], liveAuthorized: false,
    quota: null, availability: null, cost: null, stopped: null })
  for (const kind of ['invoke', 'quota', 'cancel', 'approve', 'claim', 'execute', 'unknown'])
    assert.deepEqual(f.exchange({ ...read, kind }), reply('unsupported'))
  assert.deepEqual(f.calls, [])
  assert.equal(f.spent.size, 0)
})

test('C1 owner consent is explicit, scoped by the host and revocable', () => {
  for (const optIn of [undefined, false, true, null, 'chatgpt-manual/v2', 'all']) {
    const f = fixture()
    assert.equal(f.exchange(read).status, 'read')
    f.host.optIn = optIn
    for (const q of [read, f.propose, f.submit]) assert.deepEqual(f.exchange(q), held)
    assert.deepEqual(f.calls, [[], [], [], []])
    assert.equal(f.spent.size, 0)
  }
})

test('C2 scoped read, human packet and one simulated submission', () => {
  const f = fixture(), before = structuredClone(f.host)
  const a = f.exchange(read)
  assert.deepEqual(a, reply('read', { turn: f.turn }))
  a.turn.task = 'edited'
  const b = f.exchange(f.propose)
  assert.deepEqual(b, reply('proposed', { packet: { v: 1, task: 't', candidate: 'c', op: 'ask' } }))
  assert.equal(f.spent.size, 0)
  assert.deepEqual(f.exchange(f.submit), reply('simulated', { op: 'send', artifact: 'note' }))
  assert.deepEqual(f.calls, [[], [], []])
  assert.deepEqual(f.host, before)
  assert.deepEqual([...f.spent], ['send'])
  const again = manualConversation(f.resolve, f.spent)
  assert.deepEqual(again.exchange(f.submit), held)
  f.result.artifact = 'changed'
  assert.deepEqual(again.exchange({ ...f.submit, artifact: 'changed' }), held)
  assert.deepEqual([...f.spent], ['send'])
})

test('C2 refuse extra authority, malformed or incomplete wire records', () => {
  const f = fixture()
  for (const q of [null, [], {}, { ...read, v: 2 }, { ...read, op: '' }, { ...read, action: 'submit' },
    { ...read, optIn: 'chatgpt-manual/v1' }, { ...f.propose, principal: 'W' }, { ...f.submit, proof: {} },
    { ...f.submit, artifact: '' }, { ...f.submit, turn: null }, { ...f.submit, turn: { ...f.turn, role: 'worker' } },
    { ...f.submit, turn: { ...f.turn, epoch: '2' } }, { ...f.submit, turn: { ...f.turn, revision: -1 } }])
    assert.deepEqual(f.exchange(q), held)
  for (const q of [read, f.propose, f.submit]) for (const key of Object.keys(q)) {
    const copy = { ...q }
    delete copy[key]
    assert.deepEqual(f.exchange(copy), held)
  }
  assert.equal(f.spent.size, 0)
})

test('C2 gateway and result binding are both required before spending an ID', () => {
  for (const change of [
    f => delete f.host.mode, f => f.host.mode = 'live', f => f.facts.session.actions = ['read'],
    f => f.facts.proof = null, f => f.facts.proof.verified = false, f => f.facts.proof.owner = 'W',
    f => f.facts.proof.request.op = 'other', f => f.facts.proof.request.action = 'claim',
    f => f.host.result = null, f => f.result.verified = false, f => f.result.principal = 'X',
    f => f.result.artifact = 'other', f => f.result.op = 'ask', f => f.result.turn.revision++
  ]) {
    const f = fixture()
    change(f)
    assert.deepEqual(f.exchange(f.submit), held)
    assert.deepEqual(f.calls, [[]])
    assert.equal(f.spent.size, 0)
  }
})

test('C3 missing auth, expiry, wrong holder and unavailable facts hold', () => {
  for (const change of [
    f => f.facts.session.authenticated = false, f => f.facts.session.revoked = true,
    f => f.facts.now = 10, f => f.facts.generation++, f => f.facts.roles.worker = 'X',
    f => f.facts.holder = null, f => f.facts.holder = 'X', f => delete f.facts.session,
    f => f.facts.session.actions = [], f => f.facts.session.role = 'owner',
    f => f.facts.session.project = 'other', f => f.host.facts = null
  ]) {
    const f = fixture()
    change(f)
    for (const q of [read, f.propose, f.submit]) assert.deepEqual(f.exchange(q), held)
    assert.equal(f.spent.size, 0)
  }
  for (const resolve of [null, () => null, () => { throw Error('unavailable') }])
    assert.deepEqual(manualConversation(resolve, new Set()).exchange(read), held)
})

test('C3 stale response cannot follow a superseded turn or a relabeled request', () => {
  for (const key of Object.keys(fixture().turn)) {
    const f = fixture()
    const next = { ...f.turn, [key]: typeof f.turn[key] === 'number' ? 8 : 'other' }
    f.facts.target = next
    assert.deepEqual(f.exchange(f.propose), held)
    assert.deepEqual(f.exchange(f.submit), held)
    Object.assign(f.facts.proof.request, next)
    assert.deepEqual(f.exchange({ ...f.submit, turn: next }), held)
    assert.equal(f.spent.size, 0)
  }
})

test('C3 cancellation and late responses hold without inferring stop or quota', () => {
  for (const state of ['cancelled', 'late', 'expired', 'unknown', undefined]) {
    const f = fixture(), saved = structuredClone(f.result)
    assert.equal(f.exchange(f.propose).status, 'proposed')
    f.host.state = state
    for (const q of [read, f.propose, f.submit]) assert.deepEqual(f.exchange(q), held)
    assert.deepEqual(f.result, saved)
    assert.deepEqual(f.calls, [[], [], [], []])
    assert.equal(f.spent.size, 0)
    assert.equal(f.capabilities.quota, null)
    assert.equal(f.capabilities.stopped, null)
  }
})

test('C2 read scope suffices for a local proposal without submit authority', () => {
  const f = fixture()
  f.facts.session.actions = ['read']
  f.facts.proof = null
  delete f.host.result
  delete f.host.mode
  assert.equal(f.exchange(read).status, 'read')
  assert.equal(f.exchange(f.propose).status, 'proposed')
  assert.deepEqual(f.exchange(f.submit), held)
  f.facts.session.actions = ['submit']
  assert.deepEqual(f.exchange(read), held)
  assert.deepEqual(f.exchange(f.propose), held)
  assert.equal(f.spent.size, 0)
})
