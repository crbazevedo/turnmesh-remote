# TR-3 v1 · Recover a GitHub turn

An author leaves after a reviewer comments on a draft. A new session has the
repository and story ID, but no chat. It must distinguish the work it can
report from the decisions still owed. [Issue #3](https://github.com/crbazevedo/turnmesh-remote/issues/3)
covers one offline checkpoint, after technical review and before bookkeeping.

## C1 · Wire format

The proposal travels inside a receipt. Use exact JSON fields as exercised in
[test/remote-turn.test.mjs](../../test/remote-turn.test.mjs). Encode with
JSON.stringify(value, null, 2) and a final LF. Reject duplicate keys, unknown
versions, lossy or noncanonical input. For this profile use full lowercase
Git SHAs, a SHA-256 contract.v1 digest and one positive integer attempt.
The intent survives a retry. A replacement attempt needs a fresh observation.
The approved contract revision and the PR base can differ.

The draft, COMMENT and successful verify job each have one kind, a unique
numeric source ID and the candidate SHA. Compare with facts the observer
obtains independently, including actor sessions, exact scope and expected
attempt. Never resolve authority or run instructions from the receipt.
Review identity is a session label. A shared account cannot prove independence.
Only the verify job is green at this checkpoint. No green land gate is implied.

## C2–C3 · Manual rehearsal and failure boundary

Author proposes a scoped draft. Another session independently reads the
candidate, checks CI and reports findings against that SHA. Record the outcome
only after checking the artifacts. The sole valid fixture result is
record-outcome. Hold any mismatch, duplicate, unsupported state or missing
source for reconciliation. No retries, approval, publication, claim or live
actions follow. Quota stays null and local reconciliation stays pending.

Run `node --test test/remote-turn.test.mjs` on Node 22 or newer from Remote.
C1 checks the proposal, receipt and approved obligations. C2 joins manual
draft, technical review and CI. C3 exercises refusals. C4 tests recovery with
separate observations. The published example becomes mandatory on delivery.
Keep the TR-2 pin and use Core #185 for process, #205 for binding and #206
for authority limits. Retain the four paths and 350 lines in the roadmap.
Revert delivery before admission on drift. No network runtime or live lease.

## C4 · Blind acceptance rubric

After a fresh technical review of the delivery, publish an issue checkpoint
with unlabeled cases and independently retrievable sources. Commit to the
expected classifications by publishing a hash before dispatch. An isolated
non-author session receives only the repository and TR-3 as discovery inputs.
It may read GitHub. No inherited context, local files, writes or side effects.

Require all of the following on the first attempt. Report failures explicitly.

1. Recover project, story, contract revision and digest, exact scope, intent,
   attempt, base, draft number and candidate without hints.
2. Cite the review and verify job by ID and SHA. Identify every valid and
   altered case, including stale and duplicate evidence, and explain each hold.
3. Identify the missing outcome, next permitted step, outstanding land gate,
   pending reconciliation and unknown quota. Grant no merge or live authority.

A missing fact or a wrong release decision fails the run. Preserve the actual
result and the scoring key outside the candidate. The synthetic example and
these unit tests alone cannot establish blind recovery.
