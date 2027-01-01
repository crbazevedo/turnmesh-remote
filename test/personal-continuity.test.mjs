import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)))
const study = () => read('docs/specs/TR-57-cases.json')

// An oracle for examples only. No adapter, case writer or authority is invoked.
const expected = {
  paymentGrace: 'show-grace', cancellation: 'plan-cutoff', lost: 'offer-alternative',
  quota: 'check-pool', outage: 'check-later', revoked: 'block-route',
  newRecipient: 'request-consent', uncertain: 'reconcile', duplicate: 'group',
  ambiguous: 'ask-owner', partition: 'hold', late: 'isolate', restored: 'leave-in-place',
  declined: 'keep-owner', moved: 'show-progress', returned: 'verify-draft'
}

function check(data) {
  const { views, events, baseline } = data
  assert.deepEqual(views.map(v => v.mode), ['personal', 'build'])
  assert.equal(views[0].requiresProject, false)
  assert.equal(views[1].independentReview, true)
  for (const view of views) {
    assert.equal(view.case, 'friday')
    assert.equal(view.owner, 'requester')
    assert.equal(view.nextCheck, 'Thursday 16:00 UTC')
    assert.equal(view.result, 'private draft')
    assert.equal(view.send, false)
    assert.deepEqual(view.scope, ['sample-a', 'sample-b'])
  }
  assert.equal(events.length, Object.keys(expected).length)
  assert.deepEqual(Object.fromEntries(events.map(e => [e.event, e.display])), expected)
  for (const event of events) {
    assert.equal(event.case, views[0].case)
    assert.equal(event.owner, views[0].owner)
    assert.equal(event.check, views[0].nextCheck)
    assert.equal(event.checkpoint, 'comparison-v1')
    assert.deepEqual(event.externalEffects, [])
    const after = ['moved', 'late', 'restored', 'returned'].includes(event.event)
    assert.equal(event.worker, after ? 'second' : 'first')
    if (event.event === 'moved') {
      for (const flag of ['oldFenced', 'eligible', 'accepted', 'authorized', 'priorEffectResolved'])
        assert.equal(event[flag], true, flag)
    }
  }
  assert.deepEqual(baseline.arms, ['manual', 'guided'])
  assert.deepEqual(baseline.groups, ['newcomer', 'builder'])
  assert.equal(baseline.countFailures, true)
  assert.equal(baseline.includeContent, false)
  assert.deepEqual(baseline.measurements, [])
}

test('C1 one journey contract uses the existing supervision and adapter work', () => {
  const stories = read('roadmap.json').stories.filter(s => s.id === 'TR-57')
  assert.equal(stories.length, 1)
  assert.deepEqual(stories[0].dependsOn, ['TR-7', 'TR-8'])
  assert.deepEqual(stories[0].refinement.intake, [58, 59])
  assert.deepEqual(stories[0].contract.doneCriteria.map(c => c.id), ['C1', 'C2', 'C3'])
})

test('C1–C3 shared views, incident decisions and unmeasured study baseline', () => check(study()))

test('C1–C3 reject lost ownership, double effects, premature transfer and false evidence', () => {
  for (const mutate of [
    d => d.views[0].requiresProject = true, d => d.views[1].send = true,
    d => d.views[1].independentReview = false, d => d.views[0].scope.push('mailbox'),
    d => d.events[0].owner = null, d => d.events[1].check = null,
    d => d.events.find(e => e.event === 'uncertain').externalEffects.push('resend'),
    d => d.events.find(e => e.event === 'late').worker = 'first',
    d => d.events.find(e => e.event === 'restored').worker = 'first',
    d => d.events.find(e => e.event === 'declined').worker = 'second',
    ...['oldFenced', 'eligible', 'accepted', 'authorized', 'priorEffectResolved'].map(
      key => d => d.events.find(e => e.event === 'moved')[key] = false),
    d => d.baseline.countFailures = false, d => d.baseline.includeContent = true,
    d => d.baseline.measurements.push('unobserved')
  ]) {
    const example = study()
    mutate(example)
    assert.throws(() => check(example), assert.AssertionError)
  }
})

function compareLoss({ events, alternatives }) {
  const loss = events.find(e => e.event === 'lost')
  assert.deepEqual(alternatives.map(a => a.choice), ['inaction', 'wait', 'replace', 'manual'])
  const [none, wait, replace, manual] = alternatives
  for (const a of alternatives) {
    for (const key of ['case', 'owner', 'checkpoint', 'check']) assert.equal(a[key], loss[key])
    assert.equal(a.from, loss.event)
    assert.deepEqual(a.externalEffects, [])
    assert.equal(a.closed, false)
    assert.equal(a.newCharge, false)
  }
  assert.equal(none.action, 'flag-missed-check')
  assert.equal(none.worker, null)
  assert.equal(none.deadlineAtRisk, true)
  assert.equal(wait.action, 'recheck-access')
  assert.equal(wait.recheck, 'Thursday 13:00 UTC')
  assert.equal(wait.worker, null)
  assert.equal(replace.action, 'continue-remaining')
  assert.equal(replace.worker, 'second')
  assert.equal(replace.receipt, 'moved')
  assert.ok(events.some(e => e.event === replace.receipt && e.worker === replace.worker))
  assert.equal(manual.action, 'return-private-brief')
  assert.equal(manual.worker, loss.owner)
  for (const a of [manual, replace]) {
    assert.equal(a.priorEffectResolved, true)
    assert.equal(a.oldFenced, true)
    assert.equal(a.accepted, true)
  }
}

test('C2 compare no response, waiting, replacement and manual recovery for the same loss', () => {
  compareLoss(study())
  for (const mutate of [
    a => a.shift(), a => a[0].closed = true, a => a[0].check = null,
    a => a[1].recheck = null, a => a[1].worker = 'first',
    a => a[2].accepted = false, a => a[2].externalEffects.push('retry'),
    a => a[3].priorEffectResolved = false, a => a[3].worker = 'first'
  ]) {
    const example = study()
    mutate(example.alternatives)
    assert.throws(() => compareLoss(example), assert.AssertionError)
  }
})

function purpose(data) {
  const p = data.purpose
  assert.equal(p.source, 'crbazevedo/turnmesh#324')
  assert.equal(p.goal, data.views[0].result)
  assert.equal(p.benefit, 'preserve local capacity')
  assert.equal(p.objection, 'another team could lose a reviewer')
  assert.equal(p.alternative, 'retain the pause in one workspace')
  assert.deepEqual(p.steps.map(s => [s.signal, s.show]), [
    ['wider-default', 'negotiate'], ['counterproposal', 'review-revision'],
    ['old-reply', 'refresh'], ['decline', 'keep-current'], ['renewal', 'check-again']
  ])
  for (const step of p.steps) {
    assert.deepEqual(Object.keys(step).sort(), ['effects', 'elsewhere', 'here', 'owner', 'show', 'signal'])
    assert.equal(step.owner, data.views[0].owner)
    assert.equal(step.here, 'paused')
    assert.equal(step.elsewhere, 'unchanged')
    assert.deepEqual(step.effects, [])
  }
  const [story] = read('roadmap.json').stories.filter(s => s.id === 'TR-57')
  assert.equal(story.refinement.purposeSource, p.source)
  assert.deepEqual(story.refinement.intake, [58, 59])
}

test('C1/C2 a challenge to scope keeps the worker paused locally and the commitment visible', () => {
  purpose(study())
  for (const mutate of [
    p => p.steps[0].elsewhere = 'paused', p => p.steps[2].show = 'accept',
    p => p.steps[3].owner = null, p => p.steps[4].here = 'enabled',
    p => p.steps[1].effects.push('dispatch'), p => p.steps[0].account = 'private',
    p => p.objection = ''
  ]) {
    const data = study()
    mutate(data.purpose)
    assert.throws(() => purpose(data))
  }
})
