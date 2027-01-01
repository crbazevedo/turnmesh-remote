// Offline TR-4 only. The coordinator loads this module from the accepted base.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { admissionKey } from './prerequisites.mjs'
import { protectedPaths, checkOffline } from './admission.mjs'

const grant = 'tools/admissions/TR-4.json'
const spec = 'docs/specs/TR-4.md'
const test = 'test/turn-ledger.test.mjs'
const delivery = ['src/turn-ledger.mjs']
const repository = 'crbazevedo/turnmesh-remote'
const revision = '5a9682e3437ba479ee6b8201c35adfe557a6ae5d'
const observation = '2a6d8422703a6d7df01fbaa524b5fff0b197ad71'
const trusted = path => readFileSync(new URL('../' + path, import.meta.url))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const digest = value => hash(JSON.stringify(value))
const story = (d, id = 'TR-4') => d.stories.find(s => s.id === id)
const full = /^[a-f0-9]{40}$/

export function ledgerManifest(s, read) {
  return {
    schema: 'contract.v1', repository, story: 'TR-4', revision,
    policy: digest(protectedPaths.map(p => [p, hash(read(p))])),
    ...s.contract,
    spec: { path: spec, bytes: read(spec) },
    tests: [{ id: 'ledger', path: test, bytes: read(test) }]
  }
}

function receipt(s, read) {
  const bytes = trusted(grant)
  assert.deepEqual(read(grant), bytes, 'changed admission record')
  // Preserve the TR-4 receipt. TR-30 binds the successor controls separately.
  assert.equal(hash(bytes), 'dbb69365206aac75ba605f5d63582c94a2cc1a2d882b650219bd00835bae9e84')
  const r = JSON.parse(bytes)
  const gap = 'Separate offline ledger admission and conflict check for TR-4. Earlier receipts do not apply.'
  assert.deepEqual(s.refinement.missing, s.status === 'backlog' ? [gap] : [], 'unexpected admission gap')
  const { status, admission, execution, ...rest } = s
  const inputs = { ...rest, refinement: { ...s.refinement, missing: [] } }
  const m = ledgerManifest(s, read)
  assert.deepEqual(r, {
    schema: 'remote-admission.v1', id: 'TR-26.TR-4.offline.1', repository, revision,
    story: 'TR-4', use: 'offline-ledger', observation,
    inputs: digest(inputs), key: admissionKey(inputs, observation),
    policy: '2f182f20aea6ed88213f672c65f4b2ce5e7864c0303f32286b85a5e9f0253be4',
    spec: hash(m.spec.bytes), test: hash(m.tests[0].bytes),
    coreContract: r.coreContract
  }, 'ledger admission drift')
  // The coordinator compares this to contractDigest from the isolated observation.
  assert.match(r.coreContract, /^[a-f0-9]{64}$/)
  return r
}

function completion(e) {
  assert.equal(e.scope, 'offline-ledger')
  const { outcome: o } = e
  assert.equal(o.schema, 'outcome.v1')
  assert.equal(o.taskId, 'TR-4')
  assert.match(o.commit, full)
  assert.notEqual(o.commit, '0'.repeat(40))
  assert.equal(o.corrected.testsPassed, true)
  assert.equal(o.corrected.openFindings, 0)
}

export function ledgerKeys(d, read) {
  const s = story(d)
  const r = receipt(s, read)
  if (s.status === 'backlog') {
    assert.equal(s.admission, undefined)
    if (s.execution) assert.equal(s.execution.scope, 'refinement-only')
    return []
  }
  for (const id of ['TR-2', 'TR-3', 'TR-26']) assert.equal(story(d, id)?.status, 'concluida')
  assert.ok(['revisao', 'concluida'].includes(s.status))
  assert.equal(s.admission, r.id)
  assert.deepEqual(s.refinement.missing, [])
  for (const p of delivery) assert.ok(read(p).toString().trim(), 'empty delivery: ' + p)
  if (s.status === 'revisao') assert.equal(s.execution, undefined)
  else completion(s.execution)
  return [r.key]
}

// Check Git objects without evaluating candidate code. The caller independently
// verifies the repository, main, review, candidate SHA and CI.
export function checkLedgerTransition(repo, base, head, reviewed) {
  const git = (...args) => execFileSync('git', ['--no-replace-objects', '-C', repo, ...args])
  const text = (...args) => git(...args).toString().trim()
  function snapshot(sha, status) {
    const read = path => {
      const entry = text('ls-tree', sha, '--', path)
      assert.ok(entry.startsWith('100644 blob ') && entry.endsWith('\t' + path), path)
      return git('cat-file', 'blob', sha + ':' + path)
    }
    for (const p of [...protectedPaths, grant, 'tools/admissions/TR-2.json', 'tools/admissions/TR-3.json'])
      assert.deepEqual(read(p), trusted(p), p)
    const raw = read('roadmap.json')
    const d = JSON.parse(raw)
    assert.deepEqual(raw, Buffer.from(JSON.stringify(d, null, 2) + '\n'), 'noncanonical roadmap')
    assert.equal(story(d, 'TR-26')?.status, 'concluida')
    assert.equal(story(d, 'TR-2')?.status, 'concluida')
    assert.equal(story(d, 'TR-3')?.status, 'concluida')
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
    ...fields, stories: stories.map(s => s.id === 'TR-4' ? null : s)
  })
  assert.deepEqual(rest(before.d), rest(proposal.d))
  assert.deepEqual(rest(before.d), rest(final.d))
  return { liveAuthorized: false }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.equal(process.argv.length, 6, 'expected repository, base, head and reviewed')
  console.log(JSON.stringify(checkLedgerTransition(...process.argv.slice(2))))
}
