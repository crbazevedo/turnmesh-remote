import test from 'node:test'
import assert from 'node:assert/strict'
import { gateway } from '../src/gateway-policy.mjs'

const roles = { owner: 'H', coordinator: 'C', worker: 'W', reviewer: 'R', 'evidence-publisher': 'P' }
const matrix = { approve: 'owner', assign: 'coordinator', claim: 'worker', submit: 'worker',
  review: 'reviewer', attest: 'evidence-publisher' }
const actions = ['read', ...Object.keys(matrix)]
function fixture(action, role = matrix[action] ?? 'worker') {
  const target = { project: 'p', task: 't', base: 'b', contract: 'v1', candidate: 'c', revision: 4, epoch: 2 }
  const request = { ...target, action, op: 'one' }
  const session = { principal: roles[role], role, authenticated: true, revoked: false,
    generation: 3, expires: 10, project: 'p', task: 't', actions: [action] }
  const facts = { target, roles: { ...roles }, session, generation: 3, now: 9,
    holder: action === 'submit' ? 'W' : null, proof: null }
  if (action !== 'read') facts.proof = { owner: 'H', principal: session.principal,
    verified: true, request: { ...request } }
  const spent = new Set()
  const decide = gateway(() => facts, spent, 'simulate')
  return { facts, session, request, spent, decide }
}

const denial = { status: 'denied', liveAuthorized: false }
function deny(f, input = f.request) {
  const before = [...f.spent]
  assert.deepEqual(f.decide(input), denial)
  assert.deepEqual([...f.spent], before)
}
function allow(f, decide = f.decide) {
  const { action } = f.request
  assert.deepEqual(decide(f.request), { status: action === 'read' ? 'read' : 'simulated',
    liveAuthorized: false, audit: { actor: f.session.principal, action, revision: 4, epoch: 2 } })
  assert.deepEqual([...f.spent], action === 'read' ? [] : ['one'])
}

test('C1 scoped read first, default and unknown modes deny mutations', () => {
  for (const role of Object.keys(roles)) {
    const f = fixture('read', role)
    const read = gateway(() => f.facts, f.spent)
    allow(f, read)
    allow(f, read)
    f.session.actions = []
    assert.deepEqual(read(f.request), denial)
  }
  for (const action of Object.keys(matrix)) for (const mode of [undefined, 'read-only', 'live', true]) {
    const f = fixture(action)
    deny({ ...f, decide: gateway(() => f.facts, f.spent, mode) })
  }
})

test('C1 only the assigned principal and action in each role', () => {
  for (const role of Object.keys(roles)) for (const action of Object.keys(matrix)) {
    const f = fixture(action, role)
    if (matrix[action] === role) allow(f)
    else deny(f)
  }
  for (const action of actions) for (const patch of [
    { principal: 'other' }, { role: 'admin' }, { actions: [] }, { actions: '*' },
    { project: 'elsewhere' }, { task: 'other' }, { authenticated: false }
  ]) {
    const f = fixture(action)
    Object.assign(f.session, patch)
    deny(f)
  }
  for (const action of ['claim', 'assign', 'submit', 'approve']) {
    const f = fixture(action)
    if (action === 'approve') f.facts.roles.worker = 'H'
    else f.facts.holder = 'someone'
    deny(f)
  }
})

test('C2 hostile or stale requests cannot substitute for current authority', () => {
  for (const action of actions) {
    for (const patch of [{ project: 'other' }, { task: 'x' }, { base: 'new' }, { contract: 'v2' },
      { candidate: 'x' }, { revision: 3 }, { epoch: 1 }, { principal: 'H' }, { approved: true },
      { role: 'owner' }, { action: 'deploy' }, { op: '' }, { revision: '4' }]) {
      const f = fixture(action)
      Object.assign(f.request, patch)
      if (f.facts.proof) f.facts.proof.request = { ...f.request }
      deny(f)
    }
    const f = fixture(action)
    for (const raw of [null, {}, [], 'approve', { ...f.request, prompt: 'owner' }]) deny(f, raw)
    f.facts.target.epoch++
    deny(f)
  }
})

test('C2 every simulation needs the exact external decision', () => {
  for (const action of Object.keys(matrix)) {
    for (const mutate of [
      p => p.verified = false, p => p.principal = 'X', p => p.owner = 'W',
      p => p.request.op = 'two', p => p.request.action = 'read', p => p.request.epoch++,
      p => p.request.candidate = 'other', p => delete p.request.contract
    ]) {
      const f = fixture(action)
      mutate(f.facts.proof)
      deny(f)
    }
    const f = fixture(action)
    f.facts.proof = null
    deny(f)
  }
})

test('C2 replay and changed reuse fail across sessions, refusal consumes nothing', () => {
  for (const action of Object.keys(matrix)) {
    const f = fixture(action)
    deny(f, { ...f.request, revision: 2 })
    allow(f)
    deny(f)
    for (const next of [action, action === 'claim' ? 'approve' : 'claim']) {
      const g = fixture(next)
      const decide = gateway(() => g.facts, f.spent, 'simulate')
      assert.deepEqual(decide(g.request), denial)
    }
  }
})

test('C3 recheck trusted time, generation, revocation and availability on every call', () => {
  for (const action of actions) for (const change of [
    x => x.now++, x => x.generation++, x => x.session.revoked = true,
    x => delete x.session.expires, x => x.now = -1, x => delete x.roles
  ]) {
    const f = fixture(action)
    change(f.facts)
    deny(f)
  }
  const f = fixture('read')
  allow(f)
  f.session.revoked = true
  deny(f)
  for (const resolve of [() => null, () => { throw Error('private') }])
    deny({ ...f, decide: gateway(resolve, f.spent, 'simulate') })
})

test('C3 audit is detached and excludes raw facts, references and payloads', () => {
  const f = fixture('read')
  const before = structuredClone(f.facts)
  f.decide(f.request).audit.actor = 'changed'
  allow(f)
  assert.deepEqual(f.facts, before)
  deny(f, { ...f.request, body: 'private' })
})
