import test from 'node:test'
import assert from 'node:assert/strict'
import { ledger } from '../src/turn-ledger.mjs'

const binding = { project: 'p', task: 't', intent: 'i', base: 'b', contract: 'v1' }
const fresh = () => ledger({ ...binding })
const claim = { ...binding, op: 'claim1', kind: 'claim', revision: 0, epoch: 0 }
const result = { ...claim, op: 'result1', kind: 'result', revision: 1, epoch: 1, artifact: 'a' }
const stop = { ...claim, op: 'stop1', kind: 'stop', revision: 1, epoch: 1 }
function refused(l, actor, request) {
  const before = l.image()
  assert.equal(l.send(actor, request).status, 'refused')
  assert.equal(l.image(), before)
}
function accepted(l, actor, request) {
  const r = l.send(actor, request)
  assert.equal(r.status, 'accepted')
  const s = JSON.parse(l.image())
  assert.equal(s.revision, request.revision + 1)
  assert.equal(s.events.length, s.revision)
  assert.deepEqual(s.events.at(-1), { actor, request, receipt: r })
  assert.equal(r.revision, s.revision)
  assert.equal(r.epoch, s.epoch)
  assert.equal(r.op, request.op)
  return r
}

test('C1 exact binding, authority and detached observations', () => {
  const l = fresh()
  for (const k of Object.keys(binding)) refused(l, 'A', { ...claim, [k]: 'other' })
  for (const patch of [{ op: '' }, { actor: 'A' }, { revision: '0' }, { epoch: null },
    { epoch: -1 }, { kind: 'other' }, { revision: 1 }, { available: true }])
    refused(l, 'A', { ...claim, ...patch })
  refused(l, 'unknown', claim)
  refused(l, 'S', claim)
  refused(l, 'A', { ...result, revision: 0, epoch: 0 })
  const request = { ...claim }
  const r = accepted(l, 'A', request)
  assert.equal(r.epoch, 1)
  const saved = l.image()
  request.op = 'changed'
  r.epoch = 7
  assert.equal(l.image(), saved)
  refused(l, 'B', result)
  refused(l, 'A', stop)
  refused(l, 'A', { ...result, contract: 'v2' })
  refused(l, 'A', { ...result, revision: 0 })
  refused(l, 'A', { ...result, op: claim.op })
  accepted(l, 'A', result)
  refused(l, 'S', { ...stop, revision: 2 })
  refused(l, 'B', { ...claim, revision: 2, epoch: 1, op: 'next' })
})

function* orders(items) {
  if (!items.length) yield []
  for (const item of items)
    for (const rest of orders(items.filter(x => x !== item))) yield [item, ...rest]
}
test('C2 all 24 orders of two claims and two results', () => {
  let runs = 0
  for (const order of orders(['Ac', 'Bc', 'Ar', 'Br'])) {
    const l = fresh(), first = order.find(x => x.endsWith('c'))
    const winner = first[0] + 'r'
    const effects = order.filter(x => x === first || (x === winner && order.indexOf(x) > order.indexOf(first)))
    for (const id of order) {
      const req = { ...(id.endsWith('c') ? claim : result), op: id }
      if (effects.includes(id)) accepted(l, id[0], req)
      else refused(l, id[0], req)
    }
    assert.deepEqual(JSON.parse(l.image()).events.map(e => e.request.op), effects)
    runs++
  }
  assert.equal(runs, 24)
})

test('C2 replay after each cut has one event per command', () => {
  for (const cut of ['before', 'after', 'lost-ack']) for (const cmd of [claim, result]) {
    const l = fresh()
    if (cmd === result) accepted(l, 'A', claim)
    const old = l.image()
    assert.equal(l.send('A', cmd, cut).status, 'unknown')
    const image = l.image()
    assert.equal(image === old, cut === 'before')
    const state = JSON.parse(image)
    assert.equal(state.revision, cmd.revision + Number(cut !== 'before'))
    assert.equal(state.events.length, state.revision)
    if (cut !== 'lost-ack') refused(l, 'A', cmd)
    assert.equal(l.restore(image), true)
    const receipt = accepted(l, 'A', cmd)
    const committed = l.image()
    if (cut !== 'before') assert.equal(committed, image)
    if (cmd === result) assert.deepEqual(l.artifacts(), ['a'])
    assert.equal(l.restore(committed), true)
    const reordered = Object.fromEntries(Object.entries(cmd).reverse())
    assert.deepEqual(l.send('A', reordered), receipt)
    refused(l, 'B', cmd)
    refused(l, 'A', { ...cmd, revision: 8 })
    assert.equal(l.image(), committed)
  }
})

test('C3 expiry is not stop, stale attempts keep their artifacts', () => {
  const l = fresh()
  accepted(l, 'A', claim)
  const held = l.image()
  l.tick(10)
  assert.equal(l.restore(held), true)
  refused(l, 'A', result)
  assert.throws(() => l.tick(9))
  refused(l, 'B', { ...claim, op: 'new', revision: 1, epoch: 1 })
  accepted(l, 'S', stop)
  const next = { ...claim, op: 'new', revision: 2, epoch: 1 }
  assert.equal(accepted(l, 'A', next).epoch, 2)
  refused(l, 'A', { ...result, revision: 3, artifact: 'late' })
  refused(l, 'S', { ...stop, revision: 3, op: 'stale' })
  l.tick(19)
  accepted(l, 'A', { ...result, revision: 3, epoch: 2, artifact: 'current' })
  refused(l, 'A', { ...result, revision: 3, epoch: 2, artifact: 'conflict' })
  refused(l, 'A', { ...result, revision: 4, epoch: 2, op: 'second' })
  assert.deepEqual(l.artifacts().sort(), ['a', 'conflict', 'current', 'late'])
})

test('C3 outage, stale restore, corruption and reservation survive restart', () => {
  const l = fresh(), empty = l.image()
  accepted(l, 'A', claim)
  const latest = l.image()
  l.online(false)
  refused(l, 'A', result)
  l.online(true)
  for (const image of [empty, null, '{', latest.replace('claim1', 'other')]) {
    assert.equal(l.restore(image), false)
    l.online(true)
    refused(l, 'A', result)
    refused(l, 'B', { ...claim, op: 'new' })
    assert.equal(l.restore(latest), true)
    assert.equal(l.image(), latest)
  }
  assert.deepEqual(l.artifacts(), ['a'])
  accepted(l, 'A', result)
  assert.equal(l.restore(latest), false)
  refused(l, 'A', result)
})
