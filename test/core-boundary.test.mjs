import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const read = file => readFileSync(new URL('../' + file, import.meta.url))
const doc = JSON.parse(read('roadmap.json'))
const story = doc.stories.find(s => s.id === 'TR-2')
const profile = {
  version: 'remote-core/v1', project: 'crbazevedo/turnmesh-remote',
  repository: 'crbazevedo/turnmesh', revision: 'd465a071567fae86f64e1f72f5c44b61b3ab6d28', use: 'fixture'
}

test('C1 pinned CLI reads disposable inputs only', t => {
  assert.ok(process.env.CORE_DIR, 'set CORE_DIR to the pinned checkout')
  const git = (...args) => execFileSync('git', ['-C', process.env.CORE_DIR, ...args])
  assert.equal(git('rev-parse', 'HEAD').toString().trim(), profile.revision)
  const cwd = mkdtempSync(join(tmpdir(), 'tr-2-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const write = (file, data) => writeFileSync(join(cwd, file), data)
  const blob = path => git('cat-file', 'blob', profile.revision + ':' + path)
  assert.match(blob('LICENSE').toString(), /^MIT License/)
  const pkg = JSON.parse(blob('package.json'))
  assert.deepEqual([pkg.version, pkg.license, pkg.engines.node, pkg.bin.turnmesh],
    ['0.8.1', 'MIT', '>=20', './src/cli.mjs'])
  write('LICENSE', blob('LICENSE'))
  mkdirSync(join(cwd, 'src'))
  for (const path of git('ls-tree', '-r', '--name-only', profile.revision, 'src').toString().trim().split('\n'))
    write(path, blob(path))
  write('package.json', blob('package.json'))
  write('roadmap.json', read('roadmap.json'))
  function run(status, ...args) {
    assert.deepEqual(readFileSync(join(cwd, 'LICENSE')), blob('LICENSE'))
    const result = spawnSync(process.execPath, [pkg.bin.turnmesh, ...args], { cwd, env: {}, timeout: 15000 })
    assert.equal(result.status, status, String(result.error ?? result.stderr))
    return result.stdout
  }
  assert.deepEqual(JSON.parse(run(0, 'roadmap', 'validate', 'roadmap.json')), { ok: true, errors: [] })
  assert.deepEqual(run(0, 'roadmap', 'export-md', 'roadmap.json'), read('BACKLOG.md'))
  const contract = JSON.stringify({ taskId: story.id, ...story.contract })
  assert.deepEqual(JSON.parse(run(0, 'admit', contract)), { action: 'admit', reasons: [] })
  assert.equal(JSON.parse(run(1, 'admit', '{}')).action, 'clarify')
  const bad = structuredClone(doc)
  bad.stories.find(s => s.id === 'TR-2').dependsOn = ['TR-2']
  write('roadmap.json', JSON.stringify(bad))
  assert.equal(JSON.parse(run(1, 'roadmap', 'validate', 'roadmap.json')).ok, false)
})

test('C1 profile binds the proposed fixture to the historical pin', () => {
  const r = story.refinement
  assert.deepEqual(r.profile, profile)
  assert.equal(doc.coreReference.commit, profile.revision)
  assert.equal(doc.coreReference.repository, profile.repository)
  assert.equal(r.pending, false)
  assert.equal(r.spec, 'docs/specs/TR-2.md')
  assert.deepEqual(r.tests, ['test/core-boundary.test.mjs'])
  for (const path of [r.spec, ...r.tests]) assert.ok(story.contract.writeScope.includes(path) && read(path).length)
})

// Test double only. Model one already scoped observation per operation.
// No dispatch callback, provider API or authority is available.
const fixture = {
  profile, channel: 'cli', mode: 'user-driven', operation: 'read',
  enabled: true, permitted: true, fresh: true, observed: 'read'
}
function mock(request) {
  const { channel, mode, operation } = request
  if (!isDeepStrictEqual(request.profile, profile)) return 'incompatible'
  if (request.enabled !== true || request.permitted !== true || request.fresh !== true ||
      request.observed !== operation) return 'held'
  if (operation === 'read' && ((channel === 'cli' && mode === 'user-driven') ||
      (channel === 'github' && mode === 'cloud-task') || (channel === 'mcp' && mode === 'api-driven')))
    return 'fixture'
  if (operation === 'propose' && mode === 'user-driven' && ['cli', 'conversation'].includes(channel))
    return 'fixture'
  return 'unsupported'
}

test('C2 mode matrix limits every advertised operation', () => {
  const allowed = ['cli/user-driven/read', 'cli/user-driven/propose', 'conversation/user-driven/propose',
    'github/cloud-task/read', 'mcp/api-driven/read']
  for (const channel of ['cli', 'conversation', 'github', 'mcp', 'unknown'])
    for (const mode of ['user-driven', 'cloud-task', 'api-driven', 'unsupported'])
      for (const operation of ['read', 'propose', 'execute', 'submit', 'cancel', 'approve', 'delegate', 'write']) {
        const key = [channel, mode, operation].join('/')
        const result = mock({ ...fixture, channel, mode, operation, observed: operation })
        assert.equal(result, allowed.includes(key) ? 'fixture' : 'unsupported', key)
      }
})

test('C3 refusal cases keep incompatible or unobserved work out', () => {
  for (const patch of [{ version: 'remote-core/v2' }, { project: 'other' }, { repository: 'fork' },
    { revision: doc.coreObservation.commit }, { revision: 'main' }, { use: 'live' }, { extra: true }])
    assert.equal(mock({ ...fixture, profile: { ...profile, ...patch } }), 'incompatible')
  for (const key of Object.keys(profile)) {
    const partial = { ...profile }
    delete partial[key]
    assert.equal(mock({ ...fixture, profile: partial }), 'incompatible')
  }
  for (const key of ['enabled', 'permitted', 'fresh', 'observed'])
    for (const value of [undefined, null, false, 'unknown', 'true', 'propose'])
      assert.equal(mock({ ...fixture, [key]: value }), 'held')
})
