// Offline investigations and the explicitly bound manual turn. Run the transition check from the coordinator's trusted base.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { admissionKey, benchmark, checkPrerequisites } from './prerequisites.mjs'

import { bridgeKeys } from './bridge-admission.mjs'
import { gatewayKeys } from './gateway-admission.mjs'
import { ledgerKeys } from './ledger-admission.mjs'
import { turnKeys } from './turn-admission.mjs'

const grant = 'tools/admissions/TR-2.json'
const report = 'docs/core-boundary.md'
const spec = 'docs/specs/TR-2.md'
const test = 'test/core-boundary.test.mjs'
const repository = 'crbazevedo/turnmesh-remote'
const revision = 'ce1bdb2bbadd0639f974f69c6c58451453b8c67e'
const observation = '2a6d8422703a6d7df01fbaa524b5fff0b197ad71'
const trusted = path => readFileSync(new URL('../' + path, import.meta.url))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const digest = value => hash(JSON.stringify(value))
const story = d => d.stories.find(s => s.id === 'TR-2')
const offline = Object.freeze({ liveAuthorized: false })
const inventory = 'tools/foundation-policy.json'
const priorMobile = 'tools/admissions/TR-8.json'
const mobileGrant = 'tools/admissions/TR-8.v2.json'
const hybridGrant = 'tools/admissions/TR-9.json'
export const protectedPaths = Object.freeze([
  hybridGrant, 'docs/specs/TR-54.md', 'docs/specs/TR-9.md', 'test/hybrid-journey.test.mjs',
  mobileGrant, priorMobile, 'docs/specs/TR-50.md',
  'docs/specs/TR-8.md', 'test/mobile-view.test.mjs',
  'docs/specs/TR-47.md', 'test/mobile-admission.test.mjs',
  inventory, 'tools/admissions/TR-7.json', 'test/documentation.test.mjs',
  'test/authority-docs.test.mjs', 'test/hygiene.test.mjs', '.gitignore',
  'docs/specs/TR-7.md', 'docs/provider-capabilities.md', 'test/remote-adapter.test.mjs',
  'tools/admissions/TR-6.json',
  'tools/bridge-admission.mjs', 'docs/specs/TR-6.md', 'test/local-bridge.test.mjs',
  'tools/admissions/TR-5.json',
  'tools/gateway-admission.mjs', 'docs/specs/TR-5.md', 'test/gateway-policy.test.mjs',
  'tools/admissions/TR-2.json', 'tools/admissions/TR-3.json', 'tools/admissions/TR-4.json',
  'tools/ledger-admission.mjs', 'test/ledger-admission.test.mjs',
  'docs/specs/TR-4.md', 'test/turn-ledger.test.mjs',
  'tools/turn-admission.mjs', 'test/turn-admission.test.mjs',
  'tools/admission.mjs', 'tools/prerequisites.mjs', 'test/foundation.test.mjs',
  'test/admission.test.mjs', 'test/prerequisites.mjs', '.github/workflows/ci.yml'
])

// Callers check the allowed gaps before using this normalized input.
function approved(s) {
  const { status, admission, execution, ...inputs } = s
  return { ...inputs, refinement: { ...s.refinement, missing: [] } }
}

export function manifest(s, read) {
  return {
    schema: 'contract.v1', repository, story: 'TR-2', revision,
    policy: digest(protectedPaths.map(p => [p, hash(read(p))])),
    ...s.contract,
    spec: { path: spec, bytes: read(spec) },
    tests: [{ id: 'boundary', path: test, bytes: read(test) }]
  }
}

function receipt(s, read) {
  const bytes = trusted(grant)
  assert.deepEqual(read(grant), bytes, 'changed admission record')
  // Freeze the historical receipt. The successor separately binds today's controls.
  assert.equal(hash(bytes), '35cb9807f600179293da51c06cb82e7468ffcf14ec5515407e2bff00c66904f3')
  const r = JSON.parse(bytes)
  const m = manifest(s, read)
  // Preserve TR-14 as history. TR-50 binds the corrected fixtures.
  const snapshot = trusted(inventory)
  assert.deepEqual(read(inventory), snapshot, 'changed foundation inventory')
  const grants = Array.from({ length: 6 }, (_, i) => 'tools/admissions/TR-' + (i + 2) + '.json')
  assert.deepEqual(JSON.parse(snapshot), {
    schema: 'foundation-policy.v1', revision: '8017ca992079f25b93948b238cacc9b14776fd42',
    liveAuthorized: false, grants: grants.map(path => [path, hash(read(path))]),
    policy: '3839f8aa5f1a29184e300a747158a7963d7060df6c3dde0976343d067fe4f3fd'
  }, 'foundation drift')
  assert.equal(hash(read(priorMobile)), '09ebee07740ca31cbb710e97909753c8f6545af44bc3d46a284ab93bade297b4')
  const current = trusted(mobileGrant)
  assert.deepEqual(read(mobileGrant), current, 'mobile grant changed')
  assert.equal(hash(current), '2b831bbb514d497c577f60131869fedf4ad6a4ea357ec4d5e64bf33f8fd8c5d2')
  assert.deepEqual(r, {
    schema: 'remote-admission.v1', id: 'TR-18.TR-2.offline.1', repository, revision,
    story: 'TR-2', use: 'offline-investigation', observation,
    inputs: digest(approved(s)), key: admissionKey(approved(s), observation),
    policy: '06388ad8be1d6ab8991a5085a35a62dfb542d78c2035f05b1a9556918ed7ffb1',
    spec: hash(m.spec.bytes), test: hash(m.tests[0].bytes),
    coreContract: r.coreContract
  }, 'approval drift')
  // Cross-check coreContract with the separate Core experiment before landing.
  assert.match(r.coreContract, /^[a-f0-9]{64}$/)
  return r
}

// TR-41 binds the approved refinement. Only delivery may clear this gap.
const adapterRevision = 'f1b8f2058a1f13f77941865bae90d8c44339fdc9'
const adapterGrant = 'tools/admissions/TR-7.json'
const adapterGap = 'Separate offline adapter admission and conflict check for TR-7. Earlier grants do not apply.'

export function adapterManifest(s, read) {
  const spec = 'docs/specs/TR-7.md', test = 'test/remote-adapter.test.mjs'
  return {
    schema: 'contract.v1', repository, story: 'TR-7', revision: adapterRevision,
    policy: digest(protectedPaths.map(p => [p, hash(read(p))])),
    ...s.contract,
    spec: { path: spec, bytes: read(spec) },
    tests: [{ id: 'adapter', path: test, bytes: read(test) }]
  }
}

export function adapterKeys(d, read) {
  const find = id => d.stories.find(s => s.id === id)
  const s = find('TR-7'), { status, admission, execution } = s
  const bytes = trusted(adapterGrant)
  assert.deepEqual(read(adapterGrant), bytes, 'adapter grant changed')
  assert.equal(hash(bytes), 'fcb184042c26689538ee3bd1187134fb12941c1c2cf12c878016f7c8c898723b')
  const r = JSON.parse(bytes), m = adapterManifest(s, read)
  assert.deepEqual(s.refinement.missing, status === 'backlog' ? [adapterGap] : [], 'adapter gap')
  assert.deepEqual(r, {
    schema: 'remote-admission.v1', id: 'TR-41.TR-7.offline.1', repository, revision: adapterRevision,
    story: 'TR-7', use: 'offline-manual', observation,
    inputs: digest(approved(s)), key: admissionKey(approved(s), observation),
    policy: '85da5a361485f409d134660991d980091bb7bc154ab03b1a2c645a51b43a4e2f',
    spec: hash(m.spec.bytes), test: hash(m.tests[0].bytes),
    coreContract: r.coreContract
  }, 'adapter admission drift')
  // Independently compare this field to the isolated Core #205 digest.
  assert.match(r.coreContract, /^[a-f0-9]{64}$/)
  if (status === 'backlog') {
    assert.equal(admission, undefined)
    if (execution) assert.equal(execution.scope, 'refinement-only')
    return []
  }
  for (const id of ['TR-3', 'TR-5', 'TR-35', 'TR-41']) assert.equal(find(id)?.status, 'concluida')
  assert.ok(['revisao', 'concluida'].includes(status))
  assert.equal(admission, r.id)
  assert.equal(hash(read('src/gateway-policy.mjs')),
    '90e930e45a02d6c1d748a7db73a86ac8fdf1756238c2b02f179a2f4d3c7e6168', 'gateway changed')
  assert.ok(read('src/adapters/manual-conversation.mjs').toString().trim(), 'missing adapter')
  if (status === 'revisao') assert.equal(execution, undefined)
  else {
    assert.equal(execution.scope, r.use)
    const o = execution.outcome
    assert.equal(o.schema, 'outcome.v1')
    assert.equal(o.taskId, s.id)
    assert.match(o.commit, /^[a-f0-9]{40}$/)
    assert.notEqual(o.commit, '0'.repeat(40))
    assert.equal(o.corrected.testsPassed, true)
    assert.equal(o.corrected.openFindings, 0)
  }
  return [r.key]
}

// TR-50. Exclude the record that contains the digest. Compare it separately.
// The archived grant still binds the historical policy. TR-54 binds the current bytes.
const mobilePolicy = () => JSON.parse(trusted(mobileGrant)).policy
const mobileRevision = '9328e462b504d44031a125103c12a06f2de0ba6d'
const mobileGap = 'Separate offline supervision admission and conflict check for TR-8. Earlier grants do not apply.'

export function mobileManifest(s, read) {
  const spec = 'docs/specs/TR-8.md', test = 'test/mobile-view.test.mjs'
  return {
    schema: 'contract.v1', repository, story: 'TR-8', revision: mobileRevision,
    policy: mobilePolicy(read), ...s.contract,
    spec: { path: spec, bytes: read(spec) },
    tests: [{ id: 'mobile', path: test, bytes: read(test) }]
  }
}

function mobileKeys(d, read) {
  const find = id => d.stories.find(s => s.id === id)
  const s = find('TR-8'), { status, admission, execution } = s
  const r = JSON.parse(trusted(mobileGrant)), m = mobileManifest(s, read)
  assert.deepEqual(s.refinement.missing, status === 'backlog' ? [mobileGap] : [], 'mobile gap')
  assert.deepEqual(r, {
    schema: 'remote-admission.v1', id: 'TR-50.TR-8.offline.2', repository, revision: mobileRevision,
    story: 'TR-8', use: 'offline-supervision', observation,
    inputs: digest(approved(s)), key: admissionKey(approved(s), observation),
    policy: m.policy, spec: hash(m.spec.bytes), test: hash(m.tests[0].bytes),
    receipt: 'c73e851717a139a3f314903d393459c2ea02f300ed9f4e964b120e68628ba32a',
    coreContract: r.coreContract
  }, 'mobile admission drift')
  // The coordinator also compares the digest in an isolated Core checkout.
  assert.match(r.coreContract, /^[a-f0-9]{64}$/)
  assert.equal(s.assignment, undefined)
  if (status === 'backlog') {
    assert.equal(admission, undefined)
    if (execution) assert.equal(execution.scope, 'refinement-only')
    return []
  }
  for (const id of ['TR-3', 'TR-5', 'TR-14', 'TR-47', 'TR-50']) assert.equal(find(id)?.status, 'concluida')
  assert.ok(['revisao', 'concluida'].includes(status))
  assert.equal(admission, r.id)
  assert.equal(hash(read('examples/turn-receipt.json')), r.receipt)
  assert.ok(read('panel/index.html').toString().trim(), 'missing page')
  if (status === 'revisao') assert.equal(execution, undefined)
  else {
    assert.equal(execution.scope, r.use)
    const o = execution.outcome
    assert.equal(o.schema, 'outcome.v1')
    assert.equal(o.taskId, s.id)
    assert.match(o.commit, /^[a-f0-9]{40}$/)
    assert.notEqual(o.commit, '0'.repeat(40))
    assert.equal(o.corrected.testsPassed, true)
    assert.equal(o.corrected.openFindings, 0)
  }
  return [r.key]
}

export function checkOffline(d, read) {
  const s = story(d)
  const r = receipt(s, read)
  if (s.status === 'backlog') {
    assert.equal(s.admission, undefined)
    checkPrerequisites(d)
    return offline
  }
  assert.ok(['revisao', 'concluida'].includes(s.status))
  assert.equal(d.stories.find(x => x.id === 'TR-18')?.status, 'concluida')
  assert.equal(s.admission, r.id)
  assert.equal(s.assignment, undefined)
  checkPrerequisites(d, new Set([r.key, ...turnKeys(d, read), ...ledgerKeys(d, read), ...gatewayKeys(d, read),
    ...bridgeKeys(d, read), ...adapterKeys(d, read), ...mobileKeys(d, read), ...hybridKeys(d, read)]))
  assert.ok(read(report).toString().trim(), 'empty delivery')
  if (s.status === 'revisao') assert.equal(s.execution, undefined)
  else {
    const e = s.execution
    assert.equal(e.scope, r.use)
    assert.equal(e.outcome.schema, 'outcome.v1')
    assert.equal(e.outcome.taskId, s.id)
    assert.match(e.outcome.commit, /^[0-9a-f]{40}$/)
    assert.equal(e.outcome.corrected.testsPassed, true)
    assert.equal(e.outcome.corrected.openFindings, 0)
  }
  return offline
}

// Read only immutable Git objects. No checkout or evaluation of candidate code.
export function checkTransition(repo, base, head, reviewed) {
  const git = (...args) => execFileSync('git', ['--no-replace-objects', '-C', repo, ...args])
  const text = (...args) => git(...args).toString().trim()
  function snapshot(sha) {
    assert.match(sha, /^[a-f0-9]{40}$/)
    assert.equal(text('cat-file', '-t', sha), 'commit')
    const read = path => {
      const entry = text('ls-tree', sha, '--', path)
      assert.ok(entry.startsWith('100644 blob ') && entry.endsWith('\t' + path), path)
      return git('cat-file', 'blob', sha + ':' + path)
    }
    for (const p of [...protectedPaths, grant]) assert.deepEqual(read(p), trusted(p), p)
    const raw = read('roadmap.json')
    const d = JSON.parse(raw)
    assert.deepEqual(raw, Buffer.from(JSON.stringify(d, null, 2) + '\n'), 'noncanonical roadmap')
    checkOffline(d, read)
    return { d, s: story(d), read }
  }
  for (const sha of [base, reviewed, head]) assert.match(sha, /^[a-f0-9]{40}$/)
  assert.notEqual(base, reviewed)
  git('merge-base', '--is-ancestor', base, reviewed)
  assert.equal(text('rev-list', '--merges', base + '..' + reviewed), '')
  assert.equal(text('show', '-s', '--format=%P', head), reviewed, 'expected bookkeeping only')
  const before = snapshot(base), proposal = snapshot(reviewed), final = snapshot(head)
  assert.equal(before.s.status, 'backlog')
  assert.equal(proposal.s.status, 'revisao')
  assert.equal(final.s.status, 'concluida')
  assert.equal(final.s.execution.outcome.commit, reviewed)
  const changes = (a, b) => text('diff-tree', '--no-renames', '--name-only', '-r', a, b).split('\n')
  const bookkeeping = ['BACKLOG.md', 'roadmap.json']
  assert.equal(text('ls-tree', base, '--', report), '')
  assert.ok(changes(base, reviewed).every(p => [...bookkeeping, report].includes(p)))
  assert.ok(changes(reviewed, head).every(p => bookkeeping.includes(p)))
  assert.deepEqual(proposal.read(report), final.read(report))
  const rest = ({ updatedAt, stories, ...fields }) => ({ ...fields, stories: stories.filter(x => x.id !== 'TR-2') })
  assert.deepEqual(rest(before.d), rest(proposal.d))
  assert.deepEqual(rest(before.d), rest(final.d))
  return offline
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.equal(process.argv.length, 6, 'expected repository, base, head, reviewed')
  console.log(JSON.stringify(checkTransition(...process.argv.slice(2))))
}

// TR-54. Bind the sole additional observation and the paired, offline experiment.
const journeyRevision = '7313e9aaf5a61e68c87d8e9b58f10e7a73f17cc0'
const exercise = ['test/fixtures/hybrid.mjs', 'docs/research/hybrid-validation.md']
const sources = ['examples/turn-receipt.json', 'src/turn-ledger.mjs', 'src/gateway-policy.mjs',
  'src/local-bridge.mjs', 'src/adapters/manual-conversation.mjs']
const byId = (doc, id) => doc.stories.find(s => s.id === id)
const journey = d => byId(d, 'TR-9')
const models = read => digest(sources.map(p => [p, hash(read(p))]))

export function hybridManifest(s, read) {
  const spec = 'docs/specs/TR-9.md', test = 'test/hybrid-journey.test.mjs'
  return {
    schema: 'contract.v1', repository, story: 'TR-9', revision: journeyRevision,
    policy: digest(protectedPaths.filter(p => p !== hybridGrant).map(p => [p, hash(read(p))])),
    ...s.contract, spec: { path: spec, bytes: read(spec) },
    tests: [{ id: 'journey', path: test, bytes: read(test) }]
  }
}

function hybridKeys(d, read) {
  const s = journey(d), { status, admission, execution } = s
  const bytes = trusted(hybridGrant), r = JSON.parse(bytes), m = hybridManifest(s, read)
  assert.deepEqual(read(hybridGrant), bytes, 'comparison grant changed')
  assert.deepEqual(s.refinement.missing, status === 'backlog' ? ['Separate delivery-only Core #193 observation and isolated hybrid admission for TR-9.'] : [])
  assert.equal(s.assignment, undefined)
  assert.deepEqual(r, {
    schema: 'remote-admission.v1', id: 'TR-54.TR-9.offline.1', repository,
    revision: journeyRevision, story: 'TR-9', use: 'offline-comparison', observation: benchmark,
    inputs: digest(approved(s)), key: admissionKey(approved(s), benchmark.commit),
    policy: m.policy, spec: hash(m.spec.bytes), test: hash(m.tests[0].bytes),
    sources: models(trusted), coreContract: r.coreContract
  }, 'comparison admission drift')
  assert.match(r.coreContract, /^[0-9a-f]{64}$/)
  if (status === 'backlog') {
    assert.equal(admission, undefined)
    if (execution) assert.equal(execution.scope, 'refinement-only')
    return []
  }
  assert.equal(byId(d, 'TR-54')?.status, 'concluida')
  assert.ok(['revisao', 'concluida'].includes(status))
  assert.equal(admission, r.id)
  assert.equal(models(read), r.sources)
  for (const p of exercise) assert.ok(read(p).toString().trim(), 'empty delivery ' + p)
  if (status === 'revisao') assert.equal(execution, undefined)
  else {
    assert.equal(execution.scope, r.use)
    const o = execution.outcome
    assert.equal(o.schema, 'outcome.v1')
    assert.equal(o.taskId, s.id)
    assert.match(o.commit, /^(?!0{40}$)[a-f0-9]{40}$/)
    assert.equal(o.corrected.testsPassed, true)
    assert.equal(o.corrected.openFindings, 0)
  }
  return [r.key]
}

// Run only from the approved admission checkout. Never execute delivery code.
export function checkHybridTransition(repo, base, head, reviewed) {
  const git = (...args) => execFileSync('git', ['--no-replace-objects', '-C', repo, ...args])
  const text = (...args) => git(...args).toString().trim()
  for (const sha of [base, reviewed, head]) {
    assert.match(sha, /^[a-f0-9]{40}$/)
    assert.equal(text('cat-file', '-t', sha), 'commit')
  }
  const books = ['roadmap.json', 'BACKLOG.md']
  for (const [a, b] of [[base, reviewed], [reviewed, head]]) {
    assert.equal(text('show', '-s', '--format=%P', b), a)
    const paths = git('diff-tree', '--no-renames', '--name-only', '-z', '-r', a, b)
    const allowed = a === base ? [...books, ...exercise] : books
    for (const p of paths.toString().split('\0').filter(Boolean)) assert.ok(allowed.includes(p), p)
  }
  for (const p of exercise) assert.equal(text('ls-tree', base, '--', p), '')
  function snapshot(sha, status) {
    const entries = new Map()
    for (const row of git('ls-tree', '-rz', sha).toString().split('\0')) {
      const m = /^100644 blob ([a-f0-9]{40})\t(.+)$/.exec(row)
      if (m) entries.set(m[2], m[1])
    }
    const cache = new Map()
    const read = p => {
      assert.ok(entries.has(p), 'missing regular file ' + p)
      if (!cache.has(p)) cache.set(p, git('cat-file', 'blob', entries.get(p)))
      return cache.get(p)
    }
    for (const p of [...protectedPaths, ...sources]) assert.deepEqual(read(p), trusted(p), p)
    const raw = read('roadmap.json'), d = JSON.parse(raw)
    assert.deepEqual(raw, Buffer.from(JSON.stringify(d, null, 2) + '\n'))
    assert.equal(byId(d, 'TR-54').status, 'concluida')
    assert.equal(journey(d).status, status)
    checkOffline(d, read)
    return d
  }
  const b = snapshot(base, 'backlog'), r = snapshot(reviewed, 'revisao'), f = snapshot(head, 'concluida')
  const others = ({ updatedAt, stories, ...d }) => ({ ...d, stories: stories.map(s => s.id === 'TR-9' ? null : s) })
  assert.deepEqual(others(b), others(r))
  assert.deepEqual(others(b), others(f))
  assert.equal(journey(f).execution.outcome.commit, reviewed)
  assert.notEqual(journey(b).execution?.outcome?.commit, reviewed)
  return offline
}
