# TR-8 v1 · Check a draft on a phone

A reviewer found no issues. The local computer stopped reporting before the
owner saw the result. Can the draft land? Open panel/index.html in a browser
from a local copy. Read the hold, compare the evidence and expand the receipt.
This [exercise](https://github.com/crbazevedo/turnmesh-remote/issues/8) needs
no server, account, installation or connection. The owner decides elsewhere.

## First visit

Use the [synthetic receipt](../../examples/turn-receipt.json) from [TR-3](TR-3.md).
Show the task, attempt, draft, review event and CI run for one candidate. The
review is a comment. The review outcome is missing. Separate ready evidence
from pending gates and explain who can resolve the hold. Local reconciliation
remains pending. No project data comes from the device.

Use an invented snapshot on 14 May 2026. At 14:20 UTC, the 14:00 observation
is stale by the example's ten-minute freshness limit. The node has no usable
heartbeat. Its connection, stop status and quota are unknown. Do not infer
that work stopped or that capacity is available. The clock stays fixed.

## Approval belongs to a later slice

Keep [TR-5](TR-5.md) as the policy reference. Its simulator grants no authority.
Before offering approvals, require separate activation, an authenticated owner
with a current scoped session, and explicit confirmation of the exact operation
and evidence. The gateway must recheck identity, expiry, revocation, project,
task, base, contract, candidate, operation ID, revision and attempt epoch against
fresh authoritative facts. Refuse stale, changed, missing or replayed input.
Only the acceptance authority may commit atomically and return a durable receipt.
After uncertain delivery, reconcile that receipt before retry. A worker, review
comment or browser snapshot cannot act for the owner.

## Acceptance matrix

Run `node --test test/mobile-view.test.mjs` with Node 22. Before delivery set
`TR8_PROBE=1` to exercise the missing page. Otherwise the backlog test checks
its absence. For browser checks make Playwright available to Node outside this
checkout and set `TR8_BROWSER` to a local Chromium executable. No downloads.
The browser run is separate from the dependency-free foundation suite.

| Criterion | Cases in test/mobile-view.test.mjs |
| --- | --- |
| C1 | Receipt and freshness. Trace the evidence to the same draft and show the hold and unknowns. |
| C2 | Semantics and browser. Reflow at 320, 390, 768 and 1280 CSS pixels, large text, visible focus, touch, keyboard, expanded receipt and no remote requests. |
| C3 | Read only and later approval. Reject write controls, executable content and remote resources. Check the proposed decision boundary. |

Keep the [Core boundary](../core-boundary.md) unchanged. Core #206 informs
evidence handling. #193 is advisory. No runtime integration, native app,
service worker, notifications, installation prompt or localhost exposure.
Revert the page and guide changes together before reverting its admission.
