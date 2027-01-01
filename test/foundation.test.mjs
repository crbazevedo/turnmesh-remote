import './hybrid-journey.test.mjs'
import './mobile-admission.test.mjs'
import './mobile-view.test.mjs'
import './documentation.test.mjs'
import './authority-docs.test.mjs'
import './hygiene.test.mjs'
import './ledger-admission.test.mjs'
import './remote-turn.test.mjs'
import './turn-admission.test.mjs'
import { checkOffline } from '../tools/admission.mjs'
import './core-boundary.test.mjs'
import './admission.test.mjs'
import './prerequisites.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'

const core = process.env.CORE_DIR
const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const reference = 'd465a071567fae86f64e1f72f5c44b61b3ab6d28'
const docs = ['README.md', 'AGENTS.md', 'EDITORIAL.md', 'docs/vision.md',
  'docs/architecture.md', 'docs/claims.md', 'docs/specs/TR-1.md']
const roadmap = () => JSON.parse(read('roadmap.json'))
const ledger = roadmap().stories.find(s => s.id === 'TR-4')
if (ledger.status === 'backlog') {
  assert.equal(existsSync(new URL('src/turn-ledger.mjs', root)), false, 'premature ledger delivery')
} else {
  await import('./turn-ledger.test.mjs')
}
const gateway = roadmap().stories.find(s => s.id === 'TR-5')
if (gateway.status === 'backlog') {
  assert.equal(existsSync(new URL('src/gateway-policy.mjs', root)), false, 'premature gateway delivery')
} else {
  await import('./gateway-policy.test.mjs')
}
const bridge = roadmap().stories.find(s => s.id === 'TR-6')
if (bridge.status === 'backlog') {
  assert.equal(existsSync(new URL('src/local-bridge.mjs', root)), false, 'premature bridge delivery')
} else {
  await import('./local-bridge.test.mjs')
}
const adapter = roadmap().stories.find(s => s.id === 'TR-7')
if (adapter.status === 'backlog') {
  assert.equal(existsSync(new URL('src/adapters/manual-conversation.mjs', root)), false, 'premature adapter delivery')
} else {
  await import('./remote-adapter.test.mjs')
}
const requireText = (path, terms) => {
  const content = read(path).toLowerCase()
  for (const term of terms) assert.ok(content.includes(term.toLowerCase()), path + ': ' + term)
}

test('T1: product guide has explicit offline status, goals, non-goals and adoption modes', () => {
  requireText('README.md', ['manual exercise', 'offline models', 'optional', 'docs/vision.md', 'project owner', 'no deployed gateway'])
  requireText('docs/vision.md', ['## Goals', '## Non-goals', 'Local only', 'Remote only',
    'Hybrid', 'hypothesis', 'measured', 'subscription'])
})
test('T2: design states boundaries and limits, not implemented guarantees', () => {
  requireText('docs/architecture.md', ['proposal', 'single acceptance authority',
    'operation ID', 'attempt epoch', 'compare-and-swap', 'partition', 'quarantine',
    'human approval', 'not a lock', 'no runtime', 'versioned', reference])
  requireText('docs/claims.md', ['implemented in core', 'manual exercise', 'offline model', 'proposal', 'unknown', 'core', reference])
})
test('T3: policy and editorial links resolve in the project guides', () => {
  requireText('AGENTS.md', ['cli first', 'never fabricate telemetry', 'independent review',
    'no live lease', 'draft', 'human approval'])
  requireText('EDITORIAL.md', ['concrete scene', 'us english', 'no hype',
    'fact, hypothesis and limit', 'executable'])
  for (const path of docs) {
    for (const [, target] of read(path).matchAll(/\]\(([^)]+)\)/g)) {
      const link = target.split('#')[0]
      if (link && !/^[a-z]+:/i.test(link))
        assert.ok(existsSync(new URL(link, new URL(path, root))), path + ': ' + target)
    }
  }
})
function checkIntake(doc) {
  for (const s of doc.stories) {
    assert.match(s.id, /^TR-\d+$/)
    assert.equal(s.evidence, 'https://github.com/crbazevedo/turnmesh-remote/issues/' + s.id.slice(3))
    assert.ok(['S', 'M'].includes(s.effort))
    if (s.id !== 'TR-1') assert.equal(typeof s.refinement?.pending, 'boolean')
    if (s.refinement?.pending) {
      assert.ok(['backlog', 'bloqueada'].includes(s.status), s.id + ' premature admission')
      assert.equal(s.assignment, undefined)
      assert.equal(s.execution?.outcome, undefined)
      assert.ok(s.refinement.plannedTests.length)
      assert.ok(s.refinement.missing.length)
      assert.ok(s.contract.writeScope.includes(s.refinement.plannedSpec))
      assert.ok(s.refinement.plannedTests.every(p => s.contract.writeScope.includes(p)))
      assert.ok(s.externalDep?.statusUrl)
      assert.ok(s.externalPrerequisites?.length)
    }
  }
}
test('T4: pinned Core validates contracts and exact backlog; negative readiness and DAG cases', async () => {
  assert.ok(core, 'Set CORE_DIR to the pinned Core checkout')
  assert.equal(execFileSync('git', ['-C', core, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), reference)
  const { validateRoadmap, renderBacklogMarkdown } = await import(pathToFileURL(resolve(core, 'src/roadmap.mjs')))
  const { admitTask } = await import(pathToFileURL(resolve(core, 'src/contract.mjs')))
  const doc = roadmap()
  assert.equal(validateRoadmap(doc).ok, true, JSON.stringify(validateRoadmap(doc).errors))
  assert.equal(renderBacklogMarkdown(doc), read('BACKLOG.md'))
  for (let n = 1; n <= 9; n++) assert.equal(doc.stories.filter(s => s.id === 'TR-' + n).length, 1)
  checkIntake(doc)
  checkOffline(doc, path => readFileSync(new URL(path, root)))
  for (const s of doc.stories) assert.equal(admitTask({ ...s.contract, taskId: s.id }).action, 'admit', s.id)
  const bad = structuredClone(doc)
  bad.stories.find(s => s.id === 'TR-2').dependsOn.push('TR-unknown')
  assert.equal(validateRoadmap(bad).ok, false)
  const cycle = structuredClone(doc)
  cycle.stories.find(s => s.id === 'TR-1').dependsOn.push('TR-2')
  assert.equal(validateRoadmap(cycle).ok, false)
  const early = structuredClone(doc)
  const pending = early.stories.find(s => s.refinement?.pending)
  if (pending) { pending.status = 'pronta'; assert.throws(() => checkIntake(early), /premature admission/) }
})
