# Can a person keep a commitment when access changes?

Study registration for [TR-57 v3](../specs/TR-57.md), not a study result.
The owner has not authorized participant recruitment or live integrations
in this slice. No human observations have been collected.

## Existing evidence (separate synthetic exercises)

| Source | Observation | Does not establish |
| --- | --- | --- |
| [TR-9](https://github.com/crbazevedo/turnmesh-remote/blob/d639ee49e8752dd855955ab48753caa635f55801/docs/research/hybrid-validation.md) | 102 first-use steps in each arm; 48-step batch hypothetical | Hybrid user advantage |
| [TR-58](https://github.com/crbazevedo/turnmesh-remote/pull/64) | Private directory and binding-change scenes | Real account identity or consent |
| [TR-59](https://github.com/crbazevedo/turnmesh-remote/blob/591a4c7ee6ea76c9fd7e28b487e72a32798d4190/docs/research/hybrid-handoff.md) | 5 claims and 8 holds per route; 13/6/6/2 total carries and 5/5/5/2 on accepted cases | Human effort, draft completion or connector availability |
| [Core #321](https://github.com/crbazevedo/turnmesh/issues/321) | Proposed at registration, then delivered as a [synthetic impact preview](https://github.com/crbazevedo/turnmesh/pull/336) in [Core b554289](https://github.com/crbazevedo/turnmesh/commit/b55428928d8a71b336909de7d178e6634d9c7d8c) | Account access, an operational binding, a new CI pin or a Remote interface |

## Planned observations

Two cohorts, ten participants each, two arms per participant and two
phases per arm: up to 80 phase observations if all planned trials are
consented and completed. Balance the two orders within each of five
recovery contexts. Include the control; first use includes setup.
Count actions and elapsed time as defined in the specification.

| Measure | Newcomer manual | Newcomer guided | Builder manual | Builder guided |
| --- | --- | --- | --- | --- |
| Consented starts, by phase | — | — | — | — |
| Verified first drafts within 600 s | — | — | — | — |
| Correct explanations | — | — | — | — |
| Recovery by deadline | — | — | — | — |
| Median interventions, matched recoveries | — | — | — | — |
| Median interventions, all starts | — | — | — | — |
| Withdrawals and missing, by phase | — | — | — | — |
| Stop-rule violations | — | — | — | — |

A dash means unmeasured, not zero. No success rate, user-time advantage
or safety claim is available. Report paired recovery differences, phase
and period effects, denominators, missing observations and uncertainty.
The study fails or remains inconclusive under the registered thresholds;
do not reinterpret the synthetic relay counts as observations.

## Offline verification boundary

The [manifest](../specs/TR-57-cases.json) includes 13 expected scenes.
The oracle tests in test/personal-continuity.test.mjs check the registered
expectations and reject altered copies. This is fixture validation,
not execution of an interface or authority. The interactive mock and
observed study remain separate work. Run the focused suite, TR-58 and
TR-59 tests, and pinned foundation before integration.
