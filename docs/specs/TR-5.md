# TR-5 v1 · Decide access offline

A worker submits a result after reassignment. Its old approval still names
the project. The policy must refuse it at the current attempt epoch. [#5](https://github.com/crbazevedo/turnmesh-remote/issues/5)
tests synthetic decisions in one synchronous process. No request reaches a
network, provider, ledger, token service or approval system.

## C1 · Who decides

A trusted host constructs `gateway(resolve, spent, mode)`. Each call to
`decide(request)` reads one fresh snapshot from `resolve()` with no arguments.
Only the host chooses the authenticated connection, mode and project. The
[test fixture](../../test/gateway-policy.test.mjs) defines the exact records.
Use plain JSON data with own fields. Identifiers are nonempty ASCII letters,
digits, dot, hyphen or underscore. Counters are nonnegative safe integers.

The session must be authenticated, unrevoked, current in generation, unexpired
at trusted time and scoped to this project, task and action. Require a distinct
principal for each role. Match the session to that assignment. Every role may
read with scope. Default to read only. Only explicit host mode `simulate`
allows the following additional decisions. Deny unknown modes and operations.

| Role | Additional simulation | Constraint |
| --- | --- | --- |
| owner | approve | Explicit human intent for this exact operation |
| coordinator | assign | Free reservation |
| worker | claim, submit | Free to claim, current holder to submit |
| reviewer | review | Separate from worker and owner |
| evidence-publisher | attest | Report only, no acceptance rights |

## C2 · Bind each decision

Match project, task, base, contract, candidate, revision and epoch to the
authority snapshot on every request. Reject extra fields. All simulations
require a verified external owner decision bound to the exact request and
principal. For approve this models a human confirmation outside the agent.
References are opaque. The host supplies verified facts independently of
prompts, GitHub comments and provider reports. Refuse missing or invalid
evidence. Only the authority could commit, after rechecking all facts.

The host shares a private Set of spent operation IDs for this project across
sessions and rotations. Consume an ID once on a successful simulation.
Refuse replay or changed reuse. Reads and refusals consume nothing. A decision
is neither a receipt nor a retry of a ledger command. Always return
`liveAuthorized: false`. No restart or multi-process guarantee.

## C3 · Deployment boundary

Return only the decision and minimal audit fields. Record validated actor,
action, revision and epoch on success. Use an opaque denial for other callers.
Keep rejected inputs out of logs. A future deployment would need authenticated
encrypted transport, scoped short-lived credentials from a managed secret
store, immediate revocation checks, rotation with generation invalidation,
rate limits and a separate tamper-evident audit sink with restricted access
and retention. Correlate failures there using trusted host metadata. Exclude
tokens, prompts, artifact contents and raw provider payloads. Verify provenance
and freshness outside worker control. Keep network writes disabled pending a
separate deployment decision, durable replay handling, current Core evidence
including #208 and atomic integration with the [TR-4 authority](TR-4.md).
Roll back the simulation before its admission. Discard only disposable state.

## Acceptance

Run `node --test test/gateway-policy.test.mjs` on Node 22 or later. Require
all named cases. C1 covers scoped reads and the complete role matrix. C2
covers rejected mutations, approval binding, fencing and replay. C3 covers
rotation, revocation, unavailable authority and minimal output. Before
admission expect a missing module. No operational capability follows.

Design references include OWASP guidance on [authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html),
[secret lifecycle](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
and [logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).
