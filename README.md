# TurnMesh Remote

Your laptop goes offline while a reviewer returns a result on GitHub. Can the next session accept the change? In a manual turn, the **project owner** decides after checking the contract, review and gates. A receipt lets a new session check the evidence. It grants no permission to merge.

TurnMesh Remote is an optional extension of [TurnMesh Core](https://github.com/crbazevedo/turnmesh). This repository has a manual exercise, a static browser example and four offline models. It has no deployed gateway, provider connection or mobile app. Core works on its own.

## Inspect a draft on a phone

Why is approval blocked when the tests passed? Open [panel/index.html](panel/index.html) from a local copy in a browser. The page works by itself, without a server or account. Expand **Inspect the turn receipt** to compare the candidate with the review and test evidence. The coordinator still needs to record the outcome. Only the project owner decides whether to merge.

This [read-only example](docs/specs/TR-8.md) uses a synthetic receipt and a fixed clock. It never connects to the local node or requests approval. The example shows how stale and missing observations differ.

## Check a receipt with Remote alone

From a checkout of this repository with Node.js 22, open the [synthetic receipt](examples/turn-receipt.json) and run the test below. No account, Core checkout, package installation or network connection is required.

```sh
node --test test/remote-turn.test.mjs
```

The examples compare a receipt with separately supplied facts and reject a mismatch. Follow [Recover a turn from GitHub](docs/remote-turn.md) to distinguish a verified result from a decision to land. The [manual adapter](src/adapters/manual-conversation.mjs) models a person carrying a proposal. It cannot contact a provider or approve work.

## Reproduce the foundation checks

For this separate suite, use Git and Node.js 22. The clone needs network access. Keep Core outside this checkout. From the Remote root, run the following in a shell with `set -e` so a failed check stops the sequence.

```sh
(
  set -e
  export CORE_DIR="$(mktemp -d)/core"
  pin=d465a071567fae86f64e1f72f5c44b61b3ab6d28
  git clone https://github.com/crbazevedo/turnmesh.git "$CORE_DIR"
  git -C "$CORE_DIR" checkout --detach "$pin"
  test "$(git -C "$CORE_DIR" rev-parse HEAD)" = "$pin"
  node --test test/foundation.test.mjs
  node "$CORE_DIR/src/cli.mjs" roadmap validate roadmap.json
  node "$CORE_DIR/src/cli.mjs" roadmap export-md roadmap.json | cmp BACKLOG.md -
  node "$CORE_DIR/src/secret-scan.mjs" .
)
```

CI uses this historical pin. The [Core boundary report](docs/core-boundary.md) separately records the observation at `2a6d8422703a6d7df01fbaa524b5fff0b197ad71`. Neither establishes compatibility with a deployed service.

## Read the evidence

- [Vision and adoption modes](docs/vision.md) and [architecture and recovery](docs/architecture.md)
- [Claims and limits](docs/claims.md) and [provider capabilities](docs/provider-capabilities.md)
- [Story specifications](docs/specs/), [roadmap](roadmap.json) and [generated backlog](BACKLOG.md)
- [Agent contract](AGENTS.md) and [editorial principles](EDITORIAL.md)
- [Historical admissions](tools/admissions/) and [foundation checks](tools/foundation-policy.json)

MIT is the proposed license. The owner must confirm it before release.
