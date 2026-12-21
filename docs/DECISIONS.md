# Decisions

One line per decision and why.

- 2026-12-18 — Use `rovo:skill` (Preview) for the 3 playbooks. It's confirmed in the Forge docs (manifest-reference/modules/rovo-skill), even though `list-forge-modules` leaves it out. Fallback if `forge lint` rejects it: put the playbook text in the agent prompt.
- 2026-12-18 — Skill layout: `source.dir` points to one directory per skill containing SKILL.md (frontmatter `name` must match the directory name: lowercase, ≤55 chars). List actions under `dependencies.tools` and again in `allowed-tools`. No scripts while it's in Preview. The agent lists the skill keys under `skills`.
- 2026-12-18 — Declare `app.rovo` metadata (tag ≤8 chars, description ≤100 chars, keywords ≤50 chars combined). It's required for `rovo:skill`/`rovo:mcp` from 2027-01-05, and it lets clients discover our tools.
- 2026-12-18 — `rovo:mcp`: name ≤30 chars, `tools` = action keys (<64 chars, ≤50 tools). Third-party clients connect to `https://mcp.atlassian.com/forge/<appId uuid>` after an admin turns on the tools under Connected apps. Read-only tools only.
- 2026-12-18 — Spike 1: `rovo:skill` passes `forge lint` and server-side validation on deploy (CLI 16.2.0), so no agent-prompt fallback is needed.
- 2026-12-18 — App registered as `devsherlock` (app id 5d1337ce-…) in Developer Space "devsherlock". Runtime nodejs26.x, kept from the scaffold.
- 2026-12-18 — tsconfig has no `noEmit`, because Forge's ts-loader reads tsconfig and emits nothing with it. Typecheck with `npm run typecheck` (passes `--noEmit`).
- 2026-12-18 — Bitbucket spike: `forge lint` rejects Jira + Bitbucket scopes in one manifest ("Workspace scopes can not be used with site scopes"). Multi-app compatibility supports only Jira + Confluence; Bitbucket needs Global Apps (EAP, sign-up). So Bitbucket diff access needs a separate path (see the open decision).
- 2026-12-18 — Bitbucket access: call the Bitbucket REST API directly from the main app; no companion app. One app, one install and one settings page keep setup simple for judges. Both options needed egress anyway, since the companion's web trigger is also an outside address. Per our reading of the 2026 rules, none of the targeted bonuses (Agents, MCP, Teamwork Graph, Marketplace) depend on "Runs on Atlassian".
- 2026-12-18 — Bitbucket credentials are per install, not a Forge variable, which would share one token across every install. A UI Kit `jira:adminPage` collects the workspace and the installer's own Bitbucket API token, stored with KVS secret storage (`kvs.setSecret`, to be verified against the docs) and never logged. Token permissions: read repositories and pull requests, write pull requests. Egress: `api.bitbucket.org` only.
- 2026-12-18 — Teamwork Graph stays the source for PR, commit and deploy metadata. The Bitbucket API is used only for diffs and for creating the fix PR, which happens only after approval.
- 2026-12-18 — Deleted the scaffold's AGENTS.md, which said to use plain JavaScript. CLAUDE.md is the single source of project rules.
- 2026-12-18 — Keep Forge CLI 16.2.0. It's already the latest on npm, so the lint fallback can't be fixed by upgrading.
- 2026-12-21 — Scope cut for submission on 22 Dec ~22:00 IST. In: demo seed, engine with one Sonnet call for ranking and hypotheses plus one verifier call, issue panel with one approved write ("Post RCA comment"), `start_investigation` + `get_case`, `rovo:mcp` exposing `get_case`. Out unless everything else is done: Teamwork Graph, Bitbucket PR creation, Opus, backtest.
- 2026-12-21 — Test on a Forge demo site, because the free dev site has no Rovo. Install with `forge install --demo-site` for Jira and Confluence.
- 2026-12-21 — LLM claims are parsed with a lenient schema, and `verify` upgrades them to the strict one (at least one evidence ID). One bad claim goes to the rejected list instead of failing the whole response.
- 2026-12-21 — Seeded root cause: PR "Reduce DB pool timeout and add retry" adds a retry loop that never closes a connection that fails validation, so the pool leaks until it is exhausted. HikariCP is only where the error shows up, which exercises the symptom-vs-source check.
- 2026-12-21 — Stack-trace line numbers in the seed are computed from the seeded Java files, and `tests/seed.test.ts` runs fingerprint and score on the demo data.
- 2026-12-21 — Test site is https://one-atlas-k1v3j.atlassian.net, replacing devsherlock-dev.atlassian.net, which has no Rovo. The seed creates its own OPS project and OPS space and leaves the sample content alone.
- 2026-12-21 — The demo uses the real PR and ticket numbers (PR #1-#3, OPS-n). No filler items to force #47 or OPS-42.
- 2026-12-21 — Both LLM calls use `claude-sonnet-5-5`, which Forge LLMs lists as active. If the verifier call fails, the case records `verifierRan: false` and the panel must say so.
- 2026-12-21 — OPEN: Bitbucket login. Atlassian's docs say apps that collect API tokens don't comply with its cloud app security requirements, so the token settings page is on hold. Proposed replacement: OAuth through Forge `providers.auth`.
