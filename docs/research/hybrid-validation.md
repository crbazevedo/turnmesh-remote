# Would pairing a second computer save a trip?

A person has a draft to review and a separate check to collect. **Keep
manual carry as the baseline.** Pairing saved two trips per trial and cost
two setup steps. Neither arm lost a result in this in-memory exercise.
The [decision rule](../specs/TR-9.md) rejected further investment on this
evidence. It says nothing about other reasons to build a gateway.

## First use

| Path | Carry | Pair | Total | Accepted | Held |
| --- | ---: | ---: | ---: | ---: | ---: |
| Two manual packets | 102 | 0 | 102 | 39 | 9 |
| One manual packet and two nodes | 54 | 48 | 102 | 39 | 9 |
| Both jobs carried together, hypothetical | 48 | 0 | 48 | — | — |

Table 1. Counts across 24 independent starts per arm. A trip is one
direction. Both arms include three stale returns that require six extra
trips. A refused return still costs a step. Automatic retries cost no
operator steps. Equal weights are an assumption about actions.

The threshold was at most 36 steps, 25% below **both** alternatives.
It is unreachable by construction. A alone takes at least 48, even with
free pairing. Reusing a pair would leave 54 carry steps across these cases,
plus two steps if set up once. The batch is an optimistic lower bound.
We did not simulate its safety, recovery, latency or feasibility. Even
ignoring the batch, first use ties separate carry. No user study took place.

## What happened to the work?

| Fault on A | A accepted | B accepted | Observation in each arm |
| --- | ---: | ---: | --- |
| None | 3 | 3 | Different author and reviewer IDs |
| Partition | 3 | 3 | A refused, B finished before reconnect |
| Stale turn | 3 | 3 | Old submit held, fresh packet required |
| Replay | 3 | 3 | One result event per task |
| Lost reply | 3 | 3 | Exact retry matched the recorded receipt |
| Damaged image | 0 | 3 | Restore failed, copy retained |
| Missing proof | 0 | 3 | Publication held |
| Self-review | 0 | 3 | Reused principal refused |

Table 2. Seeds 17, 193 and 2027. Zero duplicate effects, lost artifacts,
stale acceptances, accepted self-reviews or live grants in either arm.
The original [draft](../../examples/turn-receipt.json) remains blocked.

The [fixture](../../test/fixtures/hybrid.mjs) maps the example project to P.
A counts sample values over 50 for a synthetic review. B sums the same
seeded input independently. Both paths use the manual adapter and policy
for A. B uses either a second manual exchange or the south reservation.
In the hybrid path B changes the bridge revision while A holds north.
The disconnected handle and the old request after reconnect both fail.
Changing a replayed artifact fails too. No stop signal is assumed.

Each job's ledger counts result events. A worker keeps an isolated copy
until that event. The bridge tests routing and reservations. These models
have no shared durable transaction. The fault schedule runs synchronously,
one injected failure at a time. It does not cover a crash between models.

## Reproduce

On Linux x64 with Node 22.24.0, from the repository root, run
`node --test test/hybrid-journey.test.mjs` then `node test/fixtures/hybrid.mjs`.
The [protocol](../specs/TR-9.md) and tests landed in [#53](https://github.com/crbazevedo/turnmesh-remote/pull/53)
before [admission](../../tools/admissions/TR-9.json) and measurement.

| Path | Samples | Median µs | p95 µs | Total CPU µs |
| --- | ---: | ---: | ---: | ---: |
| Manual | 720 | 150.007 | 327.514 | 210138 |
| Hybrid | 720 | 154.544 | 329.548 | 191160 |

Table 3. One run on January 1, 2027. One warm pass per arm, then 30 rounds
alternating order. Nearest ranks include trial setup, calls and assertions.
CPU includes batch timing overhead. Row equality is checked outside timing.
Reruns vary. These timings cannot establish a speed advantage.

Human time, provider cost, quota and reviewer independence are unknown.
Distinct IDs are simulated. Core #192 and #208–211 remain live holds.
Any real experiment requires separate authorization, compatible delivery,
fresh authority and recovery checks, and independent review.
