# TR-9 v1 · Is a second node worth the handoffs?

A draft needs a review. There is also a separate local task. Should
a person carry both results or pair a second computer? Compare the
manual [exchange](TR-7.md) with one using the [bridge](TR-6.md).
This test can reject a reason to invest. It cannot approve a rollout.

## C1 · Paired comparison

Use the [synthetic turn](../../examples/turn-receipt.json) as the identity
source for the reviewed draft. Keep its approval blocked. B produces an
independent check artifact. For each seed (17, 193, 2027) run the same
two jobs and faults in both arms. Vary the work by seed. Use the same
single-task [ledger](TR-4.md) semantics for counting result events. Each
job has its own ledger. An accepted result here is an artifact in a model.
It grants no review approval, publication to a service or merge.

Manual uses a TR-7 proposal and submission per job. Hybrid keeps that path
for A and uses paired A/north and B/south with disjoint reservations.
B can finish while A is disconnected. Count one modeled operator step per
manual packet carried out and back, including held submissions. Report
pairing separately, one step per paired node. Include a competitive
counterfactual where a person carries both jobs together in two steps.
No timing or safety measurements for that hypothetical batch.

## C2 · Predeclared fault oracle

| Fault on A | Required observation | Results A + B |
| --- | --- | --- |
| clean | One distinct reviewer and one artifact per job | 2 |
| partition | Refuse A offline. Complete B. Reconnect and retry with fresh state | 2 |
| stale | Reject the old turn after a revision change. Revalidate before retry | 2 |
| replay | Repeat delivery without adding an effect | 2 |
| lost-ack | Resolve an uncertain ledger response by exact replay | 2 |
| corrupt | Reject a damaged image. Keep the artifact isolated | 1 |
| refused | Withhold owner proof and refuse publication | 1 |
| self | The author cannot supply the required review | 1 |

Table 1. Every row must retain both produced artifacts, including holds.
For the bridge reject a disconnected handle, a stale post-reconnect request
and changed reuse. No unavailable process is assumed stopped. Check effects
by reading the ledger history. Expose failed assertions, never drop a pair.

## C3 · Decision and measurement

First require the exact counts, no duplicate effects, no lost work, no
self-review acceptance and no live grant. Stop on any violation. Consider
additional product trials only with equal safety and at least 25% fewer
operator steps than both separate and batched carry, including first pairing.
Otherwise retain manual carry as the baseline. This answers [#15](https://github.com/crbazevedo/turnmesh-remote/issues/15)
only for the comparison. No economic or competitive claim follows.

On Node 22 from a checkout run `node --test test/hybrid-journey.test.mjs`.
Before delivery set TR9_PROBE=1 to exercise the missing fixture. Then run
`node test/fixtures/hybrid.mjs`. Warm each arm once, alternate first arm
for 30 rounds of all 24 pairs, and report median and p95 elapsed microseconds
per two-job trial (nearest rank) and total process CPU time per arm.
Compare deterministic rows separately. Clock time measures only local
model calls and assertions. Human time, provider cost, quota and actual
reviewer independence are unknown. Set those fields to null.

[Core #193](https://github.com/crbazevedo/turnmesh/commit/2b513bd970ea239a20a8ee632b783f6bd56f5918)
informs the design. The historical pin stays fixed. A real trial needs
delivered and compatible Core #192, #208, #209, #210 and #211, fresh
authority and recovery checks, independent review, explicit owner permission
and a separate story. No real Mac, secrets, providers or shared state.
Revert results and fixture before the admission, then this protocol.
