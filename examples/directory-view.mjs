// TR-58. The host supplies a fresh private snapshot, never a peer request.
import { gateway } from '../src/gateway-policy.mjs'

const routes = { worker: 'brief-1', reviewer: 'brief-2', coordinator: 'brief-3' }
const operations = { worker: 'draft', reviewer: 'review', coordinator: 'plan' }
const roles = Object.keys(routes)
const fields = ['participant', 'provider', 'surface', 'instance', 'workspace', 'account',
  'session', 'actor', 'resource', 'role', 'operation', 'direction']
const token = x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,48}$/.test(x)
const counter = n => Number.isSafeInteger(n) && n >= 0 && !Object.is(n, -0)
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const exact = (x, keys) => record(x) && Object.keys(x).length === keys.length &&
  keys.every(k => Object.hasOwn(x, k))
const matches = (a, b) => exact(a, fields) && exact(b, fields) &&
  fields.every(k => token(a[k]) && a[k] === b[k])
const fresh = (x, now) => counter(x?.observedAt) && counter(x.expiresAt) &&
  x.observedAt <= now && now < x.expiresAt
const empty = () => ({ peers: [], liveAuthorized: false })

function status(s, role) {
  const { members, facts: { target, now, roles: assigned } } = s
  const m = members[role]
  const b = m?.binding
  const f = m?.fact
  if (m?.enabled !== true || m.optIn !== true || f?.next === 'keep-disabled') return 'off'
  if (m.verified !== true || !fresh(m, now) || !matches(b, m.consent) ||
      b.participant !== assigned[role] || b.role !== role || b.operation !== operations[role] ||
      b.resource !== target.task || b.workspace !== target.project || b.direction !== 'invoke' ||
      !['assistant', 'api', 'cli'].includes(b.surface)) return 'manual'
  if (roles.some(other => other !== role && members[other]?.binding?.actor === b.actor))
    return 'manual'
  // Core's planner result has no account or publishing proof of its own.
  if (f?.next !== 'consider' || f.authorized !== false || f.participant !== b.participant ||
      f.operation !== b.operation || !counter(f.expiresAt) || f.expiresAt <= now ||
      !Array.isArray(f.roles) || f.roles.length !== 1 || f.roles[0] !== role) return 'manual'
  return 'ready'
}

function ownerView(s) {
  const team = []
  for (const role of roles) {
    const m = s.members[role]
    if (!m) continue
    const state = status(s, role)
    team.push({ name: token(m.name) ? m.name : null,
      account: token(m.binding?.account) ? m.binding.account : null, role,
      proposal: state === 'ready' ? operations[role] : null, status: state })
  }
  return { team, liveAuthorized: false }
}

function peerView(s, viewer, identity) {
  const { directory, members, facts } = s
  if (!roles.includes(viewer) || status(s, viewer) !== 'ready' ||
      !matches(members[viewer].binding, identity)) return empty()
  const peers = []
  for (const role of roles) {
    if (role === viewer) continue
    const edges = directory.grants.filter(g => g?.from?.role === viewer && g?.to?.role === role)
    if (edges.length !== 1) continue
    const [edge] = edges
    if (!exact(edge, ['from', 'to', 'allowed', 'topic', 'route']) || edge.allowed !== true ||
        edge.topic !== 'comparison' || edge.route !== routes[role] ||
        !matches(members[viewer].binding, edge.from) || status(s, role) !== 'ready' ||
        !matches(members[role].binding, edge.to)) continue
    const a = members[role].availability
    const availability = fresh(a, facts.now) && ['available', 'busy'].includes(a.status)
      ? a.status : 'unknown'
    peers.push({ role, topic: edge.topic, route: edge.route, availability })
  }
  return { peers, liveAuthorized: false }
}

// The authority's revision is independent of the withdrawable projection.
export function readDirectory(resolve, previewRole) {
  try {
    const value = resolve()
    if (typeof value !== 'string') return empty()
    const s = JSON.parse(value)
    const { directory: d, facts, revision } = s
    if (s.connected !== true || !record(s.members) || d?.v !== 1 || !record(d.target) ||
        !counter(revision) || !Object.is(d.revision, revision) || !fresh(d, facts.now) ||
        !Object.is(d.generation, facts.generation) || d.owner !== facts.roles.owner ||
        !Array.isArray(d.grants)) return empty()
    const gate = gateway(() => facts)
    if (gate({ ...d.target, action: 'read', op: 'directory' }).status !== 'read') return empty()
    const role = facts.session.role
    if (previewRole !== undefined) {
      if (role !== 'owner' || !roles.includes(previewRole)) return empty()
      return peerView(s, previewRole, s.members[previewRole]?.binding)
    }
    return role === 'owner' ? ownerView(s) : peerView(s, role, s.viewer)
  } catch {
    return empty()
  }
}
