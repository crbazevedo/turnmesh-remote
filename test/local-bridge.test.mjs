import test from 'node:test'
import assert from 'node:assert/strict'
import { federation } from '../src/local-bridge.mjs'

function setup() {
  const h = federation(true)
  for (const n of ['A', 'B']) h.pair(n)
  return { h, a: h.connect('A'), b: h.connect('B') }
}
const claim = (c, op, scope = 'shared') => ({ ...c.snapshot(scope), kind: 'claim', op })
const result = (c, op, artifact) => ({ ...c.snapshot('shared'), kind: 'submit', op, artifact })
const reverse = x => Object.fromEntries(Object.entries(x).reverse())

test('C1 explicit pairing, scoped outbound handles and detached v1 observations', () => {
  for (const enabled of [undefined, null, 1, 'true', false]) assert.equal(federation(enabled), null)
  const h = federation(true)
  h.pair('unknown')
  assert.equal(h.connect('unknown'), null)
  assert.equal(h.connect('A'), null)
  h.pair('A')
  const a = h.connect('A')
  assert.deepEqual(Object.keys(a).sort(), ['send', 'snapshot'])
  assert.equal(a.snapshot('south'), null)
  const s = a.snapshot('north')
  assert.deepEqual(s, { v: 1, project: 'P', scope: 'north', term: 1, revision: 0,
    epoch: 0, holder: null, accepted: null, liveAuthorized: false })
  s.revision = 10
  assert.equal(a.snapshot('north').revision, 0)
  const r = a.send(claim(a, 'x', 'north'))
  assert.deepEqual(r, { v: 1, project: 'P', scope: 'north', term: 1, revision: 1,
    epoch: 1, node: 'A', kind: 'claim', op: 'x', liveAuthorized: false })
})

test('C1 reject other versions, actor claims, wrong scope and state injection', () => {
  const { a, b } = setup(), q = claim(a, 'x')
  for (const patch of [{ v: 2 }, { project: 'Q' }, { node: 'B' }, { kind: 'stop' },
    { holder: 'A' }, { accepted: 'x' }, { revision: -1 }, { term: 0 }, { epoch: 1 },
    { op: '' }, { op: 3 }, { liveAuthorized: true }, { pointers: {} }, { artifact: 'f' }])
    assert.equal(a.send({ ...q, ...patch }), null)
  assert.equal(b.send(claim(a, 'x', 'north')), null)
  assert.equal(a.send(claim(b, 'x', 'south')), null)
  assert.equal(a.send(q).revision, 1)
})

test('C2 disjoint work overlaps but stale revisions and occupied slots fail', () => {
  const { a, b } = setup(), old = claim(b, 'b', 'south')
  assert.equal(a.send(claim(a, 'a', 'north')).revision, 1)
  assert.equal(b.send(old), null)
  assert.equal(a.send(claim(a, 'more')), null)
  assert.equal(b.send(claim(b, 'b', 'south')).revision, 2)
  assert.equal(a.snapshot('north').holder, 'A')
  assert.equal(b.snapshot('south').holder, 'B')
})

test('C2 either node can win the shared slot, loss never proves stop', () => {
  for (const winner of ['A', 'B']) {
    const { h, a, b } = setup(), [x, y] = winner === 'A' ? [a, b] : [b, a]
    const ticket = x.send(claim(x, 'start')), late = result(x, 'late', 'draft')
    assert.equal(y.send(result(y, 'wrong', 'foreign')), null)
    h.disconnect(winner)
    assert.equal(x.snapshot('shared'), null)
    assert.equal(x.send(late), null)
    assert.equal(y.send(claim(y, 'next')), null)
    assert.equal(h.stop(winner, 'shared', 0), false)
    assert.equal(h.stop(winner, 'shared', ticket.epoch), true)
    assert.equal(y.send(claim(y, 'next')).epoch, 2)
    const fresh = h.connect(winner)
    assert.equal(fresh.send(late), null)
    assert.equal(fresh.send(result(fresh, 'late', 'draft')), null)
    assert.equal(h.stop(winner, 'shared', 1), false)
    assert.equal(y.snapshot('shared').accepted, null)
    assert.ok(h.inspect().artifacts.some(r => r.node === winner && r.artifact === 'draft'))
  }
})

test('C2 rotation fences the old coordinator even on a new connection', () => {
  const { h, a } = setup()
  a.send(claim(a, 'start'))
  const old = result(a, 'x', 'old')
  h.rotate()
  const now = h.connect('A'), b = h.connect('B')
  assert.equal(now.snapshot('shared').term, 2)
  assert.equal(now.snapshot('shared').revision, 2)
  assert.equal(a.send(claim(b, 'new')), null)
  assert.equal(now.send(old), null)
  assert.equal(now.send(result(now, 'x', 'old')), null)
  assert.equal(b.send(claim(b, 'new')), null)
  assert.equal(h.stop('B', 'shared', 1), false)
  assert.equal(h.stop('A', 'north', 1), false)
  assert.equal(h.stop('A', 'shared', 1), true)
  assert.equal(b.send(claim(b, 'new')).revision, 4)
  assert.equal(h.inspect().artifacts.length, 2)
})

test('C3 reconnect submits isolated work only against current facts', () => {
  const { h, a, b } = setup()
  a.send(claim(a, 'x'))
  const draft = result(a, 's', 'ref')
  h.disconnect('A')
  assert.equal(a.send(draft), null)
  assert.equal(b.send(claim(b, 'b', 'south')).revision, 2)
  const current = h.connect('A')
  assert.equal(current.send(draft), null)
  const q = result(current, 's', 'ref')
  assert.equal(a.send(q), null)
  assert.equal(current.send(q).artifact, 'ref')
  assert.equal(current.snapshot('shared').accepted, 'ref')
  assert.equal(current.send(result(current, 'other', 'rev2')), null)
  assert.equal(current.send(claim(current, 'free', 'north')), null)
  assert.equal(h.stop('A', 'shared', 1), true)
  assert.equal(current.send(claim(current, 'again')), null)
  assert.equal(current.send(claim(current, 'free', 'north')).revision, 5)
})

test('C3 lost reply, conflicts and retries preserve exact history and custody', () => {
  const { h, a, b } = setup()
  const c = claim(a, 'x')
  a.send(c)
  const q = result(a, 's', 'file'), first = a.send(q), saved = { ...first }
  assert.equal(first.revision, 2)
  first.revision = 9
  assert.equal(b.send(q), null)
  assert.equal(b.send(claim(b, 's', 'south')), null)
  const again = h.connect('A')
  assert.equal(a.send(q), null)
  assert.equal(again.send({ ...q, artifact: 'other' }), null)
  h.rotate()
  const fresh = h.connect('A')
  assert.deepEqual(fresh.send(reverse(q)), saved)
  assert.equal(fresh.send(reverse(c)).revision, 1)
  assert.equal(fresh.snapshot('shared').revision, 3)
  const records = h.inspect().artifacts
  assert.deepEqual(records.map(r => [r.node, r.artifact]).sort(), [['A', 'file'], ['A', 'other'], ['B', 'file']])
  records[0].artifact = 'edited'
  assert.equal(h.inspect().artifacts[0].artifact, 'file')
})

test('C2 offline and replaced channels cannot claim even a free resource', () => {
  const { h, a } = setup()
  const q = claim(a, 'x', 'north')
  h.disconnect('A')
  assert.equal(a.send(q), null)
  const old = h.connect('A'), current = h.connect('A')
  assert.equal(old.send(q), null)
  assert.equal(a.send(q), null)
  assert.equal(current.send(q).revision, 1)
})
