<p align="center">
  <img src="docs/assets/hero.svg" width="100%" alt="DevSherlock: from production incident to root cause, with receipts. A magnifier scans a stack trace, passes the symptom in the connection pool and stops on the real source.">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Atlassian%20Forge-0052CC?logo=atlassian&logoColor=white" alt="Atlassian Forge">
  <img src="https://img.shields.io/badge/Rovo%20agent%20%2B%20MCP-6554C0" alt="Rovo agent and MCP">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/tests-68%20passing-36B37E" alt="68 tests passing">
  <img src="https://img.shields.io/badge/license-MIT-lightgrey" alt="MIT license">
  <img src="https://img.shields.io/badge/Codegeist-2026-FF5630" alt="Codegeist 2026">
</p>

# DevSherlock

**From production incident to root cause, with receipts.**

<!-- Demo GIF: export docs/assets/demo.gif from your recordings, then uncomment the next line.
<p align="center"><img src="docs/assets/demo.gif" width="100%" alt="Clicking Investigate on a Jira incident: DevSherlock ranks PR #1 as the cause, cites its evidence and shows rejected claims."></p>
-->

DevSherlock is an [Atlassian Forge](https://developer.atlassian.com/platform/forge/) app that investigates a production
incident filed in Jira and finds the change that most likely caused it. Every claim links to its evidence, a second AI
pass rejects claims the evidence doesn't support, and nothing is written to Jira until a person clicks approve.

Built for [Codegeist 2026](https://codegeist2026.devpost.com/), Atlassian's hackathon, in the **Apps for Software Teams**
category, entered for the **Best Agents** and **Best app with Atlassian MCP** bonus prizes.

## What it does

- **Gathers evidence** from the incident, similar past incidents, Confluence postmortems and runbooks, and Bitbucket pull
  requests merged in the 72 hours before the incident. Each item gets an ID (`E1`, `E2`, …) and a link.
- **Ranks the suspects** by comparing each diff with the files and lines in the stack trace, plus timing and change risk.
- **Writes root-cause hypotheses** with Claude Sonnet (Forge LLMs). Every claim must cite evidence IDs.
- **Checks its own work.** Code confirms that every cited ID exists, and a separate verifier call tests each claim against
  the evidence. Claims that fail are shown in a **rejected** list with the reason, not silently dropped.
- **Suggests a fix** as a patch, and posts the root cause as a Jira comment only after a person approves it. Approved
  writes are logged.

You can use it in three places:

1. **Jira issue panel** (UI Kit): investigate, see ranked hypotheses, the evidence ledger, rejected claims, and approve.
2. **Rovo agent** with two actions and three skills (investigate, find similar incidents, draft a postmortem).
3. **MCP tool** (`rovo:mcp`): a read-only `get_case` tool for Rovo Studio, Claude Code, Cursor and other MCP clients.

## Architecture

<p align="center">
  <img src="docs/assets/pipeline.svg" width="100%" alt="The investigation pipeline: fingerprint, gather evidence, score, hypothesize, verify (rejected claims are shown), remediate, then a person approves.">
</p>

How the pieces connect:

```mermaid
flowchart LR
  subgraph Entry["Entry points"]
    P["Jira issue panel<br/>(UI Kit)"]
    A["Rovo agent<br/>actions + skills"]
    M["MCP tool<br/>get_case (read-only)"]
  end

  P -- start --> R["Resolver / action<br/>reads Jira + Confluence as the user"]
  A -- start_investigation --> R
  R -- case ID within seconds --> Q[["Forge async queue"]]

  subgraph Engine["Investigation engine (queue consumer)"]
    F["fingerprint<br/>exception, stack frames"] --> G["gather<br/>evidence E1…En"]
    G --> S["score<br/>heuristics, no AI"]
    S --> H["hypothesize<br/>Claude Sonnet, cited claims"]
    H --> V["verify<br/>IDs + verifier call"]
    V --> X["remediate<br/>fix patch, steps"]
  end

  Q --> F
  BB[("Bitbucket<br/>public demo repo")] --> G
  X --> K[("Forge KVS<br/>case state, audit log")]
  K --> P
  K --> M
  K --> A
  P -- "Post RCA comment<br/>(after approval)" --> J[("Jira comment<br/>+ audit entry")]
```

- **The AI sees only a short list.** Plain code does the searching and scoring, so the model sees only a short list of
  suspects, diff hunks and evidence snippets, never raw logs.
- **Replies are validated.** AI replies must match a zod schema. If ranking fails, DevSherlock falls back to the heuristic
  scores and says so.
- **Jira and Confluence permissions apply.** They are read as the signed-in user. Bitbucket is read from a public demo repo.

Code layout:

```
manifest.yml            Forge modules, scopes and egress
src/actions/            Rovo actions (also the MCP tools)
src/agent/skills/       rovo:skill playbooks (SKILL.md)
src/engine/             fingerprint, gather, score, hypothesize, verify, remediate, RCA comment
src/integrations/       Jira, Confluence, Bitbucket and Forge LLM clients
src/queue/              async consumer that runs an investigation
src/store/              case and audit storage (Forge KVS)
src/resolvers/          issue panel and admin page resolvers
src/frontend/           UI Kit issue panel and admin page
src/demo/               "Load demo data" (fictional company "Tessera Pay")
scripts/seed/           command-line seeding for a development site
tests/                  vitest unit tests
docs/                   decisions, judges' guide, Devpost text
```

## Install

You need an Atlassian Cloud site with Jira (Confluence optional, recommended) where you are an admin. You don't need a
Bitbucket account.

1. **Install.** Open the install link and choose your site:

   ```text
   https://developer.atlassian.com/console/install/5d1337ce-62f5-4848-8ee0-b41e55e7f770?signature=AYABeNG0pvn3tlBWfwJhOjwqjBkAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB337cKxFRax3w2GJflUU3IwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE1QzpZzlu%2BZiawB7wIBEIA7RdzUyP5APddVj7tOv72VwWyB7c12diJPPQ6X8AuL6S7qZBeN3wR1AME40SmyD0eVbm%2FlDkDyGk3SalkAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHVNWBuT7EU2eSCKvT6OVPrAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMOCwMSHsHaBs%2BNFhxAgEQgDuk7I88jrIvCFdGSSzyE6KtEPskQ89G04BFmLqMAMwNi5CD2CnkfDTTp5KO8JqfqYVwkD053CzjHn6JkgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAVggQ%2BA9EvU6OO6MdH3sZ8QAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw9Gb91Ma7j7eirM%2BwCARCAOwj0DN2LYmtbLjBBJuF%2F0hEOUlcmPtDQXcKu8a148TEXtZren%2F2WzKA6GtI%2FWw7YoqvCLhfrVGoNBP3lAgAAAAAMAAAQAAAAAAAAAAAAAAAAALL3ZPGNTog0paaXrIvF8pb%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLDwB8hAdNJ3wVhCnyE8Wwi6SgkNSsFT41ieKp3b0Zt7RJku6o6CCQQXA0QA7oQ2queENZBiYFkuJReKt%2F9H9ek3Rw%3D&product=jira&product=confluence
   ```

2. **Load the demo data.** In Jira, open **⚙ > Marketplace apps > DevSherlock** and click **Load demo data**. It creates
   its own demo project and Confluence space and doesn't change existing ones.
3. **Investigate.** Open the live incident it links to, open the **DevSherlock** panel and click **Investigate**.

Full steps, including the Rovo agent and the MCP tool, are in [docs/JUDGES_GUIDE.md](docs/JUDGES_GUIDE.md).

## Develop and test

Requirements: Node.js 22 or later and the [Forge CLI](https://developer.atlassian.com/platform/forge/getting-started/).

```bash
npm install
npm run typecheck   # TypeScript check
npm test            # vitest unit tests (fingerprint, score, verify, RCA comment, demo data, ...)
```

To run your own copy, register it under your Atlassian account, then deploy and install it:

```bash
forge register      # gives the app a new ID in manifest.yml
forge deploy
forge install
```

The optional seeding script (`npm run seed`) reads its credentials from environment variables, never from files in the
repo. See the comment at the top of [scripts/seed/index.ts](scripts/seed/index.ts).

## Codegeist 2026

DevSherlock was built for Codegeist 2026, Atlassian's hackathon for apps built on Forge.

- **Category:** Apps for Software Teams.
- **Bonus prizes entered:** Best Agents and Best app with Atlassian MCP.
- **Demo data:** all fictional ("Tessera Pay").

Design decisions are logged in [docs/DECISIONS.md](docs/DECISIONS.md).

## License

[MIT](LICENSE)
