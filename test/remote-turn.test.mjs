import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL('../' + path, import.meta.url))
const story = JSON.parse(read('roadmap.json')).stories.find(s => s.id === 'TR-3')
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n')
const project = 'crbazevedo/turnmesh-remote'
const sha = /^[a-f0-9]{40}$/
const positive = n => Number.isSafeInteger(n) && n > 0
const token = x => typeof x === 'string' && /^[A-Za-z0-9._-]+$/.test(x)
const scope = ['docs/remote-turn.md', 'examples/turn-receipt.json']

// Test oracle. In a manual run the coordinator reads the registry, Git objects,
// review and job independently. Neither party can supply the other's evidence.
function witness() {
  return {
    project, task: 'TR-3', contract: { revision: 'a'.repeat(40), digest: 'b'.repeat(64) },
    base: 'c'.repeat(40), intent: 'fixture-01', attempt: 1, scope: [...scope],
    author: 'author-A', reviewer: 'reviewer-B', candidate: 'd'.repeat(40),
    draft: 101, review: 202, verify: 303
  }
}

function propose(w) {
  const { project, task, contract, base, intent, attempt, scope, author } = w
  return { schema: 'remote-proposal.v1', project, task, contract, base, intent, attempt, scope, author }
}

function report(proposal, w) {
  const { candidate, reviewer } = w
  return {
    schema: 'remote-receipt.v1', proposal, candidate,
    evidence: [
      { kind: 'draft', id: w.draft, candidate },
      { kind: 'review', id: w.review, candidate, reviewer, event: 'COMMENTED', openFindings: 0 },
      { kind: 'verify', id: w.verify, candidate, conclusion: 'success' }
    ],
    nextGate: 'record-outcome', landGate: 'missing-outcome', reconciliation: 'pending',
    quota: null, mergeAuthorized: false, liveAuthorized: false
  }
}

function recover(bytes, w) {
  assert.ok(Buffer.isBuffer(bytes))
  const r = JSON.parse(bytes.toString())
  assert.deepEqual(bytes, encode(r))
  assert.equal(w.project, project)
  assert.equal(w.task, 'TR-3')
  assert.deepEqual(w.scope, scope)
  assert.ok(token(w.intent) && positive(w.attempt))
  assert.ok(token(w.author) && token(w.reviewer) && w.author !== w.reviewer)
  for (const ref of [w.contract.revision, w.base, w.candidate]) {
    assert.match(ref, sha)
    assert.notEqual(ref, '0'.repeat(40))
  }
  assert.notEqual(w.base, w.candidate)
  assert.match(w.contract.digest, /^[a-f0-9]{64}$/)
  assert.deepEqual(Object.keys(w.contract).sort(), ['digest', 'revision'])
  const ids = [w.draft, w.review, w.verify]
  assert.ok(ids.every(positive) && new Set(ids).size === 3)
  assert.deepEqual(r, report(propose(w), w))
  return { nextGate: r.nextGate, mergeAuthorized: false, liveAuthorized: false }
}

const fixture = () => report(propose(witness()), witness())
const success = { nextGate: 'record-outcome', mergeAuthorized: false, liveAuthorized: false }

test('C1 versioned proposal, approved obligations and receipt', () => {
  assert.equal(story.refinement.spec, 'docs/specs/TR-3.md')
  assert.deepEqual(story.refinement.tests, ['test/remote-turn.test.mjs'])
  assert.deepEqual(story.contract.doneCriteria.map(x => x.id), ['C1', 'C2', 'C3', 'C4'])
  assert.deepEqual(new Set(story.contract.writeScope), new Set([...scope, story.refinement.spec, ...story.refinement.tests]))
  assert.deepEqual(recover(encode(fixture()), witness()), success)
  if (['revisao', 'concluida'].includes(story.status)) {
    assert.deepEqual(recover(read(scope[1]), witness()), success)
    assert.ok(read(scope[0]).toString().includes('record-outcome'))
  }
})

test('C2 author and separate reviewer report a verified draft only', () => {
  const draft = propose(witness())
  const reviewer = witness()
  assert.deepEqual(recover(encode(report(draft, reviewer)), witness()), success)
  const same = { ...reviewer, reviewer: draft.author }
  assert.throws(() => recover(encode(report(draft, same)), same))
})

test('C3 missing, stale, altered or duplicate evidence holds', () => {
  for (const mutate of [
    r => r.evidence.pop(), r => r.evidence.push(r.evidence[1]),
    r => r.evidence[1].id = r.evidence[0].id, r => r.evidence[2].candidate = r.proposal.base,
    r => r.evidence[1].openFindings++, r => r.evidence[1].event = 'APPROVED',
    r => r.evidence[2].conclusion = 'failure', r => r.proposal.attempt++,
    r => r.proposal.scope.push('other'), r => r.proposal.contract.digest = 'f'.repeat(64),
    r => r.proposal.project = 'other', r => r.schema += 'x', r => r.extra = true,
    r => r.nextGate = 'merge', r => r.quota = 0, r => r.landGate = 'success',
    r => r.reconciliation = 'done', r => r.liveAuthorized = true, r => r.mergeAuthorized = true
  ]) {
    const r = fixture()
    mutate(r)
    assert.throws(() => recover(encode(r), witness()))
  }
  const duplicate = encode(fixture()).toString().replace('{', '{"quota": 0,')
  assert.throws(() => recover(Buffer.from(duplicate), witness()))
})

test('C4 independent observation required even for a consistent receipt', () => {
  const bytes = encode(fixture())
  for (const patch of [{ intent: 'different' }, { candidate: 'f'.repeat(40) },
    { review: undefined }, { review: 303 }, { verify: 304 }, { reviewer: 'other' },
    { base: 'main' }, { attempt: 2 }, { task: 'TR-4' }])
    assert.throws(() => recover(bytes, { ...witness(), ...patch }))
  assert.throws(() => recover(bytes))
  assert.deepEqual(recover(bytes, witness()), success)
})
