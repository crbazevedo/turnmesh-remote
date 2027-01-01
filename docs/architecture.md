# Architecture proposal

A local node disconnects while a reviewer returns a result. The offline examples model which work must wait. **No runtime for distributed work is available.** The pinned [Core baseline d465a071567fae86f64e1f72f5c44b61b3ab6d28](https://github.com/crbazevedo/turnmesh/tree/d465a071567fae86f64e1f72f5c44b61b3ab6d28) is the compatibility reference, not a stable public SDK.

<figure>

```text
 Mobile browser / existing conversations / CLI
                 | versioned requests and receipts
         Remote gateway (proposed)
                 | authenticate, authorize, revalidate
  Core policy <--+--> single acceptance authority + event history
                 | scoped delegation
  Remote adapter(s)         Paired local bridge -> local harnesses
                 |                          |
                 +---- GitHub artifacts ----+
```

<figcaption>Logical boundaries, not running components. The proposed gateway serves enrolled projects. Local Core and manual turns need no gateway. Core never imports Remote. GitHub is not a lock.</figcaption>
</figure>

## Responsibility and direction

| Boundary | Responsibility |
| --- | --- |
| Core | Task and outcome schema, planning/routing policy, contract checks, workflows, skills and local operation |
| Remote | Transport, identities, deployment, transactional acceptance for enrolled projects, turn receipts, scoped delegation and presentation |
| Local bridge | Outbound authenticated connection; translates accepted delegated work to the supported Core interface; reports evidence and observed capabilities |
| Provider adapter | Describes supported read/propose/execute/submit/cancel operations; translates requests, never grants authority |
| GitHub | Issues, commits, PRs, review and CI artifacts; not the authority store or the proof of provider identity |
| Human | Owns goal, policy, permissions, deployment, spending and irreversible decisions |

Reuse Core CLI first. Define a versioned compatibility boundary for Core commands, schemas and policy inputs/outputs. Do not import arbitrary internal files as an undocumented runtime SDK. Pin and verify supported revisions; reject incompatible versions. If a needed interface is missing, propose a small upstream Core change. Avoid duplicating rules in Remote. Start with documented JSON/HTTP semantics and an optional MCP adapter only where it adds capability. Prefer an existing protocol when it meets the contract.

## Canonical records

| Fact | Canonical record | Definition and responsibility |
| --- | --- | --- |
| Goals, story contracts, dependencies | Project `roadmap.json` in Git | Project owner and accepted changes. The backlog is generated. |
| Local task events | Core `events.jsonl` | Core defines replay. The lease record controls the local writer. |
| Logical intent and attempt epoch | Managed records at the accepting authority | Core #202 and Core #207 define identity and fencing. Remote must verify compatibility before enrollment. |
| GitHub-first manual turn | Pinned change, review and integration receipt | The project owner decides acceptance after checks. A worker, a comment or a remote receipt cannot authorize integration. |
| Enrolled shared transition | Proposed transactional ledger | A single authority commits the transition and receipt. Local records cannot override it. |

Before enrollment, the owner must reconcile outstanding effects, stop or isolate independent writers and require trusted admission for dispatch. Core #217 tracks the gap. A standalone `run` can start work outside a coordinator lease. It cannot establish managed acceptance. Keep enrollment disabled until this boundary is enforced and tested.

## Authority and invariants

Concurrent work on an enrolled project requires one verified acceptance authority, disjoint authorized scopes and confirmed or conservatively reserved capacity.

- **Single acceptance authority** per enrolled project. Local-only projects keep their local Core authority. Remote-only projects use an explicitly activated authority. Hybrid delegates scopes from one authority; it does not synchronize two writable canonical logs.
- **Immutable intent.** A trusted, versioned contract and accepted base/scope identify what was authorized. A change of goal, scope, authority or approval requires explicit authorization and fresh evidence.
- **Atomic acceptance.** A compare-and-swap of expected state revision, current lease/delegation, contract version and attempt epoch must commit the accepted transition and event atomically. The storage engine and precise transaction protocol are undecided; a local file lock is not a distributed lock.
- **Idempotent requests.** A persisted operation ID identifies a logical command, distinct from a task attempt. Identical retries return the same accepted receipt or a clear conflict; reused IDs with changed content are refused. An uncertain external effect must be reconciled before retry. This is not an exactly-once external execution claim.
- **Fenced attempts.** Superseded attempts cannot accept a result or acquire publication authority through managed paths. Unconfirmed cancellation keeps the relevant resource reservation or isolates the risk. Artifacts from old attempts remain available in quarantine.
- **Trusted evidence and human approval.** Workers may propose facts and publish scoped draft artifacts, not grant leases or issue their own approvals. CI/review evidence binds to the actual candidate and accepted contract. Validate freshness again at the acceptance boundary. A review submitted through the author's account is not formal independent account approval.
- **Honest observations.** Capabilities, health, quota and cancellation are observations with source and freshness. Unknown is not zero, available or stopped. Disabled tools are never dispatched.

Enforcement is proposed. It cannot protect against arbitrary writes by a privileged user or worker outside the managed boundary. Credentials and protected GitHub publication must be scoped separately; a digest without a trusted authority is not approval.

## Turn protocol: proposed semantic envelope

A task states the goal. A turn is one bounded interaction or unit of work against that task; a coordinator tick may be a different kind of turn. Neither is a synonym for a chat message. A logical operation ID deduplicates retries, while the attempt epoch distinguishes work that was reassigned.

| Step | Proposed behavior |
| --- | --- |
| Observe | Return project state and revision, evidence, capability freshness and pending gates; never disclose the lease secret |
| Claim | Validate task readiness, scope, actor permission, current revision and delegation; allocate an attempt |
| Load | Return accepted contract reference, base SHA, attempt, evidence cursor, allowed tools and next action |
| Execute | Use an authorized harness/session on isolated artifacts; a conversational session may require the person to carry a request |
| Submit | Report result/evidence, operation ID, attempt and expected revision; a submission is not acceptance |
| Accept or hold | Revalidate authority, contract, current attempt, evidence and approval; commit or return explicit conflict/hold |
| Resume | Retrieve the accepted receipt and remaining obligations; do not infer completion from a chat transcript |

Wire names, endpoints and schema versions are intentionally not frozen here. See the [Core boundary](core-boundary.md) and the [manual turn exercise](remote-turn.md) for the current offline evidence.

## Partitions, recovery and concurrency

| Situation | Required behavior |
| --- | --- |
| Two disjoint scopes | The common authority checks both grants and capacity before concurrent work |
| Overlapping scope | Hold until the common authority serializes the work or approves disjoint scopes |
| Authority unavailable | Hold new claims, shared results and retries. The owner preserves the last committed cut. Only already delegated isolated work may continue within its grant. |
| Older backup | Refuse shared writes. The owner must restore a verified current revision with current epochs and reservations before the authority accepts work. Never reuse a prior epoch. |
| Node never returns | Retain its reservation. The authority needs trusted proof of cessation or isolation before releasing scope. The owner resolves unknown effects separately. |
| Local node disconnected | No new shared claims or accepted shared effects; an existing attempt may continue isolated only if its delegation permits it |
| Local result arrives late | Revalidate current epoch, contract and evidence; quarantine stale work, never silently merge it |
| Lost acknowledgement | Retrieve the stored operation receipt; reconcile an unknown external effect rather than blindly repeat |
| Corrupt or divergent state | Refuse new shared work at the selected authority boundary; preserve evidence and recover under a separate approved contract |
| Reconnect or detach | Exchange versioned observations and proposed receipts; reconcile against the current authority. Do not overwrite an active node's state |

The [ledger outage and restore tests](../test/turn-ledger.test.mjs) and [bridge loss tests](../test/local-bridge.test.mjs) use disposable state and supplied stop evidence. They do not demonstrate production recovery.

Local-only work in a separate project can continue offline. Hybrid authority changes are explicit transfers; never infer that a disconnected local coordinator relinquished its lease. No direct exposure of the existing localhost panel. A paired bridge uses an outbound connection; authentication, authorization, rate limits, transport protection, secret handling, revocation and audit must be specified and tested before enabling network writes.

## Repository layout

The [ledger](../src/turn-ledger.mjs), [gateway policy](../src/gateway-policy.mjs), [bridge](../src/local-bridge.mjs) and [manual adapter](../src/adapters/manual-conversation.mjs) run offline. The [receipt](../examples/turn-receipt.json) is synthetic. Tests and admission controls live in `test/` and `tools/`. The [static browser example](../panel/index.html) shows a hold and the age of the update first. One native disclosure reveals the evidence, invented clock and missing node observations. The [phone layout](specs/TR-55.md) never reads project state. A deployed gateway, real provider adapters and live mobile supervision remain proposals.

## Delivery and activation gates

See [roadmap](../roadmap.json). TR-2 defines the Core boundary. TR-3 makes a manual GitHub-first turn reviewable. TR-4 models transactional acceptance. TR-5 exercises gateway policy without a network. TR-6 models the bridge and partitions. TR-7 checks a proposal carried by a person against an offline gateway. [TR-8](specs/TR-8.md) shows why the draft must wait. [TR-9](research/hybrid-validation.md) compares two ways to carry the same work in memory. Both took the same number of first-use steps in the model. No live shared-state activation before relevant accepted Core consistency/retry/authority/fencing requirements are delivered and compatibility is tested.

Core dependencies are recorded as external prerequisites, not invented story IDs in the Remote DAG. A Core issue or draft PR is evidence of a requirement, not fulfillment. Mock/design work can proceed after refinement; live activation cannot. Preserve all prior Core reconciliation flags. No Core issue, branch, permission or roadmap is changed by this foundation.

The [foundation inventory](../tools/foundation-policy.json) binds the checks introduced after [TR-7](specs/TR-7.md). It records the six prior grants unchanged. This historical inventory cannot admit a story or authorize live work. [TR-47](specs/TR-47.md) kept the [first mobile record](../tools/admissions/TR-8.json). [TR-50](specs/TR-50.md) corrected a historical fixture and bound the current checks in the [successor record](../tools/admissions/TR-8.v2.json). Recompute the ordered policy digest without that record, then compare the record and all protected files against the trusted admission base. Only the static exercise and its guides are in scope.
