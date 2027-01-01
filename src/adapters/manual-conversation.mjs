// TR-7. A person carries the proposal. The local host retains the evidence.
// Neither the packet nor a provider reply can grant authority.
import { types } from 'node:util'
import { gateway } from '../gateway-policy.mjs'

const capabilities = Object.freeze({
  v: 1, provider: 'ChatGPT', mode: 'manual',
  conversation: Object.freeze(['propose']),
  local: Object.freeze(['read', 'propose', 'submit']),
  liveAuthorized: false, quota: null, availability: null, cost: null, stopped: null
})
const reply = (status, fields) => ({ v: 1, status, liveAuthorized: false, ...fields })
const identity = ['project', 'task', 'base', 'contract', 'candidate']
const coordinates = [...identity, 'revision', 'epoch']
const envelope = ['v', 'kind', 'op']
const identifier = x => typeof x === 'string' && x.length > 0 && !/[^A-Za-z0-9._-]/.test(x)
const counter = x => Number.isSafeInteger(x) && x >= 0 && !Object.is(x, -0)

function plain(record) {
  if (!record || typeof record !== 'object' || types.isProxy(record)) return false
  const proto = Object.getPrototypeOf(record)
  return proto === Object.prototype || proto === null
}

// Read own data properties only. Never run an accessor for a wire field.
function field(record, name) {
  if (!plain(record)) return
  const d = Object.getOwnPropertyDescriptor(record, name)
  if (d?.enumerable && Object.hasOwn(d, 'value')) return d.value
}

function exact(record, keys) {
  return plain(record) && Reflect.ownKeys(record).length === keys.length &&
    keys.every(key => field(record, key) !== undefined)
}

function validTurn(turn) {
  return exact(turn, coordinates) && identity.every(key => identifier(turn[key])) &&
    counter(turn.revision) && counter(turn.epoch)
}

// Snapshot the request before crossing the host boundary. Only the host sees
// the project configuration, scoped session and owner proof.
function parse(request) {
  const kind = field(request, 'kind'), op = field(request, 'op')
  if (field(request, 'v') !== 1 || !identifier(kind) || !identifier(op)) return
  if (kind !== 'submit' && kind !== 'propose') {
    if (exact(request, envelope)) return { kind, op }
    return
  }
  const fields = kind === 'submit' ? [...envelope, 'turn', 'artifact'] : [...envelope, 'turn']
  if (!exact(request, fields) || !validTurn(request.turn)) return
  const turn = { ...request.turn }
  if (kind === 'propose') return { kind, op, turn }
  if (identifier(request.artifact)) return { kind, op, turn, artifact: request.artifact }
}

function bound(result, request, principal) {
  return exact(result, ['verified', 'op', 'artifact', 'turn', 'principal']) &&
    result.verified === true && result.principal === principal &&
    result.op === request.op && result.artifact === request.artifact &&
    validTurn(result.turn) && coordinates.every(k => Object.is(result.turn[k], request.turn[k]))
}

export function manualConversation(resolve, spent) {
  function exchange(input) {
    try {
      const request = parse(input)
      if (!request) return reply('held')
      const { kind, op } = request
      if (!capabilities.local.includes(kind)) return reply('unsupported')

      const host = resolve()
      if (field(host, 'optIn') !== 'chatgpt-manual/v1' || field(host, 'state') !== 'active')
        return reply('held')

      const facts = field(host, 'facts'), session = field(facts, 'session')
      const principal = field(session, 'principal')
      if (field(session, 'role') !== 'worker' || !identifier(principal) ||
          field(facts, 'holder') !== principal) return reply('held')

      if (kind === 'submit') {
        // Gate all adapter-specific conditions before TR-5 consumes the op.
        if (field(host, 'mode') !== 'simulate' || !bound(field(host, 'result'), request, principal))
          return reply('held')
        const decide = gateway(() => facts, spent, 'simulate')
        const result = decide({ ...request.turn, op, action: 'submit' })
        if (result.status !== 'simulated') return reply('held')
        return reply('simulated', { op, artifact: request.artifact })
      }

      // Preparing a proposal is a scoped read of the previously observed turn.
      const turn = kind === 'read' ? field(facts, 'target') : request.turn
      if (!validTurn(turn)) return reply('held')
      const decide = gateway(() => facts, spent)
      if (decide({ ...turn, op, action: 'read' }).status !== 'read') return reply('held')
      if (kind === 'read') return reply('read', { turn: { ...turn } })
      return reply('proposed', { packet: { v: 1, task: turn.task, candidate: turn.candidate, op } })
    } catch {
      return reply('held')
    }
  }
  return Object.freeze({ capabilities, exchange })
}
