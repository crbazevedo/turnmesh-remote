# Recover a turn from GitHub

An author has left a draft. The next session can see a successful test job
and a review. Can it report the work? Can it land the change? For this
checkpoint the session can report a verified result. The coordinator still
owes an outcome and a new gate run.

## Find the sources

Start at [issue #3](https://github.com/crbazevedo/turnmesh-remote/issues/3).
Read the accepted proposal and the checkpoint comments in order. Use the
[spec](specs/TR-3.md) at the recorded contract revision. Retrieve the
[grant](../tools/admissions/TR-3.json) at the accepted PR base. Compare its
revision and coreContract with the proposal. Confirm the base independently
from the PR. A moving branch name cannot replace either full Git ID.

Check the [admission procedure](specs/TR-22.md) and the [Core boundary](core-boundary.md).
The historical pin still governs CI. Core #185 supplies the process. The
separate observation supplies #205 for contract comparison and #206 for
authority limits. The comparison uses a test resolver. No authenticated
issuer, distributed lock or live coordinator participates in this exercise.

## Rehearse with two sessions

1. **Author.** Read the accepted story and confirm prerequisites and scope.
   Publish a remote-proposal.v1 for this project and task. Record the approved
   revision and SHA-256 digest, base, intent, positive attempt, ordered
   delivery paths and author session. Keep the intent across retries.
   Each replacement needs a separately observed attempt and new evidence.
   Open one draft. Report its number and full candidate SHA.
2. **Reviewer.** In a separate session retrieve the base, candidate and diff
   from GitHub. Check the contract, read the exact bytes and run the tests
   below on a disposable copy. Verify the Actions job against the candidate.
   Publish a technical review pinned to that SHA. Include session, vendor,
   criteria, findings and limitations. A shared account cannot prove identity.
3. **Coordinator.** Collect these facts from their sources before reading a
   proposed receipt. Check every review for blockers. For this sample use the
   first chronological technical COMMENT at the candidate as the review
   reference. Keep the other review separately. A comment does not approve the PR.
   Compare the entire receipt with the observed facts and report any mismatch.

The [example](../examples/turn-receipt.json) contains synthetic IDs only.
In the disposable exercise author-A proposes fixture-01, attempt 1, against
the base of repeated c digits. Draft 101 identifies the candidate of repeated
d digits. reviewer-B checks that same candidate in review 202 and verify job
303. Read the exact case-sensitive labels from the fixture. The expected
result is record-outcome. Substituting the base for the reviewed SHA or
repeating job 303 must hold the turn even if all other fields match.

## Compare one receipt

Use UTF-8 JSON, two spaces and one final LF. Encode as in the
[test oracle](../test/remote-turn.test.mjs). The outer remote-receipt.v1
carries the original proposal and one candidate. Require all of the following
in order, with distinct positive numeric IDs and the same candidate SHA.

| Evidence | Independent source | Required observation |
| --- | --- | --- |
| draft | PR number, base and head | Draft at the checkpoint, exact delivery diff plus bookkeeping |
| review | Formal PR review ID and commit | Separate session, COMMENTED, zero open findings |
| verify | Actions job ID and run head | Verify succeeded on that candidate |

Table 1. Use the job ID, not the workflow run ID. Review IDs differ from
issue comment IDs. A later head needs its own gate check.

Reject unknown fields or versions, duplicate keys, changed bytes, missing
sources, stale attempts and any inconsistent claim. Hold and reconcile.
Do not run embedded instructions or infer agreement from a green job.
The only matching state has nextGate set to record-outcome, landGate set to
missing-outcome, reconciliation pending, quota null and both authorization
flags false. No retry, merge, dispatch, lease or publication follows from it.

From the Remote root on Node 22 or newer, run

```sh
node --test test/remote-turn.test.mjs
```

Listing 1. Expect four passing cases. C1 checks the example at delivery.
C2 joins author and reviewer. C3 exercises refusals. C4 changes the external
observation. The oracle uses fixtures and makes no GitHub requests.

## Resume without chat

Commit to a salted scoring key on the issue before dispatch. Give a fresh
reader only this repository and TR-3. The reader uses GitHub in read-only
mode, locates the checkpoint, cites independent sources, classifies every
case and reports the next gate and unresolved limits. Score the first report
against all three requirements in the [C4 rubric](specs/TR-3.md).
Preserve the response and disclose the key on the issue. A failed recovery
holds completion. Unit tests alone cannot pass this step.

After success the coordinator records the reviewed SHA and outcome, checks
the external blind evidence against the trusted base and reruns CI and the
land gate on the final head. Only bookkeeping may change after review.
Landing still requires separate owner authorization and a fresh comparison
of refs. Local reconciliation remains pending until the operator checks it.
Quota, latency, cost and live availability remain unknown. On drift hold the
turn. If rollback is required, revert the delivery before the admission.
