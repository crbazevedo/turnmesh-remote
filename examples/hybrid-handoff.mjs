// TR-59. Host controls and receipts stay private. Only wire data crosses the fixture.
import { isDeepStrictEqual as equal } from 'node:util'
import { pathToFileURL } from 'node:url'
import { ledger } from '../src/turn-ledger.mjs'
import { gateway } from '../src/gateway-policy.mjs'
import { federation } from '../src/local-bridge.mjs'
import { manualConversation } from '../src/adapters/manual-conversation.mjs'
import { readDirectory } from './directory-view.mjs'
import { sample } from './team-directory.mjs'

const op = 'ask-1'
const initial = sample('worker')
const { target, roles } = initial.facts
const { project, task, base, contract, revision } = target
const expiresAt = initial.directory.expiresAt
const request = { ...target, action: 'review', op }
const scope = 'brief-2'
const from = initial.members.worker.binding.account
const to = initial.members.reviewer.binding.account
const origins = ['manual', 'mail', 'chat', 'connector']
const proposal = { v: 1, kind: 'propose', turn: target, op }

function prepare(facts) {
  const adapter = manualConversation(() => ({ optIn: 'chatgpt-manual/v1', state: 'active', facts }))
  return adapter.exchange(proposal).packet
}

export const packet = JSON.stringify(prepare(initial.facts))
export const notice = JSON.stringify({ v: 1, op })
export const proof = () => ({ verified: true, owner: roles.owner, principal: roles.reviewer,
  request: { ...request } })

export function exercise() {
  const bridge = federation(true)
  bridge.pair('A')
  const link = bridge.connect('A')
  const routes = Object.fromEntries(origins.map(origin => [origin, { origin, account: from,
    verified: true, matches: 1, hops: 1, direction: 'inbound', enabled: true, online: true }]))
  const team = sample('worker')
  const reviewer = { ...sample('reviewer').facts.session, actions: ['review'] }
  const host = { team, reviewer, routes, proof: null, disconnect: () => bridge.disconnect('A') }
  const book = ledger({ project, task, base, contract, intent: 'review-first' })
  const spent = new Set()
  const receipts = []
  const history = () => JSON.parse(book.image())
  const inspect = () => ({ ...history(), writer: host.team?.facts?.holder, receipts: structuredClone(receipts) })
  const reply = status => ({ status, liveAuthorized: false })
  function record(origin, status) {
    receipts.push({ origin, direction: 'inbound', from, to, scope, revision, op, expiresAt, status })
    return reply(status)
  }

  // Recheck the independent connection and the original grant on both sides of the prompt.
  function valid(origin) {
    const { team, routes } = host
    const route = routes?.[origin]
    return route?.origin === origin && route.enabled === true && route.account === from &&
      route.verified === true && route.matches === 1 && route.hops === 1 &&
      link.snapshot('north') !== null && team?.facts?.now < expiresAt &&
      team.facts.session?.role === 'worker' && team.facts.session.principal === roles.worker &&
      team.revision === initial.revision && team.facts.generation === initial.facts.generation &&
      equal(team.facts.roles, roles) && equal(team.facts.target, target) &&
      ['worker', 'reviewer'].every(r => equal(team.members?.[r]?.binding, initial.members[r].binding)) &&
      readDirectory(() => JSON.stringify(team)).peers.some(p => p.route === scope) &&
      JSON.stringify(prepare(team.facts)) === packet
  }

  function receive(origin, wire) {
    if (!origins.includes(origin)) return reply('held')
    const inbox = origin === 'mail' || origin === 'chat'
    if (wire !== (inbox ? notice : packet) || !valid(origin)) return reply('held')
    const route = host.routes[origin]
    if (route.online !== true || route.direction !== 'inbound')
      return reply(origin === 'manual' ? 'held' : 'manual')
    if (history().events.length) return record(origin, 'known')
    if (inbox) return record(origin, 'notice')
    return record(origin, receipts.some(r => r.status === 'prompt') ? 'same' : 'prompt')
  }

  // A verified reviewer accepts responsibility after an independent owner decision.
  // TR-6 only reports connectivity. TR-4 alone owns the claim and its replay history.
  function decide(origin, cut) {
    const { team, routes } = host
    if (!receipts.some(r => r.origin === origin && ['prompt', 'same'].includes(r.status)) ||
        !valid(origin) || routes[origin].online !== true || routes[origin].direction !== 'inbound' ||
        ![undefined, 'lost-ack'].includes(cut)) return reply('held')
    if (history().events.length) return record(origin, 'known')
    const decideReview = gateway(() => ({ ...team.facts, session: host.reviewer,
      proof: host.proof }), spent, 'simulate')
    if (decideReview(request).status !== 'simulated') return record(origin, 'held')
    book.tick(team.facts.now)
    const result = book.send('B', { ...history().binding, op, kind: 'claim', revision: 0, epoch: 0 }, cut)
    return record(origin, result.status)
  }
  return { host, receive, decide, inspect }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = exercise()
  console.log('Friday comparison · synthetic example')
  for (const route of origins) {
    const wire = ['mail', 'chat'].includes(route) ? notice : packet
    console.log(route, s.receive(route, wire).status)
  }
  console.log('Review claims before your decision', s.inspect().events.length)
  s.host.proof = proof()
  console.log('You agree and the reviewer accepts', s.decide('manual').status)
  console.log('Review claims after your decision', s.inspect().events.length)
  console.log('The writer still owes the draft. The review remains open.')
}
