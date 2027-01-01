import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { checkOffline, protectedPaths } from '../tools/admission.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = path => readFileSync(join(root, path))
const text = path => read(path).toString()
const pin = 'd465a071567fae86f64e1f72f5c44b61b3ab6d28'
const observed = '2a6d8422703a6d7df01fbaa524b5fff0b197ad71'
const core = process.env.CORE_DIR
const docs = [...readdirSync(root), ...readdirSync(join(root, 'docs'), { recursive: true }).map(p => 'docs/' + p)].filter(p => p.endsWith('.md'))
const links = markdown => [...markdown.replace(/^```[\s\S]*?^```\s*$/gm, '').matchAll(/\]\(([^)\s]+)\)/g)].map(m => m[1])

function inspect(link, source) {
  const pinned = /^https:\/\/github\.com\/crbazevedo\/turnmesh\/(?:blob|tree)\/([^/]+)(?:\/(.*))?$/.exec(link)
  if (pinned) {
    assert.ok([pin, observed, 'main'].includes(pinned[1]), link)
    if (pinned[1] !== pin) return // Recorded observation and live roadmap are separate references.
  } else if (/^[a-z]+:/i.test(link)) return
  const base = pinned ? core : root
  const [path, anchor] = decodeURIComponent(pinned ? pinned[2] || '' : link).split('#')
  const file = path ? resolve(base, pinned ? '' : dirname(source), path) : resolve(base, pinned ? '' : source)
  assert.ok(!relative(base, file).startsWith('..') && existsSync(file), source + ' -> ' + link)
  if (anchor && file.endsWith('.md')) {
    const names = [...readFileSync(file, 'utf8').matchAll(/^#{1,6}\s+(.+)$/gm)]
      .map(m => m[1].toLowerCase().replace(/[^\w -]/g, '').replaceAll(' ', '-'))
    assert.ok(names.includes(anchor), link)
  }
}

test('C1: one portable receipt exercise, a separate pinned suite and an entry for every guide', () => {
  const entry = text('README.md')
  assert.ok(entry.includes('node --test test/remote-turn.test.mjs'))
  assert.ok(entry.includes('node --test test/foundation.test.mjs'))
  assert.ok(entry.includes('CORE_DIR') && entry.includes(pin))
  assert.doesNotMatch(entry, /status: design only/i)
  for (const guide of docs.filter(f => /^docs\/[^/]+\.md$/.test(f))) assert.ok(links(entry).includes(guide), guide)
  for (const path of ['docs/specs/', 'examples/turn-receipt.json', 'AGENTS.md', 'roadmap.json', 'BACKLOG.md'])
    assert.ok(links(entry).includes(path), path)
})

const offline = new Map([
  ['Transactional turns and replay', 'turn-ledger'], ['Policy checks on a proposed turn', 'gateway-policy'],
  ['Disconnect and reconnect', 'local-bridge'], ['Human-carried proposal', 'adapters/manual-conversation']
])
function verifyClaims(markdown) {
  const rows = markdown.split('\n').filter(line => line.startsWith('|')).slice(2)
  const models = new Map()
  const proposals = new Set()
  const labels = new Set()
  let manual = false
  for (const row of rows) {
    const [, claim, status, proof] = row.split('|').map(s => s.trim())
    assert.ok(!labels.has(claim), claim)
    labels.add(claim)
    if (status === 'Manual exercise') {
      assert.equal(claim, 'Human review and receipt comparison')
      for (const file of ['remote-turn.md', '../examples/turn-receipt.json', '../test/remote-turn.test.mjs'])
        assert.ok(links(proof).includes(file), file)
      manual = true
    }
    if (['Federated execution', 'Provider services', 'Mobile supervision'].includes(claim)) {
      assert.equal(status, 'Proposal', claim)
      proposals.add(claim)
    }
    assert.ok(['Implemented in Core', 'Manual exercise', 'Offline model', 'Proposal', 'Unknown', 'Design requirement'].includes(status), status)
    if (status === 'Implemented in Core') assert.ok(proof.includes('/' + pin + '/'))
    if (status !== 'Offline model') continue
    const paths = links(proof)
    const module = offline.get(claim)
    assert.ok(module && paths.includes('../src/' + module + '.mjs'), claim)
    const test = module.startsWith('adapters/') ? 'remote-adapter' : module
    assert.ok(paths.includes('../test/' + test + '.test.mjs'), claim)
    assert.ok(!models.has(module), module)
    models.set(module, claim)
  }
  assert.equal(manual, true)
  assert.equal(proposals.size, 3)
  assert.deepEqual([...models.keys()].sort(), [...offline.values()].sort())
}

test('C2: proposed services cannot be relabeled, offline claims need the corresponding implementation and test', () => {
  const claims = text('docs/claims.md')
  verifyClaims(claims)
  for (const label of ['Federated execution', 'Provider services', 'Mobile supervision']) {
    const old = '| ' + label + ' | Proposal |'
    for (const status of ['Implemented', 'Implemented in Core', 'Offline model'])
      assert.throws(() => verifyClaims(claims.replace(old, '| ' + label + ' | ' + status + ' |')))
  }
  assert.throws(() => verifyClaims(claims.replace('../examples/turn-receipt.json', '../README.md')))
  assert.throws(() => verifyClaims(claims.replace('../test/turn-ledger.test.mjs', '../test/local-bridge.test.mjs')))
})

test('C3: resolve local and pinned files and preserve every historical admission', () => {
  assert.ok(core, 'Set CORE_DIR to the checkout shown in README.md')
  assert.equal(execFileSync('git', ['-C', core, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), pin)
  for (const doc of docs) for (const link of links(text(doc))) inspect(link, doc)
  assert.throws(() => inspect('https://github.com/crbazevedo/turnmesh/blob/' + pin + '/missing.mjs', 'README.md'))
  assert.throws(() => inspect('docs/architecture.md#missing', 'README.md'))
  const hash = bytes => createHash('sha256').update(bytes).digest('hex')
  const lock = 'tools/foundation-policy.json'
  const snapshot = JSON.parse(read(lock))
  const grants = Array.from({ length: 6 }, (_, i) => 'tools/admissions/TR-' + (i + 2) + '.json')
  assert.deepEqual(snapshot.grants, grants.map(path => [path, hash(read(path))]))
  const roadmap = JSON.parse(read('roadmap.json'))
  assert.equal(checkOffline(roadmap, read).liveAuthorized, false)
  for (const path of [lock, ...grants, 'test/authority-docs.test.mjs', 'test/hygiene.test.mjs', 'test/documentation.test.mjs']) {
    assert.ok(protectedPaths.includes(path))
    assert.throws(() => checkOffline(roadmap, f => f === path ? Buffer.alloc(0) : read(f)), path)
  }
})
