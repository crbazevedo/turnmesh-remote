# Core boundary v1 · Offline investigation

A reviewer opens a handoff from another session. The roadmap validates, but
the proposed Core build differs from the approved one. Stop before using it.
This [TR-2 decision](specs/TR-2.md) covers disposable files and simulated operations only.

## C1 · Compatibility decision

Use the [pinned package](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/package.json)
through Node (`turnmesh` maps to `src/cli.mjs`, 0.8.1, Node >=20). Keep the complete
[MIT notice](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/LICENSE)
with copies. The test checks identical license bytes before all five calls.

| Pinned surface | Observed result or limit |
| --- | --- |
| `roadmap validate` on the Remote document | Exit 0 with ok true and no errors. A self-cycle returned exit 1 with ok false. |
| `roadmap export-md` | Exit 0. Output matched BACKLOG.md byte for byte. |
| `admit` with TR-2 and its contract | Exit 0 with action admit. Empty object returned exit 1 and clarify. This checks shape only. |
| `review-triage`, `outcome`, `land-gate` | Coordinator tools for findings, bookkeeping and scope. Keep them outside the adapter interface. |
| `roadmap.mjs`, `contract.mjs`, `land-gate.mjs` | Internal validation, admission and history checks. No cross-version export guarantee. |
| `coordinator.mjs`, `events.mjs`, `adapters.mjs` | Local leases, event projection and process invocation. No remote writer or provider rights follow. |

Table 1. Only the first three CLI operations are compatibility targets at this pin. [Source inventory](https://github.com/crbazevedo/turnmesh/tree/d465a071567fae86f64e1f72f5c44b61b3ab6d28/src).

Require the exact five-field profile in the [approved roadmap](https://github.com/crbazevedo/turnmesh-remote/blob/ce1bdb2bbadd0639f974f69c6c58451453b8c67e/roadmap.json).
Match version `remote-core/v1`, project `crbazevedo/turnmesh-remote`, repository
`crbazevedo/turnmesh`, revision `d465a071567fae86f64e1f72f5c44b61b3ab6d28` and use `fixture`.
Reject missing, extra or mismatched fields. Hold on unexpected bytes, output or exit.
Requalify a new revision separately. Never infer compatibility from the package version.

## C2 · Allowed results in the test double

| Channel and mode | Simulated capabilities | Boundary |
| --- | --- | --- |
| CLI, user-driven | read, propose | A person invokes the tool. |
| GitHub, cloud-task | read | Inspect task evidence only. |
| MCP, API-driven | read | Only an explicitly declared resource. |
| Conversation, user-driven | propose | A person carries the handoff. |

Table 2. Require enablement, scoped permission, freshness and an observation matching the operation.
The fixture assumes these inputs. It cannot verify an issuer, account, subscription or resource scope.

## C3 · Evidence and open questions

With Git, Node 24 and CORE_DIR pointing to the pin, run `node --test test/foundation.test.mjs`
from Remote. [TR-18](specs/TR-18.md) added the [focused suite](../test/core-boundary.test.mjs)
to that entry point after refinement. On the approved base all 16 tests passed.
Of 160 combinations, five returned fixture and 155 unsupported. The 36 additional
profile and capability checks returned incompatible or held. No provider calls.
Execution, submission, cancellation, approval, delegation and writes stay unavailable.
Actual provider support, quota, cost, latency, availability and stop status remain unknown.

The historical CLI lacks the [TMR-205 guard](https://github.com/crbazevedo/turnmesh/blob/2a6d8422703a6d7df01fbaa524b5fff0b197ad71/docs/specs/TMR-205.md).
Separately, its nine upstream tests passed at that observation. The guard matched
the [offline grant](../tools/admissions/TR-2.json) with synthetic records and refused
seven changes or omissions. Keep the coordinator comparison and land gate separate.
A handoff acknowledgement cannot establish authority. Require fresh review and reconciliation.

No Core change is needed for this investigation. Two upstream proposals remain distinct.

1. If another build needs support, publish a versioned CLI manifest with revision and output schemas. Test unknown fields and mismatched builds.
2. Before operational use, track enforcement under TMR-205 follow-up. Require isolated approval records and an independent observer on the same candidate as landing. Test revocation and replay.
