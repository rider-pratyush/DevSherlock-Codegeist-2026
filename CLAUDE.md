# DevSherlock — project rules for Claude Code

## What we are building
DevSherlock is an Atlassian Forge app for the Codegeist 2026 hackathon.
Tagline: "From production incident to root cause, with receipts."
Deadline: 22 Dec 2026, 12:00 PT (23 Dec 01:30 IST). Feature freeze: end of 20 Dec IST.

It investigates a production incident filed in Jira. It pulls evidence from Jira, Confluence and
Bitbucket (via Teamwork Graph and the Bitbucket API). It ranks suspect commits/PRs, writes
root-cause hypotheses where every claim cites evidence IDs, verifies those claims, and proposes a fix.
Write actions run only after a human clicks approve.

Category: Apps for Software Teams. Bonus prizes targeted: Best Agents (rovo:agent + rovo:skill +
actions), Best app with Atlassian MCP (rovo:mcp), Teamwork Graph (read via TWG API).

## Architecture (do not change without asking me)
Three entry points, one engine:
1. Rovo agent (`rovo:agent`) with actions + 3 `rovo:skill` playbooks.
2. Jira issue panel (UI Kit): timeline, ranked hypotheses, evidence ledger, approve buttons.
3. `rovo:mcp` module exposing read tools to Claude Code / Cursor / Rovo Studio.

Engine steps (each its own module under `src/engine/`):
1. `fingerprint` — regex/parse the incident: exception class, stack frames (file:line), endpoints,
   service, first-seen time. Haiku only to fill gaps.
2. `gather` — NO LLM. Change window (deploys/PRs/commits, 72 h before first-seen), similar past
   incidents (JQL), Confluence runbooks/postmortems (CQL). Every item gets an ID `E1`, `E2`, … plus a URL.
3. `score` — NO LLM. Heuristic score: time proximity, file overlap and line overlap between stack
   frames and diff hunks, change-type risk (config, migration, dependency bump, size), service match.
   Keep top 20.
4. `rank` — Sonnet "election": batches of ≤10 suspects, pick top 3 per batch, final round → top 5.
5. `hypothesize` — Sonnet, 2–3 runs, keep hypotheses that agree. JSON only.
6. `verify` — code checks every cited evidence ID exists; then a separate verifier prompt checks the
   claim against the cited text and flags symptom-vs-source confusion. Unsupported claims are moved to
   a `rejected` list (shown in the UI), never silently dropped.
7. `remediate` — revert/rollback suggestion, fix diff, regression-test outline, runbook steps.

Long work runs in an async queue consumer (`@forge/events`), chained step by step, case state in
Forge SQL or KVS. The Rovo action / MCP tool `start_investigation` returns a case ID within seconds;
`get_case` returns progress and results.

## Non-negotiables
- Every hypothesis field `claims[]` has `evidence: ["E3","E7"]`. A claim without evidence is invalid.
  Validate LLM output with a JSON schema (zod); on failure retry once, then fall back to the
  heuristic ranking alone.
- The LLM never sees raw telemetry dumps. Only the fingerprint, evidence snippets and diff hunks.
- No write to Jira, Confluence or Bitbucket without an explicit approval click. Log every write
  (who, what, when) to the audit table. MCP tools are read-only.
- Use Forge LLMs (`@forge/llm`), not external API keys. Model tiers: Haiku extraction, Sonnet
  ranking/hypotheses, Opus only for the verifier (fall back to Sonnet if cost or latency is a problem).
- Demo data is fictional ("Tessera Pay"). No real company names.

## Forge facts to respect (verify against the Forge MCP server; Preview APIs change)
- Function limits: actions and `rovo:agentConnector` 55 s; async consumers default 55 s, up to 900 s
  with `timeoutSeconds`.
- `rovo:mcp`: one per app, lists action keys under `tools:`, name ≤ 30 chars, needs `app.rovo`
  discovery metadata, and a site admin must turn on "Expose tools" in Connected apps.
- Teamwork Graph API is read-only and runs as the user only (`asUser` / `requestTeamworkGraph`).
  Query it while the user is present (resolver/action) and pass results into the queue payload.
- Bitbucket workspace scopes and Jira/Confluence site scopes may not deploy together in one manifest.
  If the day-1 spike confirms this, build `companion-bitbucket/` as a separate Forge app reached via a
  web trigger with a shared secret.

## How to work
- Before any Forge API, module or manifest change, check it with the Forge MCP server tools
  (`forge-app-manifest-guide`, `forge-modules-list`, `search-forge-docs`). Do not guess manifest keys.
- Use the forge-skills plugin: `forge-app-builder` for scaffolding, `forge-debugger` when stuck,
  `forge-app-review` and `forge-security-review` before the final deploy.
- TypeScript, small pure functions, unit tests (vitest) for `fingerprint`, `score`, `verify`.
- After each phase: `forge lint`, `forge deploy`, smoke test on the demo site, then commit with a
  clear message. Tell me what to click to check it.
- If something is blocked for more than ~30 minutes, stop and report the blocker with 2 options.
- Keep `docs/DECISIONS.md` updated: one line per decision and why.

## Repo layout
```
devsherlock/
  manifest.yml
  src/
    agent/skills/<skill>/SKILL.md   # rovo:skill playbooks
    actions/                         # Rovo actions = MCP tools
    engine/                          # fingerprint, gather, score, rank, hypothesize, verify, remediate
    integrations/                    # jira.ts, confluence.ts, twg.ts, bitbucket.ts, llm.ts
    queue/                           # async consumers
    store/                           # case, evidence, audit persistence
    frontend/                        # UI Kit issue panel
  companion-bitbucket/               # only if needed (separate Forge app)
  scripts/seed/                      # demo-world seeding
  tests/
  docs/DECISIONS.md, docs/JUDGES_GUIDE.md
```
Test site: https://one-atlas-k1v3j.atlassian.net (Forge demo site with Rovo; install with `forge install --demo-site`).
It replaces devsherlock-dev.atlassian.net, which has no Rovo. Leave its sample projects and spaces alone: demo data
lives only in our own OPS project and OPS Confluence space.

Environment: Windows, Git Bash, project inside OneDrive. If npm/forge fails with EPERM/EBUSY/locked files, stop and ask me to pause OneDrive sync, then delete node_modules and reinstall. Never write secrets to files in this folder.