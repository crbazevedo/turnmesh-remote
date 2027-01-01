// TR-5. One offline decision over a fresh, host-supplied snapshot.
// No networking, credential handling, ledger mutation or provider calls.
import { types } from 'node:util'

const permissions = {
  owner: ['approve'],
  coordinator: ['assign'],
  worker: ['claim', 'submit'],
  reviewer: ['review'],
  'evidence-publisher': ['attest']
}
const roles = Object.keys(permissions)
const actions = new Set(['read', ...Object.values(permissions).flat()])
const identity = ['project', 'task', 'base', 'contract', 'candidate']
const targetFields = [...identity, 'revision', 'epoch']
const requestFields = [...targetFields, 'op', 'action']
const sessionFields = ['principal', 'role', 'authenticated', 'revoked', 'generation',
  'expires', 'project', 'task', 'actions']
const snapshotFields = ['target', 'session', 'roles', 'holder', 'now', 'generation', 'proof']
const identifier = x => typeof x === 'string' && x.length > 0 && !/[^A-Za-z0-9._-]/.test(x)
const counter = x => Number.isSafeInteger(x) && x >= 0 && !Object.is(x, -0)
const deny = () => ({ status: 'denied', liveAuthorized: false })

// Only plain data records with exactly the declared own fields.
function exact(value, fields) {
  if (!value || typeof value !== 'object' || types.isProxy(value)) return false
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) return false
  if (Reflect.ownKeys(value).length !== fields.length) return false
  return fields.every(k => {
    const d = Object.getOwnPropertyDescriptor(value, k)
    return d?.enumerable && Object.hasOwn(d, 'value')
  })
}

function matches(request, target) {
  return exact(request, requestFields) && exact(target, targetFields) &&
    identifier(request.op) && actions.has(request.action) &&
    identity.every(k => identifier(target[k])) &&
    counter(target.revision) && counter(target.epoch) &&
    targetFields.every(k => Object.is(request[k], target[k]))
}

function inScope(scope, action) {
  if (types.isProxy(scope) || !Array.isArray(scope) || scope.length > actions.size) return false
  const allowed = new Set()
  for (let i = 0; i < scope.length; i++) {
    const item = Object.getOwnPropertyDescriptor(scope, i)
    if (!item?.enumerable || !actions.has(item.value)) return false
    allowed.add(item.value)
  }
  return allowed.has(action)
}

function authorized(facts, action) {
  const { session, roles: assigned, generation, now, target, holder } = facts
  if (!exact(session, sessionFields) || !exact(assigned, roles)) return false
  const principals = roles.map(role => assigned[role])
  if (!principals.every(identifier) || new Set(principals).size !== roles.length) return false
  if (holder !== null && !identifier(holder)) return false

  const { principal, role, expires } = session
  if (session.authenticated !== true || session.revoked !== false ||
      !counter(generation) || !Object.is(session.generation, generation) ||
      !counter(now) || !counter(expires) || now >= expires) return false
  if (!roles.includes(role) || assigned[role] !== principal) return false
  if (session.project !== target.project || session.task !== target.task ||
      !inScope(session.actions, action)) return false

  if (action === 'read') return true
  if (!permissions[role].includes(action)) return false
  if (action === 'assign' || action === 'claim') return holder === null
  if (action === 'submit') return holder === principal
  return true
}

function confirmed({ proof, roles, session }, request) {
  return exact(proof, ['owner', 'principal', 'verified', 'request']) &&
    proof.verified === true && proof.owner === roles.owner &&
    proof.principal === session.principal && exact(proof.request, requestFields) &&
    requestFields.every(k => Object.is(request[k], proof.request[k]))
}

// The trusted host owns the resolver and the shared per-project spent set.
// A user-supplied request cannot select the connection or enable simulations.
export function gateway(resolve, spent, mode = 'read-only') {
  return function decide(request) {
    try {
      const facts = resolve()
      if (mode !== 'read-only' && mode !== 'simulate') return deny()
      if (!exact(facts, snapshotFields) || !matches(request, facts.target) ||
          !authorized(facts, request.action)) return deny()

      const { action, op } = request
      const { revision, epoch } = facts.target
      const audit = { actor: facts.session.principal, action, revision, epoch }
      if (action === 'read') return { status: 'read', liveAuthorized: false, audit }

      if (mode !== 'simulate' || !confirmed(facts, request)) return deny()
      if (Set.prototype.has.call(spent, op)) return deny()
      Set.prototype.add.call(spent, op)
      return { status: 'simulated', liveAuthorized: false, audit }
    } catch {
      // A failed authority lookup or invalid host state cannot grant access.
      return deny()
    }
  }
}
