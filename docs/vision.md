# Vision and product contract

You are away from your development computer. A reviewer is available in one service, the author is in another, and the local tools may still be running. You should be able to see what is happening, authorize the next safe action and recover work without guessing who owns it.

## Vision

Make work portable across people, sessions, devices and execution environments while preserving the accepted task, evidence and decision authority. Remote extends Core; it does not replace a coding harness, GitHub or the local coordinator.

Initial audience: developers and small teams already using more than one AI harness. The first useful outcome is remote supervision and a reviewable handoff, not a new chat app. The product hypothesis is that continuity, independent review, resource-aware decisions and safe local/remote coexistence together reduce avoidable coordination work. Remote access or a mobile dashboard alone is not unique. Comparative benefit is unmeasured.

## Goals

- Start with GitHub-first, user-mediated turns and auditable receipts; work even when a development machine is unavailable, within explicitly supported remote capabilities.
- Preserve accepted intent, task identity, scope, review evidence and progress across sessions. Show where the next allowed action belongs.
- Concurrent work on an enrolled project requires one verified acceptance authority, disjoint authorized scopes and confirmed or conservatively reserved capacity. Keep artifacts after failures; refuse unsafe acceptance.
- Reuse Core contracts, statuses, workflows, routing rules and checks. Separate network concerns from deterministic policy.
- Support opt-in adapters and report capabilities honestly. Prefer user-authorized existing interfaces to requiring another subscription. API usage and chat subscriptions are not interchangeable.
- Make supervision accessible from a mobile browser first. Present actual evidence, pending approvals, data freshness and uncertainty; keep the phone out of the critical execution path.

## Non-goals

- A replacement for ChatGPT, Claude, Gemini, Muse, Codex or their native execution environments.
- A universal model invocation API, shared subscription pool, unofficial account automation, or automatic discovery of provider quota/cancellation.
- A mandatory cloud account, new canonical tracker, fork of Core, or runtime dependency added to Core.
- Two independent coordinators with write authority over the same project. Lease expiry alone is not permission to retry an external action.
- A distributed filesystem, automatic semantic merge solver, exactly-once external execution promise or privileged-worker sandbox guarantee.
- A native iOS application, managed SaaS, continuous autonomous supervision, paid deployment or marketing claim in the foundation.

## Adoption modes

| Mode | Proposed experience | Authority |
| --- | --- | --- |
| Local only | Existing Core, no Remote installed | Local Core state; no network dependency |
| GitHub-first manual turn | A person carries a receipt and an exact revision | The project owner decides whether to integrate after the required review and checks. GitHub stores the evidence. No shared gateway is active. |
| Remote only | Browser/conversation sessions and remote artifacts; local computer not required for supported tasks | One explicitly configured Remote authority |
| Hybrid | Paired local nodes and remote sessions participate in the same project | One acceptance authority; coordinator roles are scoped delegates |

Remote-only and hybrid modes require explicit activation. Disabling Remote must leave a standalone Core project usable; detaching a project with outstanding delegated work requires a reviewed reconciliation, not a silent transfer of authority. Self-hosting is the preferred first deployment hypothesis. Hosted operation, identity provider, storage technology and pricing are undecided.

## A demonstration worth building

A person submits a task from a phone; a remote session returns a draft and a different provider reviews the pinned commit. A local harness works on a disjoint task. Disconnect the local node, deliver an old result, then reconnect. Show what is accepted, refused or quarantined and why, without claiming a lost connection stopped a process.

First prove the journey with disposable state and stand-in agents. Before a live trial, record the Core revision, supported adapter capabilities, costs, permissions and test matrix. Compare against a manual workflow on equivalent tasks: accepted work, duplicate effects, stale results accepted (must be zero in the tested boundary), lost artifacts, rework, review independence, intervention count and measured latency/cost. Record negative results and the limits of synthetic evidence. No adoption or performance claim until measured.
