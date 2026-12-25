# TR-1: product and repository foundation

Design-only story. [Source issue #1](https://github.com/crbazevedo/turnmesh-remote/issues/1). Core reference: [d465a071567fae86f64e1f72f5c44b61b3ab6d28](https://github.com/crbazevedo/turnmesh/tree/d465a071567fae86f64e1f72f5c44b61b3ab6d28). The Core replan PR #214 is pending; its requirements are not implemented guarantees.

## Acceptance
- C1: A clear user journey, differentiation hypothesis, optional local/remote/hybrid adoption, goals, non-goals, and limits.
- C2: A proposed versioned Core boundary, single acceptance authority, scoped delegation, partition/reconnection behavior, turn identity, protected evidence and human gates.
- C3: Agent and editorial contracts consistent with Core, planned layout, decision rights and licensing status. No runtime, deployment or provider credentials.
- C4: Issue-backed roadmap with bounded provisional contracts, pending refinement, external prerequisites and exact generated backlog. Use the pinned Core validator, renderer and land gate; independent review before landing.

## Test matrix
| Criterion | Check |
| --- | --- |
| C1 | T1: README and vision disclose design status, goals, non-goals and adoption modes. |
| C2 | T2: architecture states acceptance/partition/authority invariants and claims are classified. Review the design for consistency; text checks are not an implementation proof. |
| C3 | T3: local document links resolve, editorial and agent contract retain Core constraints, no product entry point is claimed. |
| C4 | T4: Core validates and renders the roadmap; issue identities, contract admission, dependency graph, pending refinement and external blockers are checked. Negative tests reject a cycle, missing edge target, and unrefined ready entry. |

Spec and tests precede the charter and intake delta (RED expected on the seed). CI runs with the pinned public Core checkout, not a runtime dependency. No Mac, live state, quota, slot or provider check is available here. No merge exception is inherited. The initial README seed is an explicit empty-repository bootstrap, not delivery. Rollback: revert the foundation PR; retain the seed and issue evidence. Any future runtime capability needs its own spec and tests. The owner must approve the licensing choice and any live deployment separately.
