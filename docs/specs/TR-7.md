# TR-7 v1 · A person carries the proposal

A response arrives after the coordinator replaced a worker. Keep its
reference outside the adapter. Refuse its submission against the new turn.
[Issue #7](https://github.com/crbazevedo/turnmesh-remote/issues/7) covers only
the offline [manual path](../provider-capabilities.md).

## C1 · Opt in on the host

Use manualConversation(resolve, spent) from src/adapters/manual-conversation.mjs.
The [tests](../../test/remote-adapter.test.mjs) define the records. Publish a
static capability description. A person may request a proposal in ChatGPT.
The adapter never contacts a provider. Unsupported actions return unsupported
without consulting the host. Unknown versions and malformed requests are held.
All replies are v1 with liveAuthorized false.

Each well-formed supported request requires one fresh zero-argument lookup.
The trusted synchronous host supplies optIn equal to chatgpt-manual/v1 for
the current project and attempt, state active, and the exact TR-5 facts.
Only the assigned worker holding this attempt may proceed. Missing, revoked,
cancelled, expired, late or unavailable observations hold. The host determines
timeliness and preserves isolated evidence independently of adapter success.

## C2 · One versioned exchange

Accept only the exact plain JSON request fields below. Use the TR-5 identifier
and counter rules. A turn is the seven-field TR-5 target. A change to any
field invalidates a previously read turn. Return detached values.

| kind | Fields beyond v, kind and op | Decision |
| --- | --- | --- |
| read | None | Use TR-5 read on the observed target. Return the turn locally. |
| propose | turn | Require a fresh TR-5 read of this turn. Produce a minimal packet for a person. No write. |
| submit | turn, artifact | Require TR-5 submit on this turn and the exact verified result below. Simulate once. |

Table 1. Treat propose as local preparation. No new gateway action. A packet
cannot authorize a submission. The host independently verifies every returned
artifact and binds a unique submission op to its reference, worker principal
and full turn. The fixture models that binding as result with verified true.
A submission op identifies one immutable result. Require an explicit simulate
mode, submit scope and external owner proof for that exact TR-5 command.
The host shares a private spent Set per project across sessions. Only a
successful simulation consumes an ID. Hold retries and changed reuse.

## C3 · Evidence and limits

Use Node 22 or later. Run `node --test test/remote-adapter.test.mjs`. Expect
a missing adapter before admission. Require all named cases at delivery.
Check C1 permissions and limits, C2 exact binding and replay, C3 stale and
cancelled work, missing authorization, revocation and unknown quota.

Core #189 and #206 inform routing and authority. #191 and #207 require
honest stop status and fresh attempt evidence. The historical pin stays
fixed. No acceptance, execution, provider telemetry, publication or live
authority follows. Disable consent to hold new requests. Revert the adapter
before its admission. Preserve pending artifacts for separate reconciliation.
