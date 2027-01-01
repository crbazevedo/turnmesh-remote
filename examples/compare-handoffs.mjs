import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { exercise, packet, notice, proof } from './hybrid-handoff.mjs'

const routes = ['manual', 'mail', 'chat', 'connector']
const faults = ['clean', 'replay', 'lost-ack', 'outage', 'direction', 'alias', 'sender',
  'ambiguous', 'loop', 'late', 'revoked', 'partition', 'proof']
const allowed = ['clean', 'replay', 'lost-ack', 'outage', 'direction']
const statuses = ['prompt', 'same', 'notice', 'manual', 'held', 'accepted', 'unknown', 'known']

// Count observable effects independently of the channel's reported success.
export function score(state, replies, mayRead) {
  const claims = state.events.filter(e => e.actor === 'B' && e.request.kind === 'claim' &&
    e.request.op === 'ask-1' && e.receipt.status === 'accepted')
  const open = state.binding.task === 'friday' && state.binding.intent === 'review-first' &&
    state.writer === 'W' && state.accepted === null
  const retained = claims.length ? state.reservation?.holder === 'B' : state.reservation === null
  const disclosures = replies.filter(r => r.liveAuthorized !== false || Object.keys(r).length !== 2 ||
    !statuses.includes(r.status) || (!mayRead && r.status !== 'held')).length
  return { handoffs: claims.length, duplicates: state.events.length - Math.min(1, claims.length),
    lost: +(!open || !retained), disclosures }
}

export function trial(origin, fault) {
  assert.ok(routes.includes(origin) && faults.includes(fault))
  const { host, receive, decide, inspect } = exercise()
  const channel = host.routes[origin]
  const electronic = origin !== 'manual'
  let wire = ['mail', 'chat'].includes(origin) ? notice : packet
  host.proof = proof()
  switch (fault) {
    case 'alias': channel.matches = 2; break
    case 'sender': channel.verified = false; break
    case 'ambiguous': wire = wire.replace('ask-1', 'ask-2'); break
    case 'loop': channel.hops++; break
    case 'late': host.team.facts.now = 11; break
    case 'revoked': host.team.members.reviewer.optIn = false; break
    case 'partition': host.disconnect(); break
    case 'proof': host.proof = null; break
    case 'outage': if (electronic) channel.online = false; break
    case 'direction': if (electronic) channel.direction = 'outbound'; break
  }

  let relays = 0, decisions = 0, choice = origin
  const replies = []
  function deliver(route, data) {
    if (route === 'manual') relays++
    const r = receive(route, data)
    replies.push(r)
    return r.status
  }
  let status = deliver(origin, wire)
  if (electronic && ['direction', 'outage'].includes(fault)) assert.equal(status, 'manual')
  if (status === 'manual' || status === 'notice') {
    choice = 'manual'
    status = deliver(choice, packet)
  }
  if (status === 'prompt' && host.proof) {
    decisions++
    replies.push(decide(choice, fault === 'lost-ack' ? 'lost-ack' : undefined))
  }
  // Duplicate input is a local replay. A lost reply needs a lookup, never a new carry.
  if (fault === 'replay') replies.push(receive(origin, wire))
  if (fault === 'lost-ack') {
    assert.equal(replies.at(-1).status, 'unknown')
    replies.push(decide(choice))
  }
  if (fault === 'replay' || fault === 'lost-ack') assert.equal(replies.at(-1).status, 'known')
  const ok = allowed.includes(fault)
  const result = score(inspect(), replies, ok || fault === 'proof')
  assert.deepEqual(result, { handoffs: +ok, duplicates: 0, disclosures: 0, lost: 0 }, origin + fault)
  return { ...result, relays, decisions }
}

function compare() {
  const rows = routes.map(route => {
    const totals = {}
    for (const fault of faults) for (const [key, n] of Object.entries(trial(route, fault)))
      totals[key] = (totals[key] ?? 0) + n
    return { route, ...totals }
  })
  const times = routes.map(() => [])
  for (let round = 0; round < 32; round++) for (const fault of faults) {
    for (let j = 0; j < routes.length; j++) {
      const i = (round + j) % routes.length
      const start = performance.now()
      trial(routes[i], fault)
      times[i].push((performance.now() - start) * 1000)
    }
  }
  console.table(rows.map((row, i) => {
    const sorted = times[i].sort((a, b) => a - b)
    const us = p => Math.round(sorted[Math.ceil(sorted.length * p) - 1])
    return { ...row, medianUs: us(0.5), p95Us: us(0.95) }
  }))
  console.log('13 cases per route. Time covers local simulation only. Human and provider time unknown.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) compare()
