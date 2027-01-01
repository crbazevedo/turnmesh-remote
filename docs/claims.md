# Claims and sources

Evidence follows the [Core claims discipline](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/docs/claims.md). Baseline Core: [d465a071567fae86f64e1f72f5c44b61b3ab6d28](https://github.com/crbazevedo/turnmesh/tree/d465a071567fae86f64e1f72f5c44b61b3ab6d28). This table records what is implemented in Core, what runs offline in Remote, what remains proposed, and what remains unknown. The design does not certify a new capability.

| Statement | Status | Source and limit |
| --- | --- | --- |
| Core has local coordination, contracts and replayable task records | Implemented in Core | [coordinator](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/src/coordinator.mjs), [events](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/src/events.mjs), [contract](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/src/contract.mjs). Local locking is not a distributed transaction |
| Core can plan/check task worktrees and review gates | Implemented in Core | [runner](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/src/runner.mjs), [land gate](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/src/land-gate.mjs). A worktree is not a security sandbox |
| A local supervision panel exists in Core | Implemented in Core | [panel](https://github.com/crbazevedo/turnmesh/blob/d465a071567fae86f64e1f72f5c44b61b3ab6d28/docs/panel.md). The panel can change local settings. It does not establish remote access |
| Human review and receipt comparison | Manual exercise | [Instructions](remote-turn.md), [synthetic receipt](../examples/turn-receipt.json) and [test](../test/remote-turn.test.mjs). [Core PR #200](https://github.com/crbazevedo/turnmesh/pull/200) is a historical example of review. The owner decides acceptance. |
| Transactional turns and replay | Offline model | [Ledger](../src/turn-ledger.mjs) and [test](../test/turn-ledger.test.mjs) exercise local state and recovery. |
| Policy checks on a proposed turn | Offline model | [Gateway policy](../src/gateway-policy.mjs) and [test](../test/gateway-policy.test.mjs) run without a network endpoint. |
| Disconnect and reconnect | Offline model | [Local bridge](../src/local-bridge.mjs) and [test](../test/local-bridge.test.mjs) use simulated nodes. |
| Human-carried proposal | Offline model | [Manual conversation adapter](../src/adapters/manual-conversation.mjs) and [test](../test/remote-adapter.test.mjs) use supplied evidence. |
| Federated execution | Proposal | [Architecture](architecture.md). Enrollment and shared writes remain disabled. |
| Provider services | Proposal | [Capabilities](provider-capabilities.md). A manual exchange establishes no API access or subscription rights. |
| Mobile supervision | Proposal | Live supervision and approvals remain proposed. The [static exercise](../panel/index.html) shows one synthetic decision with the receipt on demand. See the [phone checks](../test/mobile-experience.test.mjs). See the [TR-8 limits](specs/TR-8.md) and [view tests](../test/mobile-view.test.mjs). There is no remote endpoint or app. |
| Core independence and optional adoption | Design requirement | [Vision](vision.md). Deployment remains untested. |
| Production recovery, costs and routing benefits | Unknown | The [offline comparison](research/hybrid-validation.md) found no first-use step saving. It cannot predict provider costs, recovery in production or human effort. |

The [directory exercise](../examples/team-directory.mjs) uses [synthetic views](../examples/directory-view.mjs) and [consent cases](../test/team-directory.test.mjs). A trusted host supplies all identity checks. Real identity, account enrollment and communication remain untested.

A new implementation claim needs a versioned acceptance test, an independent review and a delivered artifact. Keep unknown capabilities explicit. A passing model test only establishes behavior in that model.
