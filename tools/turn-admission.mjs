// Offline TR-3 only. The coordinator loads this module from the accepted base.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { admissionKey } from './prerequisites.mjs'
import { protectedPaths, checkOffline } from './admission.mjs'

const grant = 'tools/admissions/TR-3.json'
const spec = 'docs/specs/TR-3.md'
const test = 'test/remote-turn.test.mjs'
const delivery = ['docs/remote-turn.md', 'examples/turn-receipt.json']
const repository = 'crbazevedo/turnmesh-remote'
const revision = '67c22002f8193af501f07ced928301f3e6fdd0fe'
const observation = '2a6d8422703a6d7df01fbaa524b5fff0b197ad71'
const trusted = path => readFileSync(new URL('../' + path, import.meta.url))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const digest = value => hash(JSON.stringify(value))
const story = (d, id = 'TR-3') => d.stories.find(s => s.id === id)
const full = /^[a-f0-9]{40}$/

export function turnManifest(s, read) {
  return {
    schema: 'contract.v1', repository, story: 'TR-3', revision,
    policy: digest(protectedPaths.map(p => [p, hash(read(p))])),
    ...s.contract,
    spec: { path: spec, bytes: read(spec) },
    tests: [{ id: 'turn', path: test, bytes: read(test) }]
  }
}

function receipt(s, read) {
  const bytes = trusted(grant)
  assert.deepEqual(read(grant), bytes, 'changed admission record')
  // TR-26 pins today's policy separately. Keep the accepted TR-3 grant immutable.
  assert.equal(hash(bytes), '7b223c9d677b42710b2a91f4554d2c6c86f265d81298310317693988b7c888d2')
  const r = JSON.parse(bytes)
  const gap = 'Separate offline admission and conflict check for TR-3. TR-2 admission cannot be reused.'
  assert.deepEqual(s.refinement.missing, s.status === 'backlog' ? [gap] : [], 'unexpected admission gap')
  const { status, admission, execution, ...rest } = s
  const inputs = { ...rest, refinement: { ...s.refinement, missing: [] } }
  const m = turnManifest(s, read)
  assert.deepEqual(r, {
    schema: 'remote-admission.v1', id: 'TR-22.TR-3.offline.1', repository, revision,
    story: 'TR-3', use: 'offline-turn', observation,
    inputs: digest(inputs), key: admissionKey(inputs, observation),
    policy: '0baacbd28157d5ea6da0229b69b0c14ff29f82b271ddfd53438ae4cf56a24b1b',
    spec: hash(m.spec.bytes), test: hash(m.tests[0].bytes),
    coreContract: r.coreContract
  }, 'turn admission drift')
  // The coordinator compares this to contractDigest from the isolated observation.
  assert.match(r.coreContract, /^[a-f0-9]{64}$/)
  return r
}

function completion(e) {
  assert.equal(e.scope, 'offline-turn')
  const { outcome: o, blind: b } = e
  assert.equal(o.schema, 'outcome.v1')
  assert.equal(o.taskId, 'TR-3')
  assert.match(o.commit, full)
  assert.notEqual(o.commit, '0'.repeat(40))
  assert.equal(o.corrected.testsPassed, true)
  assert.equal(o.corrected.openFindings, 0)
  assert.ok([b.challenge, b.response].every(n => Number.isSafeInteger(n) && n > 0))
  assert.ok(b.response > b.challenge)
  assert.match(b.commitment, /^[a-f0-9]{64}$/)
  assert.match(b.session, /^[A-Za-z0-9._-]+$/)
  assert.deepEqual(b, {
    candidate: o.commit, challenge: b.challenge, response: b.response,
    commitment: b.commitment, session: b.session, firstAttempt: true,
    passed: true, liveAuthorized: false
  })
}

export function turnKeys(d, read) {
  const s = story(d)
  const r = receipt(s, read)
  if (s.status === 'backlog') {
    assert.equal(s.admission, undefined)
    if (s.execution) assert.equal(s.execution.scope, 'refinement-only')
    return []
  }
  for (const id of ['TR-2', 'TR-22']) assert.equal(story(d, id)?.status, 'concluida')
  assert.ok(['revisao', 'concluida'].includes(s.status))
  assert.equal(s.admission, r.id)
  assert.deepEqual(s.refinement.missing, [])
  for (const p of delivery) assert.ok(read(p).toString().trim(), 'empty delivery: ' + p)
  if (s.status === 'revisao') assert.equal(s.execution, undefined)
  else completion(s.execution)
  return [r.key]
}

// Check Git objects without evaluating candidate code. The caller independently
// verifies the issue thread, blind session and review before supplying expected.
export function checkTurnTransition(repo, base, head, reviewed, expected) {
  const git = (...args) => execFileSync('git', ['--no-replace-objects', '-C', repo, ...args])
  const text = (...args) => git(...args).toString().trim()
  function snapshot(sha, status) {
    const read = path => {
      const entry = text('ls-tree', sha, '--', path)
      assert.ok(entry.startsWith('100644 blob ') && entry.endsWith('\t' + path), path)
      return git('cat-file', 'blob', sha + ':' + path)
    }
    for (const p of [...protectedPaths, grant, 'tools/admissions/TR-2.json'])
      assert.deepEqual(read(p), trusted(p), p)
    const raw = read('roadmap.json')
    const d = JSON.parse(raw)
    assert.deepEqual(raw, Buffer.from(JSON.stringify(d, null, 2) + '\n'), 'noncanonical roadmap')
    assert.equal(story(d, 'TR-22')?.status, 'concluida')
    assert.equal(story(d, 'TR-2')?.status, 'concluida')
    assert.equal(story(d).status, status)
    checkOffline(d, read)
    return { d, s: story(d), read }
  }
  for (const sha of [base, reviewed, head]) {
    assert.match(sha, full)
    assert.equal(text('cat-file', '-t', sha), 'commit')
  }
  assert.notEqual(base, reviewed)
  git('merge-base', '--is-ancestor', base, reviewed)
  assert.equal(text('rev-list', '--merges', base + '..' + reviewed), '')
  assert.equal(text('show', '-s', '--format=%P', head), reviewed, 'expected bookkeeping only')
  const before = snapshot(base, 'backlog')
  const proposal = snapshot(reviewed, 'revisao')
  const final = snapshot(head, 'concluida')
  assert.equal(final.s.execution.outcome.commit, reviewed)
  assert.notEqual(before.s.execution?.outcome?.commit, reviewed)
  assert.deepEqual(final.s.execution.blind, expected, 'external blind receipt')
  const bookkeeping = ['BACKLOG.md', 'roadmap.json']
  function only(a, b, allowed) {
    const paths = git('diff-tree', '--no-renames', '--name-only', '-z', '-r', a, b)
    for (const p of paths.toString().split('\0').slice(0, -1)) assert.ok(allowed.includes(p), p)
  }
  only(base, reviewed, [...bookkeeping, ...delivery])
  only(reviewed, head, bookkeeping)
  for (const p of delivery) {
    assert.equal(text('ls-tree', base, '--', p), '')
    assert.deepEqual(proposal.read(p), final.read(p))
  }
  const rest = ({ updatedAt, stories, ...fields }) => ({
    ...fields, stories: stories.map(s => s.id === 'TR-3' ? null : s)
  })
  assert.deepEqual(rest(before.d), rest(proposal.d))
  assert.deepEqual(rest(before.d), rest(final.d))
  return { liveAuthorized: false }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.equal(process.argv.length, 7, 'expected repository, base, head, reviewed and external evidence')
  const expected = JSON.parse(readFileSync(process.argv[6]))
  console.log(JSON.stringify(checkTurnTransition(...process.argv.slice(2, 6), expected)))
}
