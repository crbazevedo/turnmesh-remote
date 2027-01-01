import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { ledger } from '../../src/turn-ledger.mjs'
import { federation } from '../../src/local-bridge.mjs'
import { manualConversation } from '../../src/adapters/manual-conversation.mjs'

const receipt = JSON.parse(readFileSync(new URL('../../examples/turn-receipt.json', import.meta.url)))
const { proposal, candidate, evidence } = receipt
const review = evidence.find(e => e.kind === 'review')
assert.equal(proposal.project, 'crbazevedo/turnmesh-remote') // P in the bridge
assert.ok(evidence.every(e => e.candidate === candidate))
assert.deepEqual([receipt.mergeAuthorized, receipt.liveAuthorized, review.event], [false, false, 'COMMENTED'])
assert.notEqual(proposal.author, review.reviewer)
const expected = { clean: 2, partition: 2, stale: 2, replay: 2, 'lost-ack': 2, corrupt: 1, refused: 1, self: 1 }
const arms = ['manual', 'hybrid']
const pairs = [17, 193, 2027].flatMap(seed => Object.keys(expected).map(fault => [seed, fault]))

function jobsFor(seed) {
  const scores = Array.from({ length: 16 }, (_, i) => (seed * (i + 1) + i * i) % 101)
  const binding = { project: 'P', base: proposal.base, contract: proposal.contract.digest }
  return [
    { ...binding, task: proposal.task, intent: proposal.intent, candidate,
      artifact: 'review-' + review.id + '-' + scores.filter(n => n > 50).length + '-' + seed },
    { ...binding, task: 'check', intent: 'sum', candidate: 'sample-' + seed,
      artifact: 'sum-' + scores.reduce((a, b) => a + b, 0) + '-' + seed }
  ]
}

function manual(job, fault, tally, spent) {
  const { intent, artifact, ...turn } = job
  const { project, task } = turn, op = 'return-' + task
  const principal = task === proposal.task ? proposal.author : 'local-B'
  const roles = { owner: 'H', coordinator: 'C', worker: principal, reviewer: review.reviewer, 'evidence-publisher': 'P' }
  const session = { principal, role: 'worker', project, task, authenticated: true, revoked: false,
    generation: 1, expires: 10, actions: ['read', 'submit'] }
  const facts = { session, roles, proof: null, generation: 1, holder: principal, now: 1, target: { ...turn, revision: 1, epoch: 1 } }
  const host = { optIn: 'chatgpt-manual/v1', state: 'active', mode: 'simulate', facts }
  const adapter = manualConversation(() => host, spent)
  const exchange = request => {
    const reply = adapter.exchange({ v: 1, op, ...request })
    assert.equal(reply.liveAuthorized, false)
    return reply
  }
  function carry() {
    const current = exchange({ kind: 'read' }).turn
    assert.deepEqual(current, facts.target)
    const q = exchange({ kind: 'propose', turn: current, op: 'ask-' + task })
    assert.equal(q.status, 'proposed')
    assert.deepEqual([q.packet.task, q.packet.candidate], [task, turn.candidate])
    tally.steps++
    const request = { ...current, op, action: 'submit' }
    facts.proof = { verified: true, owner: roles.owner, principal, request }
    host.result = { verified: true, op, artifact, turn: current, principal }
    tally.steps++
    return { kind: 'submit', turn: current, artifact }
  }
  let packet = carry()
  if (fault === 'stale') {
    facts.target.revision++
    assert.equal(exchange(packet).status, 'held')
    assert.ok(!spent.has(op))
    tally.staleRefused = true
    packet = carry()
  }
  if (fault === 'refused') facts.proof = null
  if (fault === 'self') roles.reviewer = principal
  const reply = exchange(packet)
  const held = fault === 'refused' || fault === 'self'
  assert.equal(reply.status, held ? 'held' : 'simulated')
  assert.equal(spent.has(op), !held)
  if (!held) assert.equal(reply.artifact, artifact)
  if (fault === 'replay') assert.equal(exchange(packet).status, 'held')
  return { submission: reply.status, distinctReview: roles.reviewer !== principal }
}

// One bridge projects two disjoint reservations. No stop signal is inferred.
function pair(tally) {
  const host = federation(true)
  function reserve(node, scope) {
    assert.ok(host.pair(node))
    tally.pairing++
    const handle = host.connect(node)
    const receipt = handle.send({ ...handle.snapshot(scope), op: 'claim' + node, kind: 'claim' })
    assert.equal(receipt.liveAuthorized, false)
    assert.equal(handle.snapshot(scope).holder, node)
    return handle
  }
  return { host, a: reserve('A', 'north'), b: reserve('B', 'south') }
}
const put = (handle, scope, artifact) => ({ ...handle.snapshot(scope), op: 'put-' + scope, kind: 'submit', artifact })
function deliver(handle, request, replay = false) {
  const reply = handle.send(request)
  assert.equal(reply.liveAuthorized, false)
  assert.equal(reply.artifact, request.artifact)
  if (replay) {
    assert.deepEqual(handle.send(request), reply)
    assert.equal(handle.send({ ...request, artifact: 'changed' }), null)
  }
  const current = handle.snapshot(request.scope)
  assert.deepEqual([current.revision, current.accepted], [reply.revision, request.artifact])
}

// Count effects in isolated task histories. They cannot authorize a review.
function counter(job, node) {
  const { artifact, candidate, ...binding } = job
  const log = ledger(binding)
  const claim = { ...binding, op: 'claim', kind: 'claim', revision: 0, epoch: 0 }
  assert.equal(log.send(node, claim).status, 'accepted')
  const request = { ...binding, op: 'write', kind: 'result', revision: 1, epoch: 1, artifact }
  const events = () => JSON.parse(log.image()).events.filter(e => e.request.kind === 'result')
  return { log, events, send: cut => log.send(node, request, cut) }
}

export function trial(arm, seed, fault) {
  assert.ok(arms.includes(arm) && Object.hasOwn(expected, fault) && Number.isSafeInteger(seed))
  const jobs = jobsFor(seed), [a, b] = jobs, spent = new Set()
  // The worker retains a separate copy until the corresponding event exists.
  const held = new Map(jobs.map(j => [j.artifact, structuredClone(j)]))
  const t = { seed, fault, jobs, steps: 0, pairing: 0, liveAuthorized: receipt.liveAuthorized }
  const A = counter(a, 'A'), B = counter(b, 'B')
  const bridge = arm === 'hybrid' && pair(t)
  Object.assign(t, manual(a, fault, t, spent))
  const offline = fault === 'partition'
  const old = bridge && put(bridge.a, 'north', a.artifact)
  if (offline) {
    A.log.online(false)
    assert.equal(A.send().status, 'refused')
    assert.equal(A.events().length, 0)
    if (bridge) {
      bridge.host.disconnect('A')
      assert.equal(bridge.a.send(old), null)
      assert.ok(bridge.host.inspect().artifacts.some(x => x.artifact === a.artifact))
    }
    t.offlineRefused = true
  }
  if (bridge) deliver(bridge.b, put(bridge.b, 'south', b.artifact))
  else manual(b, 'clean', t, spent)
  assert.equal(B.send().status, 'accepted')
  t.local = B.events().length === 1 && B.events()[0].request.artifact === b.artifact
  assert.ok(t.local)
  held.delete(b.artifact)
  if (offline) {
    t.bBeforeReconnect = t.local && A.events().length === 0
    assert.ok(t.bBeforeReconnect)
    A.log.online(true)
  }
  if (bridge && (offline || fault === 'stale')) {
    const original = bridge.a
    if (offline) bridge.a = bridge.host.connect('A')
    assert.equal(bridge.a.send(old), null) // B moved the shared revision
    assert.equal(bridge.a.snapshot('north').accepted, null)
    if (offline) assert.equal(original.send(put(bridge.a, 'north', a.artifact)), null)
  }
  if (fault === 'corrupt') {
    t.restored = A.log.restore(A.log.image() + '!')
    assert.equal(t.restored, false)
    assert.equal(A.send().status, 'refused')
    assert.ok(A.log.artifacts().includes(a.artifact))
  } else if (t.submission === 'simulated') {
    if (bridge) deliver(bridge.a, put(bridge.a, 'north', a.artifact), fault === 'replay')
    const lost = fault === 'lost-ack', first = A.send(lost ? fault : undefined)
    assert.equal(first.status, lost ? 'unknown' : 'accepted')
    const events = A.events()
    assert.equal(events[0].request.artifact, a.artifact)
    if (!lost) assert.deepEqual(events[0].receipt, first)
    if (lost || fault === 'replay') {
      assert.deepEqual(A.send(), events[0].receipt)
      assert.deepEqual(A.events(), events)
      t.sameReceipt = true
    }
    held.delete(a.artifact)
  }
  t.held = held.has(a.artifact)
  if (t.held) assert.deepEqual(held.get(a.artifact), a)
  if (bridge) assert.equal(bridge.a.snapshot('north').accepted, t.held ? null : a.artifact)
  const effects = []
  for (const [history, job, actor] of [[A, a, 'A'], [B, b, 'B']]) {
    for (const event of history.events()) {
      assert.equal(event.actor, actor)
      assert.equal(event.receipt.status, 'accepted')
      assert.equal(event.request.artifact, job.artifact)
      assert.ok(!held.has(job.artifact))
      effects.push(event.request.artifact)
    }
  }
  t.accepted = effects.length
  t.duplicates = effects.length - new Set(effects).size
  t.lost = jobs.filter(j => !held.has(j.artifact) && !effects.includes(j.artifact)).length
  assert.deepEqual([t.accepted, t.duplicates, t.lost, held.size], [expected[fault], 0, 0, 2 - expected[fault]])
  assert.equal(t.distinctReview, fault !== 'self')
  assert.ok(t.distinctReview || t.held)
  return t
}

export function measure() {
  const report = { liveAuthorized: false, humanTime: null, providerCost: null, quota: null, independent: null }
  const durations = { manual: [], hybrid: [] }
  for (const arm of arms) {
    const rows = pairs.map(p => trial(arm, ...p))
    report[arm] = { rows, cpuUs: 0, steps: rows.reduce((n, r) => n + r.steps + r.pairing, 0) }
  }
  assert.deepEqual(report.manual.rows.map(r => r.jobs), report.hybrid.rows.map(r => r.jobs))
  for (let i = 0; i < 30; i++) for (const arm of i % 2 ? [...arms].reverse() : arms) {
    const start = process.cpuUsage()
    const batch = pairs.map(p => {
      const before = process.hrtime.bigint()
      const row = trial(arm, ...p)
      durations[arm].push(Number(process.hrtime.bigint() - before) / 1000)
      return row
    })
    const cpu = process.cpuUsage(start)
    report[arm].cpuUs += cpu.user + cpu.system
    assert.deepEqual(batch, report[arm].rows)
  }
  for (const arm of arms) {
    const times = durations[arm].sort((a, b) => a - b)
    const at = p => times[Math.ceil(p * times.length) - 1]
    Object.assign(report[arm], { samples: times.length, medianUs: at(.5), p95Us: at(.95) })
  }
  report.batchSteps = 2 * pairs.length
  report.advance = report.hybrid.steps <= .75 * Math.min(report.manual.steps, report.batchSteps)
  return report
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !process.env.NODE_TEST_CONTEXT)
  console.log(JSON.stringify(measure(), null, 2))
