import test from 'node:test'
import assert from 'node:assert/strict'
import { readDirectory } from '../examples/directory-view.mjs'
import { sample, grant } from '../examples/team-directory.mjs'

const read = s => readDirectory(() => JSON.stringify(s))
const empty = { peers: [], liveAuthorized: false }
const peer = { role: 'reviewer', topic: 'comparison', route: 'brief-2', availability: 'available' }
const visible = { peers: [peer], liveAuthorized: false }
const writer = () => sample('worker')
const second = s => read(s).team.find(row => row.role === 'reviewer')

test('C1 Same name · only the owner sees distinct accounts', () => {
  const s = sample()
  assert.deepEqual(read(s), { liveAuthorized: false, team: [
    { name: 'River', account: 'blue', role: 'worker', proposal: 'draft', status: 'ready' },
    { name: 'River', account: 'gold', role: 'reviewer', proposal: 'review', status: 'ready' },
    { name: 'Hill', account: 'green', role: 'coordinator', proposal: 'plan', status: 'ready' }
  ] })
  assert.deepEqual(read(writer()), visible)
})

test('C1 Different viewers · directed grants, unrelated private data has no effect', () => {
  const s = writer()
  s.members.coordinator.notes = { work: 'private', tasks: ['unrelated'] }
  s.members.reviewer.mail = ['private']
  assert.deepEqual(read(s), visible)
  for (const role of ['reviewer', 'coordinator', 'evidence-publisher'])
    assert.deepEqual(read(sample(role)), empty)
  s.directory.grants.push(grant(s, 'worker', 'coordinator'))
  assert.deepEqual(read(s).peers, [peer,
    { role: 'coordinator', topic: 'comparison', route: 'brief-3', availability: 'unknown' }])
  s.members.reviewer.availability.expiresAt = s.facts.now
  assert.deepEqual(read(s).peers[0], { ...peer, availability: 'unknown' })
})

test('C1 Read gate · expired, withdrawn or mismatched session', () => {
  for (const role of ['owner', 'worker']) for (const patch of [
    { expires: 9 }, { actions: [] }, { authenticated: false }, { revoked: true },
    { generation: 1 }, { principal: 'other' }, { task: 'other' }, { project: 'work' }
  ]) {
    const s = sample(role)
    Object.assign(s.facts.session, patch)
    assert.deepEqual(read(s), empty)
  }
})

test('C1 Missing proof · a shared connection cannot vouch for either actor', () => {
  for (const role of ['worker', 'reviewer']) {
    const s = writer()
    s.members[role].verified = false
    assert.deepEqual(read(s), empty)
  }
  const s = sample()
  delete s.members.reviewer.verified
  assert.deepEqual(second(s), { name: 'River', account: 'gold', role: 'reviewer',
    proposal: null, status: 'manual' })
})

test('C2 Consent lifecycle · decline, opt in, revoke, remove and add without reassignment', () => {
  const s = writer()
  const member = s.members.reviewer
  const before = structuredClone(s.facts)
  for (const optIn of [false, true, false]) {
    member.optIn = optIn
    assert.deepEqual(read(s), optIn ? visible : empty)
  }
  delete s.members.reviewer
  assert.deepEqual(read(s), empty)
  s.members.reviewer = { ...member, optIn: true }
  s.directory.grants = []
  assert.deepEqual(read(s), empty)
  assert.deepEqual(s.facts, before)
  assert.equal(s.facts.holder, s.facts.roles.worker)
})

test('C2 Account switch · recheck the account and renew the directed grant', () => {
  const s = writer()
  const m = s.members.reviewer
  m.binding.account = 'orange'
  assert.deepEqual(read(s), empty)
  s.directory.grants = [grant(s, 'worker', 'reviewer')]
  assert.deepEqual(read(s), empty)
  m.consent = structuredClone(m.binding)
  assert.deepEqual(read(s), visible)
  m.expiresAt = s.facts.now
  assert.deepEqual(read(s), empty)
})

test('C2 Binding changes · original grant cannot follow either endpoint', () => {
  for (const role of ['worker', 'reviewer']) for (const field of [
    'participant', 'provider', 'surface', 'instance', 'workspace', 'account', 'session',
    'actor', 'resource', 'role', 'operation', 'direction'
  ]) {
    const s = writer()
    const m = s.members[role]
    m.binding[field] = 'other'
    m.consent = structuredClone(m.binding)
    assert.deepEqual(read(s), empty, role + ' ' + field)
  }
})

test('C2 Manual contacts · planner output cannot confer identity or access', () => {
  for (const fact of [null, { next: 'review-proposal' }, { next: 'manual-brief' },
    { next: 'refresh' }, { roles: ['worker'] }, { participant: 'other' },
    { operation: 'send' }, { authorized: true }, { expiresAt: 9 }]) {
    for (const s of [sample(), writer()]) {
      const m = s.members.reviewer
      m.fact = fact && { ...m.fact, ...fact }
      if (s.facts.session.role === 'owner') assert.equal(second(s).status, 'manual')
      else assert.deepEqual(read(s), empty)
    }
  }
})

test('C3 Replay · stale, disconnected and wrong-target views disclose nothing', () => {
  for (const change of [
    s => { s.connected = false }, s => { s.revision++ }, s => { s.directory.v++ },
    s => { s.directory.generation++ }, s => { s.directory.owner = 'other' },
    s => { s.directory.observedAt = 10 }, s => { s.directory.expiresAt = 9 },
    s => { s.directory.target.epoch++ }, s => { s.directory.target.task = 'other' },
    s => { s.directory.target.revision++ }
  ]) for (const role of ['owner', 'worker']) {
    const s = sample(role)
    change(s)
    assert.deepEqual(read(s), empty)
  }
})

test('C3 Conflicts · refuse disabled and colliding roles', () => {
  for (const change of [
    s => { s.members.worker.enabled = false }, s => { s.members.reviewer.enabled = false },
    s => { s.facts.roles.reviewer = s.facts.roles.worker },
    s => { s.members.reviewer.binding.role = 'worker' },
    s => { s.members.reviewer.binding.actor = s.members.worker.binding.actor }
  ]) {
    const s = writer()
    change(s)
    assert.deepEqual(read(s), empty)
  }
})

test('C3 Invalid grants · no widening, alternate route, denial override or duplicates', () => {
  for (const patch of [{ allowed: false }, { topic: 'mail' }, { route: 'brief-3' },
    { route: ['brief-2'] }, { from: {} }, { to: null }, { extra: true }]) {
    const s = writer()
    Object.assign(s.directory.grants[0], patch)
    assert.deepEqual(read(s), empty)
  }
  const s = writer()
  s.directory.grants.push({ ...s.directory.grants[0], allowed: false })
  assert.deepEqual(read(s), empty)
})

test('C3 Withdrawal · no cached presence or read effects', () => {
  const s = writer()
  const before = structuredClone(s)
  assert.deepEqual(read(s), visible)
  assert.deepEqual(s, before)
  delete s.directory
  assert.deepEqual(read(s), empty)
  for (const resolve of [() => { throw Error() }, () => null, () => '{', () => ({}), () => '[]'])
    assert.deepEqual(readDirectory(resolve), empty)
})

test('C1 Different viewers · only the owner can preview a given role', () => {
  for (const role of ['owner', 'worker', 'reviewer', 'coordinator', 'evidence-publisher']) {
    const s = sample(role)
    const preview = target => readDirectory(() => JSON.stringify(s), target)
    assert.deepEqual(preview('worker'), role === 'owner' ? visible : empty)
    for (const target of ['reviewer', 'coordinator', 'owner', 'other', null])
      assert.deepEqual(preview(target), empty)
    s.facts.session.revoked = true
    assert.deepEqual(preview('worker'), empty)
  }
  const s = writer()
  s.viewer.session = 'other'
  assert.deepEqual(read(s), empty)
})
