// One synthetic comparison. The person carries any proposal.
import { pathToFileURL } from 'node:url'
import { readDirectory } from './directory-view.mjs'

const roles = { owner: 'H', worker: 'W', reviewer: 'R', coordinator: 'C', 'evidence-publisher': 'P' }
const routes = { worker: 'brief-1', reviewer: 'brief-2', coordinator: 'brief-3' }

function member(role, name, account, operation) {
  const participant = roles[role]
  const binding = { participant, provider: 'example', surface: 'assistant', instance: 'tool-' + participant,
    workspace: 'personal', account, session: 'session-' + participant, actor: 'actor-' + participant,
    resource: 'friday', role, operation, direction: 'invoke' }
  const fact = { participant, operation, roles: [role], expiresAt: 12, next: 'consider', authorized: false }
  return { name, binding, consent: structuredClone(binding), fact, enabled: true, optIn: true,
    verified: true, observedAt: 8, expiresAt: 12 }
}

export function grant(s, from, to) {
  return { from: structuredClone(s.members[from].binding), to: structuredClone(s.members[to].binding),
    topic: 'comparison', route: routes[to], allowed: true }
}

export function sample(role = 'owner') {
  const target = { project: 'personal', task: 'friday', base: 'b', contract: 'v1',
    candidate: 'first', revision: 4, epoch: 1 }
  const session = { principal: roles[role], role, authenticated: true, revoked: false, generation: 3,
    expires: 12, project: target.project, task: target.task, actions: ['read'] }
  const facts = { target, session, roles: { ...roles }, holder: roles.worker, now: 9,
    generation: 3, proof: null }
  const members = {
    worker: member('worker', 'River', 'blue', 'draft'),
    reviewer: member('reviewer', 'River', 'gold', 'review'),
    coordinator: member('coordinator', 'Hill', 'green', 'plan')
  }
  members.reviewer.availability = { status: 'available', observedAt: 8, expiresAt: 10 }
  const directory = { v: 1, target: structuredClone(target), generation: facts.generation,
    owner: roles.owner, revision: 6, observedAt: 8, expiresAt: 11,
    grants: [grant({ members }, 'worker', 'reviewer')] }
  return { connected: true, revision: 6, facts, members, directory,
    viewer: structuredClone(members[role]?.binding) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = sample()
  const resolve = () => JSON.stringify(s)
  const show = message => console.log(message, readDirectory(resolve, 'worker').peers)
  console.log('Synthetic exercise. Only you see the accounts.')
  console.table(readDirectory(resolve).team)
  for (const { role } of readDirectory(resolve).team)
    console.log('Visible to the ' + role, readDirectory(resolve, role).peers)
  console.log('Only the writer can ask you to carry a proposal to the reviewer.')
  const reviewer = s.members.reviewer
  reviewer.binding.account = 'orange'
  reviewer.binding.session = 'replacement'
  reviewer.verified = false
  delete reviewer.availability
  show('Account changed. Use a manual brief while you check the replacement.')
  reviewer.verified = true
  reviewer.observedAt = s.facts.now
  reviewer.consent = structuredClone(reviewer.binding)
  s.directory.grants = [grant(s, 'worker', 'reviewer')]
  s.directory.revision = ++s.revision
  show('You checked the new account and agreed to share again.')
  reviewer.optIn = false
  s.directory.revision = ++s.revision
  show('You revoked sharing. The writer keeps the draft.')
  delete s.members.reviewer
  s.directory.grants = []
  s.directory.revision = ++s.revision
  console.log('After you remove the reviewer')
  console.table(readDirectory(resolve).team)
}
