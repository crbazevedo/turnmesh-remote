# One conversation, one proposal

A worker asks for a second opinion on a candidate. While the person reads
the reply, the task changes hands. The reply may still be useful. It cannot
advance the new attempt. [TR-7](specs/TR-7.md) rehearses this handoff offline.

## Interface decision

Official OpenAI documentation checked on 2027-01-01. These pages describe
interfaces. They do not establish availability or permissions for any account.

| Path | Published behavior | Decision for this experiment |
| --- | --- | --- |
| [ChatGPT conversation](https://help.openai.com/en/articles/12677804-getting-started-with-chatgpt) | A person sends a message and reads the reply. Tool access depends on the account and environment. | Selected. Require fresh owner opt-in. A person controls what is shared and returns a proposal. |
| [Codex Cloud](https://learn.chatgpt.com/docs/cloud) | Cloud tasks can check out repositories available through a connected account. | No repository connection or task dispatch. Both require a separate assessment. |
| [MCP through the Responses API](https://developers.openai.com/api/docs/guides/tools-connectors-mcp) | Data sharing requests approval by default. A server can also require authentication. | No server, authorization flow or API calls. A tool approval could not establish task authority. |

Table 1. [API and ChatGPT billing](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform)
are separate. No entitlement, spend, capacity or quota follows from a chat.

## Manual boundary

Start with the [Core skill and pinned CLI](core-boundary.md). Keep the
[GitHub turn](remote-turn.md) for review, evidence and landing. Only a person
can carry a proposal between the conversation and the local workflow.
A scoped read returns the current turn locally. A proposed packet contains
only a version, task and candidate aliases and an operation ID. Use disposable
aliases. Keep private context, prompts, credentials and approvals out of it.

The host holds the response separately and checks its provenance and target
before assigning an artifact reference. Only the [simulated gateway](specs/TR-5.md)
can authorize a simulated submission. No provider read of TurnMesh, invocation,
automatic submission, cancellation or approval is exposed. Quota, availability,
cost and process stop remain unknown. An abandoned turn proves no cancellation
at the provider. Keep late artifacts isolated. Reconcile before retrying.

The [fixture](../test/remote-adapter.test.mjs) uses synthetic host observations.
No real chat, service, account, transport or persistent replay protection is
tested. Actual use needs fresh evidence and separate owner authorization.
