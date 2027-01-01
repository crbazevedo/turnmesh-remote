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

function checkStudyV3(data) {
  const s = data.studyV3
  assert.ok(s, 'missing v3 study manifest')
  assert.deepEqual(s.evidence, {
    tr9: { level: 'synthetic', manual: 102, hybrid: 102, batch: 'hypothetical' },
    tr58: { level: 'synthetic', realIdentity: false },
    tr59: { level: 'synthetic', startsPerRoute: 13, acceptedPerRoute: 5,
      carries: [13, 6, 6, 2], acceptedCarries: [5, 5, 5, 2], ownerDecisions: 5 },
    core321: { atRegistration: 'proposed', level: 'synthetic', pull: 336,
      commit: 'b55428928d8a71b336909de7d178e6634d9c7d8c', usableAsAuthority: false }
  })
  const { promise, scenes, protocol } = s
  assert.deepEqual(promise, { case: 'friday', owner: 'requester', checkpoint: 'comparison-v1',
    check: 'Thursday 16:00 UTC', deadline: 'Friday 17:00 UTC', result: 'private draft',
    scope: ['sample-a', 'sample-b'] })
  assert.equal(promise.owner, data.views[0].owner)
  assert.equal(promise.check, data.views[0].nextCheck)
  assert.deepEqual(promise.scope, data.views[0].scope)
  const expected = [
    ['start', 'choose-help', null, 'none', 0, 'open', null, []],
    ['account-change', 'verify-or-decline', 'first', 'none', 0, 'open', null, ['binding']],
    ['decline', 'keep-manual', 'first', 'none', 0, 'open', null, ['binding']],
    ['new-consent', 'review-scope', 'first', 'none', 1, 'open', null, []],
    ['notice', 'open-request', 'first', 'none', 1, 'open', null, []],
    ['proposal', 'decide', 'first', 'proposed', 1, 'open', null, []],
    ['claim', 'wait-for-review', 'first', 'claimed', 1, 'open', 'review-claim', []],
    ['lost-reply', 'check-receipt', 'first', 'claimed', 1, 'open', 'review-claim', []],
    ['carrier-outage', 'carry-brief', 'first', 'proposed', 1, 'open', null, []],
    ['uncertain-effect', 'reconcile', 'first', 'claimed', 1, 'open', 'review-claim', ['effect']],
    ['restored-with-hold', 'reconcile', 'first', 'claimed', 1, 'open', 'review-claim', ['effect', 'local-pause']],
    ['partition', 'wait-for-authority', 'first', 'unknown', 0, 'open', null, ['authority']],
    ['verified-draft', 'show-result', 'first', 'verified', 1, 'verified', 'draft-current', []]
  ]
  assert.deepEqual(scenes.map(x => [x.id, x.action, x.writer, x.review, x.peers, x.draft,
    x.receipt, x.holds]), expected)
  for (const scene of scenes) {
    assert.deepEqual(Object.keys(scene).sort(), ['action', 'case', 'check', 'draft', 'effects', 'holds',
      'id', 'owner', 'ownerAlias', 'peers', 'receipt', 'review', 'send', 'writer'])
    assert.equal(scene.case, promise.case)
    assert.equal(scene.owner, promise.owner)
    assert.equal(scene.check, promise.check)
    assert.equal(scene.send, false)
    assert.deepEqual(scene.effects, [])
    assert.equal(scene.ownerAlias, ['account-change', 'decline', 'new-consent'].includes(scene.id) ? 'orange' : null)
  }
  assert.deepEqual(protocol.groups, data.baseline.groups)
  assert.deepEqual(protocol.arms, data.baseline.arms)
  assert.equal(protocol.participantsPerGroup, 10)
  assert.deepEqual(protocol.phases, ['first-use', 'recovery'])
  assert.deepEqual(protocol.faults, ['control', 'account-change', 'duplicate-lost-reply',
    'carrier-outage', 'access-loss-uncertain-effect'])
  assert.deepEqual(protocol.ordersPerFault, ['manual-guided', 'guided-manual'])
  assert.deepEqual(protocol.variants, ['A', 'B'])
  assert.equal(protocol.faults.length * protocol.ordersPerFault.length, protocol.participantsPerGroup)
  assert.deepEqual(protocol.counts, ['setup', 'relay', 'owner-decision', 'correction', 'check'])
  assert.equal(protocol.denominator, 'all-consented-starts')
  assert.equal(protocol.missing, 'report-separately')
  assert.equal(protocol.privatePairing, 'local-only')
  assert.deepEqual(protocol.thresholds, { firstDraftsWithin600s: 8, correctExplanations: 9,
    recovery: 'at-least-manual', effort: 'fewer-median-interventions', allStarts: 'not-worse' })
  assert.deepEqual(protocol.stop, ['duplicate-effect', 'unauthorized-disclosure', 'unapproved-cost',
    'lost-obligation', 'bypassed-review'])
  assert.equal(protocol.requiresAdmission, true)
  assert.equal(protocol.requiresPermission, true)
  assert.deepEqual(protocol.measurements, [])
}

test('v3 C1–C3 study oracle keeps one commitment and separates the four evidence states', () => {
  checkStudyV3(study())
})

test('v3 C1–C3 oracle rejects unsafe choices and contaminated measurement', () => {
  const scene = (s, id) => s.scenes.find(x => x.id === id)
  for (const mutate of [
    s => s.evidence.tr9.hybrid = 48, s => s.evidence.tr59.level = 'human',
    s => s.evidence.core321.usableAsAuthority = true,
    s => s.evidence.core321.level = 'proposed', s => s.evidence.core321.level = 'live',
    s => s.evidence.core321.commit = 'other', s => s.evidence.core321.atRegistration = 'synthetic',
    s => scene(s, 'account-change').peers = 1, s => scene(s, 'decline').writer = 'second',
    s => scene(s, 'new-consent').peerAlias = 'orange', s => scene(s, 'notice').review = 'claimed',
    s => scene(s, 'proposal').receipt = 'review-claim', s => scene(s, 'claim').draft = 'verified',
    s => scene(s, 'lost-reply').receipt = 'second-claim', s => scene(s, 'uncertain-effect').action = 'retry',
    s => scene(s, 'restored-with-hold').holds.pop(), s => scene(s, 'partition').peers = 1,
    s => scene(s, 'verified-draft').send = true, s => scene(s, 'claim').effects.push('send'),
    s => scene(s, 'carrier-outage').check = null, s => s.promise.owner = 'assistant',
    s => s.protocol.ordersPerFault.pop(), s => s.protocol.counts.shift(),
    s => s.protocol.denominator = 'accepted-only', s => s.protocol.privatePairing = 'export',
    s => s.protocol.requiresAdmission = false, s => s.protocol.measurements.push(1)
  ]) {
    const data = study()
    assert.ok(data.studyV3, 'missing v3 study manifest')
    mutate(data.studyV3)
    assert.throws(() => checkStudyV3(data), assert.AssertionError)
  }
})

test('v3 C3 the registered study remains unmeasured and cites the delivered preview separately from the CI pin', () => {
  const plan = read('roadmap.json')
  const protocol = plan.stories.find(s => s.id === 'TR-57').refinement.studyProtocol
  const evidence = study().studyV3.evidence.core321
  assert.equal(protocol.upstream, 'crbazevedo/turnmesh#321')
  assert.deepEqual(protocol.sourceStories, ['TR-58', 'TR-59'])
  assert.deepEqual(protocol.measurements, [])
  assert.equal(plan.coreReference.commit, 'd465a071567fae86f64e1f72f5c44b61b3ab6d28')
  for (const path of ['docs/specs/TR-57.md', protocol.record]) {
    const doc = readFileSync(new URL('../' + path, import.meta.url), 'utf8')
    assert.ok(doc.includes('https://github.com/crbazevedo/turnmesh/commit/' + evidence.commit))
    assert.ok(doc.includes('https://github.com/crbazevedo/turnmesh/pull/' + evidence.pull))
  }
})
