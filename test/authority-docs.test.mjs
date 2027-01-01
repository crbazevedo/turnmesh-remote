import test from 'node:test'
import { federation } from '../src/local-bridge.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('C1: one concurrency rule and one person for the manual decision', () => {
  for (const path of ['docs/vision.md', 'docs/architecture.md']) {
    const text = read(path)
    assert.ok(text.includes('Concurrent work on an enrolled project requires one verified acceptance authority, disjoint authorized scopes and confirmed or conservatively reserved capacity.'))
    assert.doesNotMatch(text, /authorized scopes or a verified/)
    assert.match(text, /GitHub-first.*owner/i)
  }
})

test('C2: definitions, facts and enrollment are distinct', () => {
  const doc = read('docs/architecture.md')
  for (const term of ['Canonical record', 'roadmap.json', 'events.jsonl', 'Core #202', 'Core #207', 'Core #217', 'standalone']) assert.ok(doc.includes(term), term)
  assert.doesNotMatch(doc, /is still under review|only documentation, tests/i)
})

test('C3: recovery obligations are explicit', () => {
  const doc = read('docs/architecture.md')
  for (const situation of ['Authority unavailable', 'Older backup', 'Node never returns']) {
    const row = doc.split('\n').find(line => line.startsWith('| ' + situation + ' |'))
    assert.match(row ?? '', /owner|authority/i)
    assert.match(row ?? '', /hold|refuse|retain/i)
  }
})

test('C3: a missing node never reconnects and silence never releases its scope', () => {
  const host = federation(true)
  host.pair('A')
  host.pair('B')
  const a = host.connect('A'), b = host.connect('B')
  const claim = (node, op) => node.send({ ...node.snapshot('shared'), kind: 'claim', op })
  const ticket = claim(a, 'start')
  host.disconnect('A')
  for (const op of ['wait', 'retry']) {
    assert.equal(claim(b, op), null)
    assert.equal(b.snapshot('shared').holder, 'A')
  }
  assert.equal(host.stop('B', 'shared', ticket.epoch), false)
  assert.equal(host.stop('A', 'shared', ticket.epoch), true)
  assert.equal(claim(b, 'resume').epoch, ticket.epoch + 1)
})
