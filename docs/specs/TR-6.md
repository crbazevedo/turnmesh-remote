# TR-6 v1 · Reconnect a paired node

A laptop loses its connection just after submitting work. The second node
wants the same scope. Can it start? Can the laptop recover its receipt?
[Issue #6](https://github.com/crbazevedo/turnmesh-remote/issues/6) models one
enrolled project P with one in-memory acceptance authority and two delegates.

## C1 · Outbound only

The [fixture](../../test/local-bridge.test.mjs) defines the API. Only the
trusted host calls federation(true), pairs a node, opens its outbound channel
with connect, disconnects it, rotates authority, confirms process stop or
inspects custody. Other settings return null. No imports from Core, listener,
socket, file transfer, provider or execution. Standalone Core has no dependency.
Pairing grants A north and shared, B south and shared. These are fixed task
identities with immutable base and intent. Each has one exclusive resource.
Each node has one slot. Only the host can issue a new channel. Reconnecting
invalidates all earlier channels for that node. Workers receive only snapshot
and send. No request selects the caller or confirms a stop.

Snapshot returns the exact v1 fields in the tests or null. Send echoes the
whole snapshot plus kind, op and, for submit only, an opaque artifact ID.
Inputs are plain JSON with exact own fields. IDs use one or more ASCII
letters, digits, dots, underscores or hyphens. Counters are nonnegative safe
integers. Return a detached v1 receipt or null. Never authorize live work.

## C2 · Partitions and competing work

Serialize new decisions at the authority. Match node, scope and the full
current snapshot, including project revision, term and scope epoch. Claim
requires free resources and an unfinished task. Advance its epoch. Submit
requires the current holder, its original term and an unfinished task. Model
accepted evidence once per task. Assume the host has separately verified
evidence and intent. No publication follows. Advance the project revision
once per successful command, confirmed stop or authority rotation.

Disconnect holds the reservation. The node can keep isolated artifacts,
but cannot claim or accept shared work. Other connected nodes may still work
on disjoint tasks. Rotation advances the term and invalidates every channel
without releasing any slot. Even a fresh channel cannot complete an old-term
attempt. Only a trusted observation of stop for the exact node, scope and
epoch releases a reservation, even after acceptance. A stopped attempt
cannot submit. An unfinished task can then be reassigned.

## C3 · Reconciliation

Keep each distinct well-formed scoped submission locally by actor and full
command, including disconnected, late and conflicting work. Retention grants
no rights. The host can inspect detached references. Reconnect to reconcile.
A current channel can recover the original receipt by repeating the same
operation ID, actor and command in any field order. This is history only,
even across rotation. Reject changed reuse project-wide. Refusals consume
no ID. Obtain a fresh snapshot before proposing new work. Hold uncertain
effects for investigation. Never copy live logs, pointers or lease material.

This combines the [ledger](TR-4.md) and [gateway](TR-5.md) assumptions in a
model. It does not integrate their runtimes. Core #190/#191 motivate fencing
and explicit stop, #201/#202/#207 consistency, replay and stale results.
Real pairing, durable custody, capacity, external writes and atomic storage
remain untested. Unmanaged writes need separate isolation and reconciliation.
Core #192 and #210 still gate live use. Disable the simulation and discard
only disposable state. Revert delivery before its admission.

Run `node --test test/local-bridge.test.mjs` on Node 22 or later. Expect a
missing module before admission. Require every named C1–C3 case after delivery.
