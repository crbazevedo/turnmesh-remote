// TR-6. A synchronous experiment with one authority for P. The host keeps
// the controls. An explicitly paired node receives only its outbound handle.
import { types } from 'node:util'

const scopes = new Map([['A', ['north', 'shared']], ['B', ['south', 'shared']]])
const allowed = (node, scope) => scopes.get(node)?.includes(scope) === true
const identifier = x => typeof x === 'string' && x.length > 0 && !/[^A-Za-z0-9._-]/.test(x)
const counter = x => Number.isSafeInteger(x) && x >= 0 && !Object.is(x, -0)
const valid = {
  v: x => x === 1,
  project: x => x === 'P',
  scope: identifier,
  term: counter,
  revision: counter,
  epoch: counter,
  holder: x => x === null || scopes.has(x),
  accepted: x => x === null || identifier(x),
  liveAuthorized: x => x === false,
  kind: x => x === 'claim' || x === 'submit',
  op: identifier
}

// Copy only exact data fields in fixed order, independent of wire order.
function command(node, input) {
  if (!input || typeof input !== 'object' || types.isProxy(input)) return null
  const proto = Object.getPrototypeOf(input)
  if (proto !== Object.prototype && proto !== null) return null
  const submit = Object.getOwnPropertyDescriptor(input, 'kind')?.value === 'submit'
  const fields = submit ? { ...valid, artifact: identifier } : valid
  if (Reflect.ownKeys(input).length !== Object.keys(fields).length) return null
  const q = {}
  for (const [key, check] of Object.entries(fields)) {
    const field = Object.getOwnPropertyDescriptor(input, key)
    if (!field?.enumerable || !Object.hasOwn(field, 'value') || !check(field.value)) return null
    q[key] = field.value
  }
  return allowed(node, q.scope) ? q : null
}

export function federation(enabled = false) {
  if (enabled !== true) return null
  const channels = new Map()
  const custody = new Map()
  const history = new Map()
  const tasks = new Map()
  for (const scope of new Set([...scopes.values()].flat())) {
    tasks.set(scope, { epoch: 0, holder: null, accepted: null, term: null })
  }
  let term = 1
  let revision = 0

  function observe(scope) {
    const { epoch, holder, accepted } = tasks.get(scope)
    return { v: 1, project: 'P', scope, term, revision, epoch, holder, accepted, liveAuthorized: false }
  }

  function decide(node, q, key) {
    const past = history.get(q.op)
    if (past) return past.key === key ? { ...past.receipt } : null

    const { scope, op, kind } = q
    const current = observe(scope)
    if (!Object.keys(current).every(k => current[k] === q[k])) return null
    if (current.accepted !== null || !counter(revision + 1)) return null

    const task = tasks.get(scope)
    if (kind === 'claim') {
      if (task.holder !== null || !counter(task.epoch + 1)) return null
      for (const t of tasks.values()) if (t.holder === node) return null
      task.epoch++
      task.holder = node
      task.term = term
    } else {
      if (task.holder !== node || task.term !== term) return null
      // A result can be accepted while its process still occupies a slot.
      task.accepted = q.artifact
    }
    revision++
    const receipt = { v: 1, project: 'P', scope, term, revision, epoch: task.epoch,
      node, kind, op, liveAuthorized: false }
    if (kind === 'submit') receipt.artifact = q.artifact
    history.set(op, { key, receipt })
    return { ...receipt }
  }

  function pair(node) {
    if (!scopes.has(node)) return false
    if (!custody.has(node)) custody.set(node, new Map())
    return true
  }

  function connect(node) {
    const local = custody.get(node)
    if (!local) return null
    const current = () => channels.get(node) === handle
    const handle = Object.freeze({
      snapshot(scope) {
        return current() && allowed(node, scope) ? observe(scope) : null
      },
      send(input) {
        const q = command(node, input)
        if (!q) return null
        const key = JSON.stringify([node, q])
        // Only the node's artifact references survive a failed send here.
        // A disconnected handle cannot even read a past receipt.
        if (q.kind === 'submit') local.set(key, { node, ...q })
        return current() ? decide(node, q, key) : null
      }
    })
    channels.set(node, handle)
    return handle
  }

  function rotate() {
    if (!counter(term + 1) || !counter(revision + 1)) return false
    channels.clear()
    term++
    revision++
    return true
  }

  // The host supplies positive stop evidence independently of the channel.
  function stop(node, scope, epoch) {
    if (!allowed(node, scope) || !counter(epoch) || !counter(revision + 1)) return false
    const task = tasks.get(scope)
    if (task.holder !== node || task.epoch !== epoch) return false
    task.holder = null
    task.term = null
    revision++
    return true
  }

  return Object.freeze({
    pair, connect, rotate, stop,
    disconnect: node => channels.delete(node),
    inspect() {
      const artifacts = []
      for (const local of custody.values()) {
        for (const entry of local.values()) artifacts.push({ ...entry })
      }
      return { artifacts }
    }
  })
}
