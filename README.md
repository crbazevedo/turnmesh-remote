# TurnMesh Remote

You start a task on your phone. An agent reviews it in another service while your computer works on a different task. The computer disconnects. Which result is still allowed to land?

TurnMesh Remote is a proposed optional extension of [TurnMesh Core](https://github.com/crbazevedo/turnmesh). It aims to connect remote sessions and local harnesses without making a cloud service mandatory or giving two coordinators the same authority.

**Status: design only.** No runtime, gateway, provider adapter, hosted service or mobile app exists here yet. The examples are proposed journeys, not demonstrations of working integration.

## Start here

- [Vision, goals and non-goals](docs/vision.md)
- [Architecture and proposed repository layout](docs/architecture.md)
- [Agent contract](AGENTS.md) and [editorial principles](EDITORIAL.md)
- [Claims and limits](docs/claims.md)
- [Roadmap](roadmap.json) and its [generated backlog](BACKLOG.md)

Core remains usable on its own. No installation or migration is required for its users. Remote development will follow versioned interfaces and independent review; support for any provider or deployment remains to be demonstrated.

The proposed license is MIT, consistent with Core. The owner must confirm it before release; this design draft does not grant a new license.
