# One review request, four ways to hear about it

Four copies of the Friday request reach the owner. In all 24 arrival
orders the packet opened one prompt. Mail and chat could only notify.
No claim existed before the decision. One reviewer accepted responsibility.
The writer kept the draft. Run `node examples/hybrid-handoff.mjs` to see
the [example](../../examples/hybrid-handoff.mjs) on Node.js 22 or later.

## What changed for the person?

| Route | Accepted | Held | Decisions | All carries | Carries on accepted cases | Median µs | p95 µs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Manual | 5 | 8 | 5 | 13 | 5 | 81 | 332 |
| Mail | 5 | 8 | 5 | 6 | 5 | 121 | 400 |
| Chat | 5 | 8 | 5 | 6 | 5 | 119 | 369 |
| Connector | 5 | 8 | 5 | 2 | 2 | 86 | 348 |

Table 1. Counts cover the same 13 [cases](../specs/TR-59.md) per route.
Each accepted case needs one owner decision. The connector saves three
manual carries on those five cases. The other two need manual return
during an outage or unsupported direction. A duplicate and a lost reply
reuse the original input or history without another trip.

Mail and chat filter seven invalid notices before anyone carries a packet.
The manual baseline counts the person's attempt before validation. Missing
proof holds after a valid packet arrives. An earlier manual check could
narrow the gap. Compare the five successes separately. An inbox alone
saves no carries there. Keep manual return. Test an optional connector
with users before investing in managed accounts.

## How to read the result

Run `node examples/compare-handoffs.mjs` and the [acceptance tests](../../test/hybrid-handoff.test.mjs).
The [comparison](../../examples/compare-handoffs.mjs) found zero extra
effects, lost obligations or out-of-scope replies across 52 trials.
It checks the ledger, remaining writer, reply shape and denied reads.
Private receipt aliases identify the writer and proposed reviewer.
Only the owner handles the proposal. No messages went to a provider.

Local timing on Linux with Node 24.24.0 covered setup, faults and checks.
After warmup each route had 416 timed trials with rotating order and
nearest-rank percentiles. Times vary. Human effort per action, setup of
a real connector, provider support, latency and price remain unknown.
The host supplies identity and approvals. No real delivery was measured.
