import test from 'node:test'
import assert from 'node:assert/strict'
import { exercise, packet, notice, proof } from '../examples/hybrid-handoff.mjs'
import { trial, score } from '../examples/compare-handoffs.mjs'
import { sample } from '../examples/team-directory.mjs'

const routes = ['manual', 'mail', 'chat', 'connector']
const wire = route => ['mail', 'chat'].includes(route) ? notice : packet
const result = status => ({ status, liveAuthorized: false })
const open = () => {
  const s = exercise()
  s.host.proof = proof()
  return s
}

test('C1 Same proposal · a packet needs an independent decision', () => {
  assert.deepEqual(JSON.parse(packet), { v: 1, task: 'friday', candidate: 'first', op: 'ask-1' })
  for (const route of ['manual', 'connector']) {
    const s = exercise()
    assert.deepEqual(s.receive(route, packet), result('prompt'))
    assert.deepEqual(s.decide(route), result('held'))
    assert.deepEqual(s.inspect().events, [])
    s.host.proof = proof()
    assert.deepEqual(s.decide(route), result('accepted'))
    assert.equal(s.inspect().reservation.holder, 'B')
    assert.equal(s.inspect().accepted, null)
    assert.equal(s.inspect().writer, 'W')
  }
})

test('C1 Optional notices · no packet, assignment or completion', () => {
  assert.deepEqual(JSON.parse(notice), { v: 1, op: 'ask-1' })
  for (const route of ['mail', 'chat']) {
    const s = open()
    s.host.routes[route].enabled = false
    assert.deepEqual(s.receive(route, notice), result('held'))
    s.host.routes[route].enabled = true
    assert.deepEqual(s.receive(route, packet), result('held'))
    assert.deepEqual(s.receive(route, notice), result('notice'))
    assert.deepEqual(s.decide(route), result('held'))
    assert.deepEqual(s.decide('manual'), result('held'))
    assert.equal(s.inspect().events.length, 0)
  }
})

test('C1 Private receipts · retain only an operation reference and bound facts', () => {
  const s = open()
  s.receive('chat', notice)
  assert.deepEqual(s.inspect().receipts, [{ origin: 'chat', direction: 'inbound',
    from: 'blue', to: 'gold', scope: 'brief-2', revision: 4, op: 'ask-1', expiresAt: 11, status: 'notice' }])
  s.receive('mail', 'untrusted-private-body')
  assert.ok(!JSON.stringify(s.inspect()).includes('untrusted-private-body'))
})

function orders(a) {
  return a.length ? a.flatMap(x => orders(a.filter(y => y !== x)).map(xs => [x, ...xs])) : [[]]
}

test('C2 All orders · four arrivals share a prompt and one claim', () => {
  for (const order of orders(routes)) {
    const s = open()
    const replies = order.map(r => s.receive(r, wire(r)))
    assert.equal(replies.filter(r => r.status === 'prompt').length, 1)
    assert.equal(s.inspect().events.length, 0)
    for (const r of order) s.decide(r)
    assert.deepEqual(s.inspect().events.map(e => [e.actor, e.request.kind, e.request.op]),
      [['B', 'claim', 'ask-1']])
    for (const r of order) assert.deepEqual(s.receive(r, wire(r)), result('known'))
  }
})

test('C2 Changed copies · refuse op reuse, extra authority, foreign fields and malformed input', () => {
  for (const invalid of [null, {}, '{', notice, packet.replace('first', 'other'),
    packet.replace('ask-1', 'ask-2'), packet.replace('friday', 'monday'),
    packet.replace('{', '{"op":"old",'), packet.replace('{', '{"approve":true,')]) {
    const s = open()
    assert.deepEqual(s.receive('connector', invalid), result('held'))
    assert.deepEqual(s.decide('connector'), result('held'))
    assert.deepEqual(s.inspect().events, [])
  }
})

test('C2 Fresh decision · do not borrow earlier consent or a different route', () => {
  for (const change of [
    h => h.team.members.reviewer.optIn = false, h => h.team.members.worker.binding.account = 'new',
    h => h.team.facts.now = 11, h => h.team.revision++, h => h.disconnect(),
    h => h.proof.request.op = 'other', h => h.reviewer.revoked = true,
    h => h.routes.connector.verified = false, h => h.routes.connector.enabled = false
  ]) {
    const s = open()
    s.receive('connector', packet)
    assert.deepEqual(s.decide('manual'), result('held'))
    change(s.host)
    assert.deepEqual(s.decide('connector'), result('held'))
    assert.equal(s.inspect().events.length, 0)
  }
})

test('C2 Faults · deny changed source, wrong account, shared alias or loop', () => {
  for (const patch of [{ origin: 'manual' }, { account: 'other' }, { verified: false },
    { matches: 2 }, { hops: 2 }, { enabled: false }]) {
    const s = open()
    Object.assign(s.host.routes.connector, patch)
    assert.deepEqual(s.receive('connector', packet), result('held'))
  }
})

test('C2 Lost reply · reconcile from the native ledger before any retry', () => {
  const s = open()
  s.receive('manual', packet)
  assert.deepEqual(s.decide('manual', 'lost-ack'), result('unknown'))
  assert.deepEqual(s.receive('connector', packet), result('known'))
  assert.deepEqual(s.decide('manual'), result('known'))
  assert.equal(s.inspect().events.length, 1)
})

test('C3 Paired trials · hold invalid cases and count explicit returns', () => {
  for (const route of routes) for (const fault of ['clean', 'replay', 'lost-ack', 'outage',
    'direction', 'alias', 'sender', 'ambiguous', 'loop', 'late', 'revoked', 'partition', 'proof']) {
    const t = trial(route, fault)
    const ok = ['clean', 'replay', 'lost-ack', 'outage', 'direction'].includes(fault)
    assert.deepEqual([t.handoffs, t.lost, t.duplicates, t.disclosures], [+ok, 0, 0, 0], route + fault)
    if (ok) {
      assert.equal(t.decisions, 1)
      assert.equal(t.relays, +(route !== 'connector' || ['direction', 'outage'].includes(fault)))
    }
  }
})

test('C3 Unsafe observations · detect dropped work, repeated effects and leaks', () => {
  const s = open()
  s.receive('manual', packet)
  s.decide('manual')
  const state = s.inspect()
  state.events.push(state.events[0])
  state.writer = null
  const t = score(state, [{ ...result('held'), account: 'gold' }], false)
  assert.ok(t.duplicates && t.lost && t.disclosures)
})

test('C2 Fresh decision · switching to a different viewer holds delivery and confirmation', () => {
  for (const role of ['owner', 'coordinator', 'reviewer', 'evidence-publisher']) {
    for (const origin of routes) for (const when of ['receive', 'decide']) {
      if (when === 'decide' && wire(origin) === notice) continue
      const s = open()
      if (when === 'decide') assert.deepEqual(s.receive(origin, packet), result('prompt'))
      s.host.team = sample(role)
      const out = when === 'receive' ? s.receive(origin, wire(origin)) : s.decide(origin)
      assert.deepEqual(out, result('held'))
      assert.deepEqual(s.inspect().events, [])
    }
  }
})
