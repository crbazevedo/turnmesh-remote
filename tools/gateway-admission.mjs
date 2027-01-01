// Run from the trusted admission base. No candidate modules are imported.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { admissionKey } from './prerequisites.mjs'
import { protectedPaths, checkOffline } from './admission.mjs'

const grant = 'tools/admissions/TR-5.json'
const spec = 'docs/specs/TR-5.md'
const test = 'test/gateway-policy.test.mjs'
const modulePath = 'src/gateway-policy.mjs'
const repository = 'crbazevedo/turnmesh-remote'
const revision = 'eb3c0ecc2f858265ef609149afb7657c34e5b20c'
const observation = '2a6d8422703a6d7df01fbaa524b5fff0b197ad71'
const gap = 'Separate offline policy admission and conflict check for TR-5. Earlier grants do not apply.'
const trusted = p => readFileSync(new URL('../' + p, import.meta.url))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const digest = value => hash(JSON.stringify(value))
const story = (d, id = 'TR-5') => d.stories.find(s => s.id === id)
const full = /^[0-9a-f]{40}$/

export function gatewayManifest(s, read) {
  return {
    schema: 'contract.v1', repository, story: 'TR-5', revision,
    policy: digest(protectedPaths.map(p => [p, hash(read(p))])),
    ...s.contract,
    spec: { path: spec, bytes: read(spec) },
    tests: [{ id: 'gateway', path: test, bytes: read(test) }]
  }
}

export function gatewayKeys(d, read) {
  const s = story(d)
  const bytes = trusted(grant)
  assert.deepEqual(read(grant), bytes, 'gateway grant changed')
  // Freeze the historical grant. TR-35 binds the successor controls.
  assert.equal(hash(bytes), '2c5a64fee1d595dcccb8e495ffcbbfa6cd439c07c2552f3632357546f1d37845')
  const r = JSON.parse(bytes)
  const { status, execution, admission, ...rest } = s
  assert.deepEqual(s.refinement.missing, status === 'backlog' ? [gap] : [], 'gateway admission gap')
  const inputs = { ...rest, refinement: { ...s.refinement, missing: [] } }
  const m = gatewayManifest(s, read)
  assert.deepEqual(r, {
    schema: 'remote-admission.v1', id: 'TR-30.TR-5.offline.1', repository, revision,
    story: 'TR-5', use: 'offline-gateway', observation,
    inputs: digest(inputs), key: admissionKey(inputs, observation),
    policy: '39edb89b8e6bca1f2a82d8dd8ffd2dd5f58f8d00cff3e41264526e71e1d6a991',
    spec: hash(m.spec.bytes), test: hash(m.tests[0].bytes),
    coreContract: r.coreContract
  }, 'gateway admission drift')
  // Compare with the isolated Core #205 contract digest before landing.
  assert.match(r.coreContract, /^[0-9a-f]{64}$/)
  if (status === 'backlog') {
    assert.equal(admission, undefined)
    if (execution) assert.equal(execution.scope, 'refinement-only')
    return []
  }
  for (const id of ['TR-4', 'TR-26', 'TR-30']) assert.equal(story(d, id)?.status, 'concluida')
  assert.ok(['revisao', 'concluida'].includes(status))
  assert.equal(admission, r.id)
  assert.ok(read(modulePath).toString().trim(), 'missing policy')
  if (status === 'revisao') assert.equal(execution, undefined)
  else {
    assert.equal(execution.scope, r.use)
    const o = execution.outcome
    assert.equal(o.schema, 'outcome.v1')
    assert.equal(o.taskId, s.id)
    assert.match(o.commit, full)
    assert.notEqual(o.commit, '0'.repeat(40))
    assert.equal(o.corrected.testsPassed, true)
    assert.equal(o.corrected.openFindings, 0)
  }
  return [r.key]
}

export function checkGatewayTransition(repo, base, head, reviewed) {
  return checkDelivery(repo, base, head, reviewed, 'TR-5', modulePath, grant)
}

export function checkBridgeTransition(repo, base, head, reviewed) {
  return checkDelivery(repo, base, head, reviewed, 'TR-6', 'src/local-bridge.mjs', 'tools/admissions/TR-6.json')
}

export function checkAdapterTransition(repo, base, head, reviewed) {
  return checkDelivery(repo, base, head, reviewed,
    'TR-7', 'src/adapters/manual-conversation.mjs', 'tools/admissions/TR-7.json')
}

export function checkMobileTransition(repo, base, head, reviewed) {
  return checkDelivery(repo, base, head, reviewed,
    'TR-8', 'panel/index.html', 'tools/admissions/TR-8.v2.json')
}

// Bind all entry points to fixed inputs. The candidate cannot choose the scope.
function checkDelivery(repo, base, head, reviewed, id, delivery, boundGrant) {
  const git = (...args) => execFileSync('git', ['--no-replace-objects', '-C', repo, ...args])
  const text = (...args) => git(...args).toString().trim()
  for (const sha of [base, reviewed, head]) {
    assert.match(sha, full)
    assert.equal(text('cat-file', '-t', sha), 'commit')
  }
  assert.equal(text('show', '-s', '--format=%P', reviewed), base, 'expected one delivery commit')
  assert.equal(text('show', '-s', '--format=%P', head), reviewed, 'expected one outcome commit')
  const books = ['roadmap.json', 'BACKLOG.md']
  function only(a, b, allowed) {
    const paths = git('diff-tree', '--no-renames', '--name-only', '-z', '-r', a, b)
    for (const p of paths.toString().split('\0').slice(0, -1)) assert.ok(allowed.includes(p), p)
  }
  const guides = id === 'TR-8' ? ['README.md', 'docs/architecture.md', 'docs/claims.md'] : []
  only(base, reviewed, [...books, delivery, ...guides])
  for (const path of guides) {
    assert.notEqual(text('rev-parse', base + ':' + path), text('rev-parse', reviewed + ':' + path), path)
  }
  only(reviewed, head, books)
  assert.equal(text('ls-tree', base, '--', delivery), '', 'premature delivery')

  function snapshot(sha, status) {
    const blobs = new Map()
    for (const entry of git('ls-tree', '-rz', sha).toString().split('\0')) {
      const match = /^100644 blob ([a-f0-9]{40})\t(.+)$/.exec(entry)
      if (match) blobs.set(match[2], match[1])
    }
    const cache = new Map()
    const read = p => {
      assert.ok(blobs.has(p), 'missing regular file ' + p)
      if (!cache.has(p)) cache.set(p, git('cat-file', 'blob', blobs.get(p)))
      return cache.get(p)
    }
    for (const p of [...protectedPaths, boundGrant]) assert.deepEqual(read(p), trusted(p), p)
    for (const path of guides) assert.ok(read(path).toString().trim(), path)
    if (id === 'TR-8')
      assert.deepEqual(read('examples/turn-receipt.json'), trusted('examples/turn-receipt.json'))
    const raw = read('roadmap.json'), d = JSON.parse(raw)
    assert.deepEqual(raw, Buffer.from(JSON.stringify(d, null, 2) + '\n'))
    for (const id of ['TR-2', 'TR-3', 'TR-4', 'TR-26', 'TR-30'])
      assert.equal(story(d, id)?.status, 'concluida')
    if (id === 'TR-6' || id === 'TR-7') {
      assert.equal(story(d, 'TR-5')?.status, 'concluida')
      assert.equal(story(d, 'TR-35')?.status, 'concluida')
    }
    if (id === 'TR-7') assert.equal(story(d, 'TR-41')?.status, 'concluida')
    if (id === 'TR-8') {
      for (const prior of ['TR-5', 'TR-6', 'TR-7', 'TR-14', 'TR-47', 'TR-50'])
        assert.equal(story(d, prior)?.status, 'concluida')
      if (status !== 'backlog') read(delivery)
    }
    assert.equal(story(d, id).status, status)
    checkOffline(d, read)
    return d
  }
  const before = snapshot(base, 'backlog')
  const proposal = snapshot(reviewed, 'revisao')
  const final = snapshot(head, 'concluida')
  assert.equal(story(final, id).execution.outcome.commit, reviewed)
  assert.notEqual(story(before, id).execution?.outcome?.commit, reviewed)
  const others = ({ updatedAt, stories, ...fields }) => ({
    ...fields, stories: stories.map(s => s.id === id ? null : s)
  })
  assert.deepEqual(others(before), others(proposal))
  assert.deepEqual(others(before), others(final))
  return { liveAuthorized: false }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.equal(process.argv.length, 6, 'expected repository, base, head and reviewed')
  console.log(JSON.stringify(checkGatewayTransition(...process.argv.slice(2))))
}
