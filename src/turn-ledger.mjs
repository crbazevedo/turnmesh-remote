// TR-4 experiment. All callers share one synchronous authority per project.
// The fixture supplies the authenticated actor, time, stop evidence and faults.
import { isDeepStrictEqual } from 'node:util'

const identity = ['project', 'task', 'intent', 'base', 'contract']
const fields = [...identity, 'op', 'kind', 'revision', 'epoch']
const identifier = x => typeof x === 'string' && x.length > 0 && !/[^A-Za-z0-9._-]/.test(x)
const counter = x => Number.isSafeInteger(x) && x >= 0 && !Object.is(x, -0)

function record(value) {
  if (!value || typeof value !== 'object') return false
  const proto = Object.getPrototypeOf(value)
  return (proto === null || proto === Object.prototype) && Reflect.ownKeys(value).every(k => {
    const d = Object.getOwnPropertyDescriptor(value, k)
    return typeof k === 'string' && d.enumerable && Object.hasOwn(d, 'value')
  })
}
const exact = (value, keys) => Object.keys(value).length === keys.length &&
  keys.every(k => Object.hasOwn(value, k))

function command(input) {
  if (!record(input) || !Object.hasOwn(input, 'kind')) return null
  const keys = input.kind === 'result' ? [...fields, 'artifact'] : fields
  if (!exact(input, keys) || !['claim', 'result', 'stop'].includes(input.kind)) return null
  for (const k of keys) {
    const valid = k === 'revision' || k === 'epoch' ? counter : identifier
    if (!valid(input[k])) return null
  }
  return Object.fromEntries(keys.map(k => [k, input[k]]))
}

// Calculate a replacement in isolation. Expiration fences results but does
// not free a reservation. Only the supervisor can confirm a stopped attempt.
function transition(state, actor, request, now) {
  const { kind, revision, epoch, op } = request
  if (revision !== state.revision || epoch !== state.epoch || state.accepted) return null
  if (!counter(revision + 1)) return null
  const next = { ...state, revision: revision + 1 }
  const lease = state.reservation
  switch (kind) {
    case 'claim':
      if (actor === 'S' || lease || !counter(epoch + 1) || !counter(now + 10)) return null
      next.epoch++
      next.reservation = { holder: actor, expires: now + 10 }
      break
    case 'stop':
      if (actor !== 'S' || !lease) return null
      next.reservation = null
      break
    case 'result':
      if (!lease || lease.holder !== actor || now >= lease.expires) return null
      next.accepted = request.artifact
      next.reservation = null
      break
  }
  const receipt = { status: 'accepted', op, revision: next.revision, epoch: next.epoch }
  // The event itself is the durable replay record within this model.
  next.events = [...state.events, { actor, request, receipt }]
  return next
}

export function ledger(config) {
  if (!record(config) || !exact(config, identity) || !identity.every(k => identifier(config[k])))
    throw new TypeError('invalid project binding')
  const binding = { ...config }
  const artifacts = new Set()
  let now = 0
  let available = true
  const initial = { binding, revision: 0, epoch: 0, reservation: null, accepted: null, events: [] }
  // Model a single atomic store. Its latest bytes are the trusted witness
  // outside the restartable process. No disk durability is claimed.
  let latest = JSON.stringify(initial)
  let state = JSON.parse(latest)

  function crash() {
    state = null
    return { status: 'unknown' }
  }

  function send(actor, input, cut) {
    const refused = { status: 'refused' }
    const request = command(input)
    if (!request || request.project !== binding.project) return refused
    // Separate custody survives a refusal, failed restore or unavailable authority.
    if (request.kind === 'result') artifacts.add(request.artifact)
    if (!available || !state || !['A', 'B', 'S'].includes(actor)) return refused
    if (![undefined, 'before', 'after', 'lost-ack'].includes(cut)) return refused
    if (!identity.every(k => request[k] === binding[k])) return refused
    const past = state.events.find(e => e.request.op === request.op)
    if (past) {
      if (past.actor !== actor || !isDeepStrictEqual(past.request, request)) return refused
      return { ...past.receipt }
    }

    const next = transition(state, actor, request, now)
    if (!next) return refused
    if (cut === 'before') return crash()
    latest = JSON.stringify(next)
    if (cut === 'after') return crash()
    state = next
    if (cut === 'lost-ack') return { status: 'unknown' }
    return { ...next.events.at(-1).receipt }
  }

  return Object.freeze({
    send,
    image: () => latest,
    artifacts: () => [...artifacts],
    restore(image) {
      // Untrusted backups cannot reset the witness, the clock or custody.
      state = image === latest ? JSON.parse(latest) : null
      return state !== null
    },
    online(value) {
      if (typeof value !== 'boolean') throw new TypeError('invalid availability')
      available = value
    },
    tick(value) {
      if (!counter(value) || value < now) throw new RangeError('invalid clock')
      now = value
    }
  })
}
