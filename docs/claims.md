# Claims and sources

Evidence follows the [Core claims discipline](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/docs/claims.md). Baseline Core: [d465a071567fae86f64e1f72f5c44b61b3ab6d28](https://github.com/crbazevedo/turnmesh/tree/d465a071567fae86f64e1f72f5c44b61b3ab6d28). This table records what is implemented in Core, what is proposed for Remote, and what remains unknown. The design does not certify a new capability.

| Statement | Status | Source and limit |
| --- | --- | --- |
| Core has local coordination, contracts and replayable task records | Implemented in Core | [coordinator](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/src/coordinator.mjs), [events](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/src/events.mjs), [contract](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/src/contract.mjs); local locking is not a distributed transaction |
| Core can plan/check task worktrees and review gates | Implemented in Core | [runner](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/src/runner.mjs), [land gate](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/src/land-gate.mjs); worktree is not a security sandbox |
| A local supervision panel exists in Core | Implemented in Core | [panel](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/docs/panel.md); the panel is local-only and can change local settings; it does not establish remote access |
| A remote GitHub-first review process can be human-mediated | Demonstrated for Core workflow | [PR #200](https://github.com/crbazevedo/turnmesh/pull/200) with independent provider review, CI and owner-authorized merge; no live distributed coordination proved |
| Concurrent local/remote coordination, transactional turns and scoped federation | Proposal | [Architecture](architecture.md), issues TR-4 to TR-6 and TR-9; no runtime yet |
| Existing mobile conversations, GitHub and MCP may carry requests | Proposal; provider capabilities unknown | TR-2 and TR-7 must verify official interfaces, permissions, subscriptions and actual behavior before claiming support |
| Mobile supervision | Proposal | TR-8; no app, endpoint or live dashboard |
| Core independence and optional adoption | Design requirement | [Vision](vision.md), not tested against a deployed extension |
| Safe recovery, cost benefit, routing efficacy and competitive advantage | Unknown | TR-9 benchmark and Core prerequisites; no measured result or superiority claim |

Do not promote a proposal to an implemented claim until there is a versioned acceptance test, an independent review and an actual delivered artifact. Unknown provider capabilities stay unknown. The design documentation and its conformance checks do not count as runtime implementation.
