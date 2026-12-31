# TR-2 v1 · Refine the Core boundary

A planner sees a successful Core delivery and tries to use that revision for a
remote turn. The delivery says nothing about which commands this checkout accepts.
[Remote #2](https://github.com/crbazevedo/turnmesh-remote/issues/2) needs a reproducible
compatibility check before any adapter work.

## C1 · Proposed interface

The [reference](https://github.com/crbazevedo/turnmesh/tree/d465a071567fae86f64e1f72f5c44b61b3ab6d28)
ships turnmesh 0.8.1, Node >=20, MIT. Retain the copyright and permission notice
with copies or substantial portions. Use the package bin `src/cli.mjs` via Node.
Only the following calls have a compatibility expectation at this exact pin.

| CLI input from a disposable checkout | Expected output |
| --- | --- |
| `roadmap validate roadmap.json` | Exit 0, JSON ok and empty errors. Reject invalid graphs on exit 1. |
| `roadmap export-md roadmap.json` | Exit 0, exact bytes of the generated backlog. |
| `admit` and one JSON argument with taskId and contract | Exit 0 and action admit for this shape. Empty object returns clarify and exit 1. |

Table 1. Offline probes. A shape check cannot admit live work. Hold on any unexpected exit or output.

Under `src/`, roadmap.mjs and contract.mjs implement these checks. Treat module
exports as internal, including adapters.mjs (local processes), coordinator.mjs
(local lock and lease) and events.mjs (history). The foundation imports some
helpers in tests. No runtime SDK or distributed authority follows from that.

The proposed `remote-core/v1` profile in TR-2 refinement binds project, repository,
full revision and use to this Remote project, Core pin and disposable fixtures.
Require exact equality before negotiation. Reject missing, extra or mismatched
fields, even a newer build with the same package version. Never fall back to main.
Use a trusted checkout for the CLI probes. The mock only compares identifiers.

## C2 · Capability negotiation in fixtures

| Channel | Mode | Maximum simulated operations |
| --- | --- | --- |
| cli | user-driven | read, propose |
| github | cloud-task | read task evidence |
| mcp | api-driven | read a declared resource |
| conversation | user-driven | propose a handoff carried by the user |

Table 2. Hypothetical examples. No row indicates actual provider support.

Match one channel, mode and operation. Require explicit enablement, scoped
permission, fresh evidence and an observed capability for that operation.
Allow only the intersection with Table 2. All other combinations are unsupported.
A positive result describes a fixture. No execution, submission, cancellation,
approval, delegation or live write is available. Keep cost, quota, availability
and stop status unknown. A subscription or chat transcript grants no API rights.

## C3 · Acceptance and remaining work

From the Remote root with Git, Node and CORE_DIR pointing to the trusted pin, run

```sh
node --test test/foundation.test.mjs test/core-boundary.test.mjs
```

Listing 1. Run both suites locally. The current CI workflow runs foundation alone.

- C1, pinned CLI and profile. Check identity, license, good and bad inputs and exact export.
- C2, mode matrix. Check every channel against every mode and operation.
- C3, refusal cases. Vary one condition at a time. Refuse incompatible versions,
  disabled or stale channels and unsupported effects. No provider calls.

TR-1 is complete. In [the prerequisite register](../../roadmap.json), Core #185,
#190 and #206 inform delivery, acknowledgement and trust limits. Check #205
against the selected revision before implementation. The delivery snapshot cannot
replace that check. Activation requires fresh authority and recovery evidence,
compatible revisions and separate human authorization.

Refinement covers this spec and the test file plus roadmap bookkeeping. Keep #2
in backlog pending admission and conflict checks. Delivery must record results,
remaining gaps and proposed upstream issues in `docs/core-boundary.md`. One
candidate if a stable interface becomes necessary is a machine-readable CLI
compatibility manifest with revision and output schemas. No Core changes here.
Stay within three files and 250 lines excluding bookkeeping. Revert the refinement
as a unit on drift and hold admission. No service, credentials or state migration.
