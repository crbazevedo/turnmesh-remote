// Remote #13. Offline evidence and planning only. Keep these reviewable inputs
// outside roadmap bookkeeping. Refresh them together using docs/specs/TR-13.md.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

const repository = 'crbazevedo/turnmesh'
const core = 'https://github.com/' + repository
const pin = 'd465a071567fae86f64e1f72f5c44b61b3ab6d28'
const observation = {
  commit: '2a6d8422703a6d7df01fbaa524b5fff0b197ad71',
  roadmapBlob: '2519be2ee83133993fccd9008e3a610ee3a338e2',
  scope: 'delivery-only'
}

// Core issue -> reviewed squash commit at the observation. A closed issue or
// green PR alone is insufficient. No entry implies no accepted delivery here.
const merges = new Map([
  [185, '5d7feebe1fdc463721437101d49b81afc2009858'],
  [186, '7a4da9851a9d98ccd4dfcb77b76f269ec90ecba5'],
  [188, '6adce3cccce8faf7032595a9a58e2438a72d0efe'],
  [189, 'aadcd43edb3edab3fbaad39a954b233e25ca502f'],
  [190, '9e2deed295381bc9b4e2a8ebec3f8433e7917d16'],
  [191, '64f601d9cda398ff79c83f0e14d11f454ea49c99'],
  [201, 'ccbc15bc6e32e1d2539dceb26707c67f23a93046'],
  [202, '4ee1494fec37641daf15fb0deef7dee4688299bf'],
  [205, '784d0a85224e86881a377968ad516c26a2998b91'],
  [206, '0239c6b5d12751251bd3eab8e2d9709f3812b1cf'],
  [207, '0e0a8770b74c02f3238bf91b756d174839ea2ce4']
])

// TR-54 adds one verified receipt. Earlier edges retain their original observation.
export const benchmark = Object.freeze({
  commit: '2b513bd970ea239a20a8ee632b783f6bd56f5918',
  roadmapBlob: 'bc38ff4a845bffbe42fd6d5c54b8e38770007451',
  scope: 'TMR-193-delivery-only'
})
const delivery = (id, issue) => id === 'TR-9' && issue === 193 ? benchmark.commit : merges.get(issue)

const rules = {
  'TR-2': { local: [1], design: [185, 190, 206], implementation: [205] },
  'TR-3': { local: [2], design: [185], implementation: [205, 206] },
  'TR-4': { local: [2, 3], design: [188, 190], implementation: [186, 201, 202, 207] },
  'TR-5': { local: [4], design: [206], implementation: [205, 207], live: [208] },
  'TR-6': { local: [4, 5], design: [190, 191], implementation: [201, 202, 207], live: [192, 210] },
  'TR-7': { local: [3, 5], design: [189, 206], implementation: [191, 207] },
  'TR-8': { local: [5], design: [206], advisory: [193] },
  'TR-9': { local: [3, 6, 7, 8], design: [188, 190, 206], implementation: [191, 193, 201, 202, 205, 207],
    live: [192, 208, 209, 210, 211] }
}

const stages = ['design', 'implementation', 'live']
const byNumber = (a, b) => a - b

function inventory(story) {
  const id = story.id, edges = story.externalPrerequisites
  assert.ok(Object.hasOwn(rules, id) && Array.isArray(edges), id + ' inventory')
  const rule = rules[id]
  const expected = new Map()
  for (const role of [...stages, 'advisory'])
    for (const n of rule[role] ?? []) expected.set(n, role)
  assert.deepEqual(edges.map(e => e.issue).sort(byNumber), [...expected.keys()].sort(byNumber), id + ' inventory')
  for (const e of edges) {
    const label = id + ' Core #' + e.issue
    assert.equal(e.relationship, expected.get(e.issue), label + ' stage')
    assert.equal(e.repository, repository, label + ' repository')
    assert.equal(e.url, core + '/issues/' + e.issue, label + ' tracking URL')
    assert.ok(['pending', 'delivered'].includes(e.status), label + ' status')
    const keys = ['issue', 'relationship', 'repository', 'status', 'url']
    if (e.status === 'delivered') {
      assert.ok(delivery(id, e.issue), label + ' unverified delivery')
      assert.equal(e.evidence, core + '/commit/' + delivery(id, e.issue), label + ' evidence')
      keys.push('evidence')
    }
    assert.deepEqual(Object.keys(e).sort(), keys.sort(), label + ' evidence or unexpected field')
  }
  return edges
}

// Evaluate the external dimension alone, including hypothetical withdrawals.
// Only checkPrerequisites validates the captured snapshot and admission together.
export function assessStage(story, stage) {
  assert.ok(stages.includes(stage), 'unknown stage')
  const required = stages.slice(0, stages.indexOf(stage) + 1)
  const missing = inventory(story).filter(e => required.includes(e.relationship) && e.status !== 'delivered')
    .map(e => e.issue).sort(byNumber)
  return { missing, liveAuthorized: false }
}

export function admissionKey(story, revision) {
  const { id, priority, contract, dependsOn, refinement, externalDep, externalPrerequisites } = story
  const inputs = [repository + '-remote', id, priority, contract, dependsOn, refinement,
    externalDep, externalPrerequisites, pin, revision]
  return createHash('sha256').update(JSON.stringify(inputs)).digest('hex')
}

// The caller supplies separately reviewed receipts. Default to an empty set.
// Never read them from the candidate roadmap. Tests pass a disposable Set.
export function checkPrerequisites(doc, admissions = new Set()) {
  assert.equal(doc.coreReference.repository, repository)
  assert.equal(doc.coreReference.commit, pin, 'historical pin')
  assert.deepEqual(doc.coreObservation, observation, 'Core observation')
  const stories = new Map(doc.stories.map(s => [s.id, s]))
  assert.equal(stories.size, doc.stories.length, 'duplicate story')
  for (const s of stories.values()) {
    if (!Object.hasOwn(rules, s.id))
      assert.ok(!Object.hasOwn(s, 'externalPrerequisites') && !Object.hasOwn(s, 'externalDep'), s.id + ' unclassified')
  }
  const requiredAdmissions = []
  for (const [id, rule] of Object.entries(rules)) {
    const s = stories.get(id)
    assert.ok(s, id + ' missing')
    assert.deepEqual(s.dependsOn, rule.local.map(n => 'TR-' + n), id + ' local dependencies')
    assert.ok(s.dependsOn.every(k => stories.has(k)), id + ' missing local story')
    assert.equal(s.externalDep.kind, 'core_compatibility')
    assert.equal(s.externalDep.statusUrl, core + '/blob/main/roadmap.json', id + ' moving source')
    assert.equal(s.externalDep.stage, 'implementation', id + ' ready stage')
    if (id === 'TR-9') assert.deepEqual(s.benchmarkObservation, benchmark, 'benchmark observation')
    const { missing } = assessStage(s, s.externalDep.stage)
    for (const e of s.externalPrerequisites)
      assert.equal(e.status, delivery(id, e.issue) ? 'delivered' : 'pending', id + ' snapshot #' + e.issue)
    const r = s.refinement
    assert.equal(typeof r.pending, 'boolean', id + ' refinement flag')
    if (['backlog', 'bloqueada', 'arquivada'].includes(s.status)) {
      assert.equal(s.assignment, undefined, id + ' assignment before readiness')
      continue
    }
    assert.ok(['pronta', 'em_curso', 'aguardando_externo', 'revisao', 'concluida'].includes(s.status), id + ' status')
    assert.deepEqual(missing, [], id + ' unmet Core prerequisites')
    assert.ok(s.dependsOn.every(k => stories.get(k).status === 'concluida'), id + ' incomplete predecessor')
    assert.ok(!r.pending && Array.isArray(r.missing) && !r.missing.length, id + ' incomplete refinement')
    assert.ok(r.spec === r.plannedSpec && s.contract.writeScope.includes(r.spec), id + ' refinement spec')
    assert.ok(Array.isArray(r.tests) && r.tests.length && r.tests.every(p => s.contract.writeScope.includes(p)),
      id + ' refinement tests')
    assert.deepEqual(r.tests, r.plannedTests, id + ' required tests')
    requiredAdmissions.push(s)
  }
  for (const s of requiredAdmissions)
    assert.ok(admissions.has(admissionKey(s, s.id === 'TR-9' ? benchmark.commit : observation.commit)), s.id + ' missing admission')
}
