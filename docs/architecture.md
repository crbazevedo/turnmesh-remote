# Architecture proposal

**No runtime has been implemented.** This document proposes boundaries, not a service or a deployment contract. The pinned [Core baseline d465a071567fae86f64e1f72f5c44b61b3ab6d28](https://github.com/crbazevedo/turnmesh/tree/d465a071567fae86f64e1f72f5c44b61b3ab6d28) is the compatibility reference, not a stable public SDK. The [Core replan PR #214](https://github.com/crbazevedo/turnmesh/pull/214) is still under review at foundation time; its requirements must not be treated as delivered.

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

<figcaption>Logical boundaries, not running components. The gateway is optional. Core never imports Remote. GitHub is not a lock.</figcaption>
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

## Authority and invariants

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

Wire names, endpoints and schema versions are intentionally not frozen here. The first protocol story will specify a small envelope and compatibility tests before any runtime code is added.

## Partitions, recovery and concurrency

| Situation | Required behavior |
| --- | --- |
| Two disjoint scopes | May proceed concurrently when admitted and the capacity is known or conservatively reserved |
| Overlapping scope | Hold until the common authority admits it or an authorized replan resolves the conflict |
| Local node disconnected | No new shared claims or accepted shared effects; an existing attempt may continue isolated only if its delegation permits it |
| Local result arrives late | Revalidate current epoch, contract and evidence; quarantine stale work, never silently merge it |
| Lost acknowledgement | Retrieve the stored operation receipt; reconcile an unknown external effect rather than blindly repeat |
| Corrupt or divergent state | Refuse new shared work at the selected authority boundary; preserve evidence and recover under a separate approved contract |
| Reconnect or detach | Exchange versioned observations and proposed receipts; reconcile against the current authority. Do not overwrite an active node's state |

Local-only work in a separate project can continue offline. Hybrid authority changes are explicit transfers; never infer that a disconnected local coordinator relinquished its lease. No direct exposure of the existing localhost panel. A paired bridge uses an outbound connection; authentication, authorization, rate limits, transport protection, secret handling, revocation and audit must be specified and tested before enabling network writes.

## Planned repository layout

Only documentation, tests, CI and the planning artifacts exist in this foundation. The following paths are reserved proposals, not implemented modules.

<figure>

```text
 README.md / AGENTS.md / EDITORIAL.md
 docs/                  vision, architecture, claims, specs, decisions
 roadmap.json           canonical Remote stories and dependencies
 BACKLOG.md             derived using the Core renderer
 src/                   future gateway and acceptance/transport adapters
 examples/              future synthetic receipts and fixtures
 panel/                 future responsive supervision view
 test/                  conformance and disposable integration tests
 .github/workflows/     pinned Core-based verification and land gate
```

<figcaption>Start small; create a directory only when an accepted story needs it. No nested applications or package manager infrastructure by default.</figcaption>
</figure>

## Delivery and activation gates

See [roadmap](../roadmap.json). TR-2 defines the Core boundary. TR-3 makes a manual GitHub-first turn reviewable. TR-4 models transactional acceptance. TR-5 tests network authority. TR-6 models the bridge and partitions, TR-7 proves one adapter, TR-8 prototypes read-only mobile supervision, and TR-9 validates the combined journey. No live shared-state activation before relevant accepted Core consistency/retry/authority/fencing requirements are delivered and compatibility is tested.

Core dependencies are recorded as external prerequisites, not invented story IDs in the Remote DAG. A Core issue or draft PR is evidence of a requirement, not fulfillment. Mock/design work can proceed after refinement; live activation cannot. Preserve all prior Core reconciliation flags. No Core issue, branch, permission or roadmap is changed by this foundation.
