// TR-35. Use the accepted base for the trusted transition, never a proposed checkout.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { admissionKey } from './prerequisites.mjs'
import { protectedPaths } from './admission.mjs'
import { checkBridgeTransition } from './gateway-admission.mjs'

export { checkBridgeTransition }
const grant = 'tools/admissions/TR-6.json'
const spec = 'docs/specs/TR-6.md'
const test = 'test/local-bridge.test.mjs'
const repository = 'crbazevedo/turnmesh-remote'
const revision = 'cbbbc1078735780410eb2fd74e799bef1be34783'
const observation = '2a6d8422703a6d7df01fbaa524b5fff0b197ad71'
const gap = 'Separate offline bridge admission and conflict check for TR-6. Earlier grants do not apply.'
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const digest = value => hash(JSON.stringify(value))

export function bridgeManifest(s, read) {
  return {
    schema: 'contract.v1', repository, story: 'TR-6', revision,
    policy: digest(protectedPaths.map(p => [p, hash(read(p))])),
    ...s.contract,
    spec: { path: spec, bytes: read(spec) },
    tests: [{ id: 'bridge', path: test, bytes: read(test) }]
  }
}

export function bridgeKeys(d, read) {
  const story = id => d.stories.find(s => s.id === id)
  const s = story('TR-6')
  const bytes = readFileSync(new URL('../' + grant, import.meta.url))
  assert.deepEqual(read(grant), bytes, 'bridge grant changed')
  // Preserve the historical grant. TR-41 binds the current policy.
  assert.equal(hash(bytes), 'b8f2a5b95843d5de64850bdc93f67b4160917866c7b60cfbfaf9ce563ed937e7')
  const r = JSON.parse(bytes)
  const { status, admission, execution, ...rest } = s
  assert.deepEqual(s.refinement.missing, status === 'backlog' ? [gap] : [], 'bridge admission gap')
  const inputs = { ...rest, refinement: { ...s.refinement, missing: [] } }
  const m = bridgeManifest(s, read)
  assert.deepEqual(r, {
    schema: 'remote-admission.v1', id: 'TR-35.TR-6.offline.1', repository, revision,
    story: 'TR-6', use: 'offline-bridge', observation,
    inputs: digest(inputs), key: admissionKey(inputs, observation),
    policy: '20100bc0015582d23e5f746a7d373fe9168701f00b61291414dee415d2346d89',
    spec: hash(m.spec.bytes), test: hash(m.tests[0].bytes),
    coreContract: r.coreContract
  }, 'bridge admission drift')
  // Compare the contract to the isolated Core observation before landing.
  assert.match(r.coreContract, /^[a-f0-9]{64}$/)
  if (status === 'backlog') {
    assert.equal(admission, undefined)
    if (execution) assert.equal(execution.scope, 'refinement-only')
    return []
  }
  for (const id of ['TR-4', 'TR-5', 'TR-30', 'TR-35']) assert.equal(story(id)?.status, 'concluida')
  assert.ok(['revisao', 'concluida'].includes(status))
  assert.equal(admission, r.id)
  assert.ok(read('src/local-bridge.mjs').toString().trim(), 'missing bridge')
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.equal(process.argv.length, 6, 'expected repository, base, head and reviewed')
  console.log(JSON.stringify(checkBridgeTransition(...process.argv.slice(2))))
}
