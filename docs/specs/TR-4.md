# TR-4 v1 · One project, one acceptance decision

Two workers saw revision zero. Both try to claim the same turn. The first
worker may lose its reply, disappear or return after reassignment. A reader
must recover one decision and keep even the losing worker's artifact.
[Issue #4](https://github.com/crbazevedo/turnmesh-remote/issues/4) covers a
deterministic experiment with disposable memory and no I/O or live authority.

## C1 · Contract

The fixture creates one ledger per enrolled project with one fixed task,
intent, base and contract. All writers for that project share that instance,
even for disjoint work (#11). A second independent store for the same project
is outside the model. In the GitHub-only flow a human controls landing.
No enrollment or local dispatch follows from a receipt.

Use the exact factory and inputs in [the tests](../../test/turn-ledger.test.mjs).
Inputs are plain JSON records with exact fields and nonempty ASCII identifiers
(letters, digits, dot, underscore or hyphen). Revisions, epochs and clock
values are nonnegative safe integers. Actors A and B are admitted workers.
Only S can attest a confirmed stop. The fixture supplies authenticated actor,
monotone clock, availability, evidence of stop and fault cuts out of band.
A worker cannot supply those facts inside a request. References are opaque.

Validate before use. Persist a successful operation ID with actor, complete
command and receipt. An exact retry, even after restart, reads history only.
Field order is irrelevant. Reject changed reuse. A refusal consumes no ID.
Check project binding, expected project revision, epoch, role and current
reservation before each new commit. Claim takes a free slot, increments
the epoch and grants a ten-tick lease. A result requires the holder and
time strictly before expiry. Acceptance is terminal. Stop releases only the
current reservation after explicit confirmation. Expiry alone leaves it held.

Publish state, next revision, one event and replay record as one replacement.
Return detached observations. Each accepted operation adds one revision.
Keep each well-formed result reference for this project in separate custody,
including late and conflicting submissions. Retention never implies acceptance.

## C2 · Fault matrix

Serialize competing commands. Enumerate orderings against an independent
first-winner oracle. Check duplicate claims and results, reordered input,
changed operation content, stale epochs with fresh revisions and lost replies.
A before-commit crash leaves the old image. An after-commit crash and a lost
acknowledgement leave the new one. Both crashes require a verified restart.
No external execution, cancellation or exactly-once publication is implied.

## C3 · Recovery and compatibility

When unavailable, preserve local artifacts and refuse shared decisions.
The fixture retains an independent latest-image witness, clock and artifact
custody across process loss. Restore only the exact last committed image.
On corruption, missing evidence or rollback (#12) hold until that image is
reconciled. Never seed a new epoch from an older backup. A missing worker
keeps its reservation until stop is observed. Permanent isolation and
reassignment across nodes belong to TR-6.

Compare [Core at the observation](https://github.com/crbazevedo/turnmesh/tree/2a6d8422703a6d7df01fbaa524b5fff0b197ad71)
with the pinned [boundary](../core-boundary.md). #186/#201 motivate refusing
divergence. #188/#190 require serialized writes and a fresh revision.
Extend #202 start replay to accepted commands and preserve #207 attempt
fencing. Apply B's separation of identity and authority and C's preservation
of uncertain work. These are semantic comparisons. The model assumes trusted
inputs and an atomic store. It cannot prove either on a real host.

Before migration freeze writers, reconcile outstanding effects, verify the
latest witness and compare a read-only replay. Roll back only to a verified
current image or hold. Revert this experiment before its admission. Select
no storage engine until these properties survive real crash testing.

Run from Remote on Node 22 or later.

```sh
node --test test/turn-ledger.test.mjs
```

Listing 1. Expect a missing model before delivery. After admission require
every named C1–C3 case to pass with no skips. Keep the pin unchanged.
