# DevSherlock: How to Build and Win Codegeist 2026

Dec 15, 2026 @Paul

## TL;DR

Build DevSherlock as one Forge app with one investigation engine and three front doors: a Rovo agent inside the Jira incident, a `rovo:mcp` server that coding agents (Claude Code, Cursor) can call, and a Jira issue panel that shows ranked hypotheses with clickable evidence. Enter **Apps for Software Teams** plus three bonus prizes: Best Agents, Best app with Atlassian MCP, and Teamwork Graph.

The engine should follow what works in industry and research: deterministic retrieval narrows the suspects, the LLM ranks them, and a separate verifier throws out any claim that does not cite real evidence. That last step is your edge. Atlassian already ships its own Root Cause Analyzer agent, so "RCA with Rovo" alone will not stand out. "Every claim has a receipt, and approved fixes become memory for the next incident" will.

Scope hard. The deadline is 22 Dec 2026, 12:00 PT (23 Dec, 01:30 IST), which leaves 7 days. One seeded demo world, one great incident story, and a polished 4.5-minute video beat a broad half-working platform.

## What the judges reward

Five criteria are weighted equally at 20% each: technological implementation, design, potential impact, innovation, and presentation ([Devpost](https://codegeist2026.devpost.com/)). That means design and the video together count for 40%, as much as the engineering.

| Item | Detail | What it means for DevSherlock |
| --- | --- | --- |
| Category | Apps for Software Teams (examples include issue triage and deployment awareness) | This is your category |
| Main requirement | Built on Forge and integrated with Jira, Confluence, JSM, Bitbucket, Teamwork Graph or Rovo | Easily met |
| Best Agents bonus ($1,500 × 6) | Uses `rovo:agent`, `rovo:agentConnector`, `rovo:skill` or `rovo:action` | Ship a Rovo agent with skills and actions |
| Best app with Atlassian MCP ($1,500 × 6) | The app exposes an MCP server | Add a `rovo:mcp` module with 4–6 tools |
| Teamwork Graph bonus ($1,500 × 6) | Reads from the TWG API and/or writes to the graph | Read deployments, PRs and commits through TWG |
| Marketplace bonus ($1,500 × 6) | Published, or submitted with a review ticket | Optional; skip unless time is left |
| Forge LLMs | Optional, off by default, charged per call, no credits | Budget your own spend |
| Submission | Install link with instructions, public YouTube video under 5 minutes, category and bonus choices, explanation of Forge use | Judges must be able to install and test it |
| Prizes | 1st place $15,000 (3 winners), 2nd $8,000, 3rd $5,000 | One app can win a category prize and bonuses |

Judging runs from 5 Jan to 3 Feb 2027, with winners announced 15 Feb 2027 ([Internshala listing](https://internshala.com/competitions/?p=13414)). Since judges install the app themselves, include a "Load demo data" button so it works on an empty site.

## Competition and differentiation

The idea itself is not new to the judges, so the win has to come from depth and trust. Atlassian has its own feature here, and other Codegeist 2026 entrants are building nearby.

| Who | What they do | Gap you can exploit |
| --- | --- | --- |
| Atlassian Root Cause Analyzer / Rovo Ops | Announced at Team '25 as a Rovo agent that surfaces related deployments, PRs and work items ([community recap](https://community.atlassian.com/forums/discussion/3013875/team-25-recap-new-ai-capabilities-in-jira-service-management)). Rovo Ops answers questions like which recent changes are most likely to blame ([Atlassian guide](https://www.atlassian.com/ru/collections/service/guides/incident-management-aiops)) | Chat-style answers with no visible evidence ledger, no verifier, no code-line analysis, and no fix PR |
| [OpsContext MCP](https://github.com/rhtlemfwkd-tech/ops-context-mcp) (Codegeist 2026 entry) | JSM incidents, Confluence runbooks, TWG topology and deployment signals as 6 MCP tools, plus a Rovo agent | Gathers context but does not rank culprit commits or verify claims |
| [brief-forge](https://github.com/BaptisteFaisy/brief-forge), [Context Bridge MCP](https://glama.ai/mcp/servers/AuthorJoseRubenAmador/codegeist-context-bridge) | General Jira/Confluence context servers for coding agents | Not incident-specific |

**Your wedge, in four parts:**

1. **Receipts.** Every hypothesis lists the evidence IDs behind it and the evidence against it. A verifier pass removes claims that cite nothing real. Show the removed claims in a "rejected" drawer, because visible self-correction impresses judges.
2. **Code-level suspects.** Rank commits by matching stack-trace files and lines against diff hunks, not just by deploy time. That is the step generic RCA chat skips.
3. **Closed loop.** With one approval, DevSherlock writes a Confluence RCA page, Jira follow-up tasks and a Bitbucket fix/revert PR. The next incident finds that RCA page, so the system gets better over time.
4. **IDE handoff.** Through MCP, an engineer in Claude Code types "pull DevSherlock case INC-42 and write the regression test". The same investigation is available inside and outside Atlassian.

State plainly in the pitch that DevSherlock complements Rovo Ops for teams that want an auditable engineering investigation, not an ops chat.

## What the research says

The evidence points one way: retrieve deterministically, rank with the LLM, then verify. Letting an agent roam freely over raw data scores poorly.

| Work | Finding | Design decision for DevSherlock |
| --- | --- | --- |
| [Meta, 2024](https://engineering.fb.com/2024/06/24/data-infrastructure/leveraging-ai-for-efficient-incident-response/) | A heuristic retriever (code ownership, runtime code graph) cuts thousands of changes to a few hundred. An LLM then ranks them in batches of up to 20, keeping the top 5 each time. The true cause was in the top 5 in 42% of backtested cases | Two stages: heuristic prefilter, then LLM "election" ranking. Show a top-5 list, not one answer |
| [RCACopilot, EuroSys '24](https://www.microsoft.com/en-us/research/publication/automatic-root-cause-analysis-via-large-language-models-for-cloud-incidents) | Routes each incident to a handler by alert type, collects diagnostics, then predicts a root-cause category with a narrative. Reached 0.766 accuracy on a year of Microsoft incidents | Per-incident-type playbooks as Rovo skills. Use similar past incidents as in-context examples |
| [RCAgent, CIKM '24](https://arxiv.org/abs/2310.16340v3) | A tool-using ReAct agent with self-consistency across action paths and careful context management | Run the hypothesis step 2–3 times and keep what agrees. Keep each LLM call's context small |
| [OpenRCA, ICLR '25](https://microsoft.github.io/OpenRCA) | Over 335 real failures with raw logs, metrics and traces, the best agent (Claude 3.5 Sonnet) got only 11.34% fully right | Never feed the LLM raw telemetry. Extract signatures in code first, and focus on change-induced incidents |
| [Microsoft ReAct study, 2024](https://arxiv.org/html/2403.04123v1) | A ReAct agent with retrieval tools matched strong baselines with much higher factual accuracy | Tool-grounded retrieval beats free generation |
| [FORGE '26 reasoning-failures study](https://uwaterloo.ca/waterloo-intelligent-systems-engineering-lab/projects/llm-reasoning-failures-cloud-root-cause-analysis) | Made-up evidence and too little evidence are the most common LLM RCA failures. Confusing a symptom with its source is another | Add an evidence-sufficiency verifier before ranking is shown. Flag "victim vs. source" |
| [SpecRCA, ICSE-NIER '26](https://arxiv.org/html/2601.02736v1); [TopoEvo, 2026](https://arxiv.org/html/2605.15611) | Hypothesize-then-verify loops, verified in parallel, cut the error of blaming downstream victims | Each hypothesis carries a check that would confirm it and one that would disprove it |
| [LLM4SZZ](https://arxiv.org/html/2504.01404v1), [AgentSZZ](https://arxiv.org/html/2604.02665v1), [LLMBisect](https://arxiv.org/abs/2510.26086v1) | LLMs judging candidate commits with extra context beat classic SZZ. LLMBisect's line-level filtering cut candidates by 81% on average ([slides](https://www.ndss-symposium.org/wp-content/uploads/s0990-zhang-slides.pdf)) | Match stack-trace lines to diff hunks before the LLM sees anything |
| [Prime Video, 2026](https://arxiv.org/pdf/2607.06766) | About 5% of production commits led to flagged incidents. Diff-aware features predict risk | Give each change a risk prior: config, migrations, dependency bumps, size |

Two honest caveats for your pitch: these systems ran on big company data, and your demo runs on seeded data. Report your own backtest on the seeded incidents (for example, "culprit in top 3 for 5 of 6 historical incidents") and label it as such.

## Architecture

*Diagram: Three front doors share one engine that verifies every claim (DevSherlock architecture · 3 entry points, 4-step engine, 4 data sources)*

All three entry points call the same case API, so one investigation can be started in Rovo, reviewed in the Jira panel, and picked up in an IDE over MCP. Bitbucket may need to be a small companion app if one manifest cannot hold both Bitbucket and Jira scopes (see the constraints section).

## The investigation pipeline

The pipeline has ten steps. Only steps 5, 6, 7 and 8 call an LLM. Everything else is deterministic code, which keeps the system fast, cheap and auditable.

1. **Trigger.** A Jira issue of type Incident is created (Jira event trigger), or someone tells the Rovo agent "Investigate OPS-42", or the MCP tool `start_investigation` is called. DevSherlock creates a case record and puts a job on an async queue.
2. **Fingerprint the incident (code, no LLM).** Parse the description and attachments with regexes for exception classes, stack frames (file:line), endpoints, error codes, service names and first-seen time. Use Haiku only to fill gaps in messy text.
3. **Gather evidence in parallel (code, no LLM).** Each item gets an ID such as `E7` and a link:
   1. Changes: deployments, PRs and commits for the affected service in a window from 72 h before first-seen to first-seen, read through Teamwork Graph (deployment → commit, service → PR) and Bitbucket.
   2. History: resolved incidents with the same component or error signature (JQL), and linked RCA pages.
   3. Knowledge: Confluence postmortems, runbooks and architecture pages found by CQL text and label search.
   4. People: code owners and recent authors of the files involved.
4. **Score suspects heuristically.** Score each change on time since deploy, file overlap with stack frames, line overlap between diff hunks and frames, change type risk (config, migration, dependency bump, size), service match, and resemblance to past culprits. Keep the top 20.
5. **Rank with the LLM by election (Sonnet).** Send batches of up to 10 suspects with the fingerprint and their diff hunks. Ask for the top 3 per batch with reasons that cite evidence IDs, then run a final round over the winners.
6. **Write hypotheses (Sonnet, 2–3 runs).** For the top suspects, plus non-code causes (config, infrastructure, dependency, data), produce: claim, failure mechanism, supporting evidence IDs, contradicting evidence IDs, a test that would confirm it, and confidence. Keep the hypotheses that appear across runs.
7. **Verify (separate prompt, Opus or Sonnet).** Code first checks that every cited ID exists. The verifier then checks each claim against the cited text, flags symptom-vs-source confusion, and downgrades or removes unsupported claims. Removed claims go to a visible "rejected" list.
8. **Recommend remediation.** Suggest a revert or rollback, a fix diff, a regression test outline, the matching runbook steps, and corrective actions such as an alert or a test gap.
9. **Present.** Show it in a Jira issue panel (timeline, ranked hypotheses, evidence ledger, confidence), in the Rovo chat reply, and as a short Jira comment.
10. **Act with human approval, then learn.** Buttons for "Post RCA", "Create follow-up tasks", "Publish Confluence postmortem" and "Open revert/fix PR" each need a click and write an audit entry. When the incident closes, the confirmed root cause is stored, so future searches find it and the top-k hit rate is tracked.

**Prompt rule that matters most:** the model must answer in JSON where every claim has an `evidence: ["E3","E7"]` field. Treat a claim with no evidence as invalid.

## Forge constraints and workarounds

The biggest risk is reaching Bitbucket from the same app as Jira, so test it on day 1 before building anything else.

| Constraint | Impact | Workaround |
| --- | --- | --- |
| Function time limits: action and `rovo:agentConnector` functions get 55 s. Async consumers default to 55 s and can be set up to 900 s ([limits](https://developer.atlassian.com/platform/forge/limits-invocation/)) | A full investigation will not fit in one Rovo action call | The action starts the case and returns a case ID within seconds. A queue consumer runs the steps, each one chained as its own async event. A second action, `get_case_status`, returns progress and results |
| Bitbucket workspace scopes and Jira/Confluence site scopes failed to deploy in one manifest ([ECO-329](https://jira.atlassian.com/browse/ECO-329)). Connecting one app to several Atlassian apps was in EAP heading to Preview ([Atlassian blog](https://www.atlassian.com/blog/developers/from-embedded-to-everywhere-the-new-era-of-apps)) | Diffs and PR creation may not be reachable from the Jira app | Day 1: try the current multi-app compatibility with Bitbucket. If it fails, read PR, commit and deployment metadata through Teamwork Graph, and build a small companion Bitbucket Forge app for diffs and PR creation, called through a web trigger with a shared secret |
| Teamwork Graph API is read-only and always runs as the current user, never as the app ([scopes](https://developer.atlassian.com/platform/teamwork-graph/scopes/), [bridge docs](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/requestTeamworkGraph/)) | Background jobs may not be able to call it | Query TWG in the resolver or action while the user is present, and pass the results into the queue payload. Atlassian advises installing TWG apps on test organizations only, so use your developer site |
| Forge LLMs: Claude Haiku, Sonnet and Opus hosted on Bedrock, charged per call ([Forge LLMs](https://developer.atlassian.com/platform/forge/runtime-reference/forge-llms-api/)) | Cost and model choice | Haiku for extraction, Sonnet for ranking and hypotheses, Opus only for the verifier. Data stays on Atlassian, which is a privacy point for the pitch |
| `rovo:mcp`: one per app, tools listed under `tools:`, name 30 characters or fewer, `app.rovo` discovery metadata required ([module docs](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/), [dev.to notes](https://dev.to/l_vminhkhang_9dd96560/building-a-deterministic-atlassian-forge-rovomcp-and-rovoskill-release-gate-for-jira-and-5763)). An admin must turn on "Expose tools" in Connected apps | External clients see nothing until enabled; one bug report says the endpoint still refused after enabling ([thread](https://community.developer.atlassian.com/t/rovo-mcp-external-endpoint-returns-not-allowed-to-expose-its-tools-when-enable-tools-is-turned-on-while-the-app-is-connected-to-jira-confluence/103670)) | Test the external endpoint on day 1. Put the enable steps in the judges' install guide |
| `rovo:skill` points to a SKILL.md playbook that an agent can use ([RFC-137](https://community.developer.atlassian.com/t/rfc-137-a-forge-module-for-ai-skills/100984)) | Good fit for per-incident-type playbooks | Write 3 skills: "Investigate change-induced incident", "Find similar incidents", "Draft postmortem" |

**Suggested MCP tools (each is a Forge action):** `start_investigation`, `get_case`, `list_suspect_changes`, `get_evidence`, `find_similar_incidents`, `propose_remediation`. Keep write actions such as creating a PR out of MCP, or require a confirm flag, so human approval stays inside Atlassian.

## Demo world and video script

Invent a fictional company (for example "Tessera Pay") and seed it with a script so the demo looks real and judges can reproduce it.

**Seed data**

- **Bitbucket repo `payments-service`:** about 30 commits over 2 weeks. The culprit is PR #47, "Reduce DB pool timeout and add retry", which shrinks the connection pool. Add 3 decoys deployed around the same time: a CSS change, a logging change, and a dependency bump.
- **Jira project OPS:** 6 resolved historical incidents with RCA links. One, from 8 months ago, is a similar pool-exhaustion incident.
- **Confluence space:** 3 postmortems, 2 runbooks (including "DB connection pool saturation") and 1 architecture page.
- **Live incident:** "Checkout returning 500s, HikariPool connection timeout", with a stack trace whose frames point at the file PR #47 changed.

**4:30 video script**

| Time | Scene |
| --- | --- |
| 0:00–0:25 | The problem: an on-call engineer juggling Jira, Confluence and Bitbucket tabs at 2 a.m. |
| 0:25–1:00 | The incident arrives. The engineer asks the Rovo agent "Investigate OPS-42" |
| 1:00–1:45 | The issue panel fills live: timeline, 30 changes narrowed to 4 suspects, past incident and runbook found |
| 1:45–2:30 | Ranked hypotheses with receipts. Click E7 to jump to the diff line. Open the rejected drawer to show a claim the verifier removed |
| 2:30–3:15 | One approval creates the Confluence postmortem, the Jira follow-ups and the revert PR in Bitbucket |
| 3:15–3:50 | Claude Code pulls the case over MCP and writes the regression test |
| 3:50–4:30 | Architecture in one slide, the research it builds on, the backtest on seeded incidents, and the close: "From production incident to root cause, with receipts" |

Record the investigation part at real speed once, then trim waits. Judges trust a demo more when it is clearly not a mock-up.

## 7-day build plan

Plan to submit on 22 Dec by early evening IST, well before the 01:30 IST 23 Dec cutoff. Day 1 settles the risky integrations; days 6–7 are for polish and the video, not features.

1. **Day 1 (15–16 Dec): technical spikes.** Create the Forge app on your developer site. Get a hello-world Rovo agent action, a `rovo:mcp` tool reachable from Claude Code, one TWG Cypher query returning PRs and commits, one Forge LLM call, and Bitbucket diff access (decide: multi-app or companion app). Write the seed-data script.
2. **Day 2 (17 Dec): evidence layer.** Fingerprint parser, change-window query, JQL and CQL retrieval, evidence store with IDs (Forge SQL or KVS), async queue chain.
3. **Day 3 (18 Dec): reasoning.** Heuristic scorer, election ranking, hypothesis generation with JSON schema, self-consistency merge.
4. **Day 4 (19 Dec): trust and UI.** Verifier, rejected drawer, remediation step, Jira issue panel (UI Kit) with timeline, hypotheses and evidence ledger.
5. **Day 5 (20 Dec): actions and agents.** Approval buttons for Jira comment, follow-up tasks, Confluence postmortem and Bitbucket PR. The full MCP tool set, 3 Rovo skills, conversation starters, audit log.
6. **Day 6 (21 Dec): polish and proof.** Backtest on the 6 seeded historical incidents, "Load demo data" button, design pass, record the video.
7. **Day 7 (22 Dec): ship.** Install on a fresh site from the share link, write the judges' guide and README, upload to YouTube, submit the Devpost form.

**Cut list if you fall behind**, in this order: Marketplace listing, Teamwork Graph writes, the Bitbucket PR action (fall back to a ready-to-paste patch), Opus verifier (use Sonnet), self-consistency runs. Never cut the evidence ledger, the verifier or the video.

## Submission checklist and risks

- [ ] Install link that works on a fresh site, with step-by-step setup including enabling MCP tools
- [ ] "Load demo data" button tested end to end
- [ ] YouTube video under 5 minutes, set to public
- [ ] Devpost form: Apps for Software Teams, plus Best Agents, Best app with Atlassian MCP and Teamwork Graph bonuses
- [ ] Short explanation of Forge use: modules, Forge LLMs, TWG queries, async queue
- [ ] Public repo with README, architecture diagram and the research table
- [ ] Screenshots of the issue panel, Rovo chat and the MCP client

| Risk | Likelihood | Fallback |
| --- | --- | --- |
| Bitbucket cannot be reached from the Jira app | Medium | Companion Bitbucket Forge app, or TWG metadata plus patch text instead of a PR |
| External MCP endpoint refuses tool listing | Medium | Demo MCP through a custom agent in Rovo Studio, which the module also supports |
| TWG returns empty results for seeded data | Medium | Fall back to Bitbucket REST and Jira dev info; still claim TWG only for what really works |
| LLM output breaks the JSON schema | Low | Validate with a schema, retry once, then show the heuristic ranking alone |
| Running out of time | High | Follow the cut list; freeze features at the end of day 5 |

## Sources

**Hackathon**

- [Codegeist 2026 on Devpost](https://codegeist2026.devpost.com/)
- [Codegeist 2026 dates (Internshala)](https://internshala.com/competitions/?p=13414)

**Atlassian platform**

- [Rovo agent module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/), [Rovo action module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/), [Rovo MCP module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/), [Rovo MCP hello world](https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/)
- [RFC-134 Forge Rovo tools and MCP](https://community.developer.atlassian.com/t/rfc-134-forge-rovo-tools-and-mcp/100683), [RFC-137-A Forge module for AI skills](https://community.developer.atlassian.com/t/rfc-137-a-forge-module-for-ai-skills/100984)
- [Teamwork Graph API in Forge](https://developer.atlassian.com/platform/forge/call-the-teamwork-graph-api/), [TWG scopes](https://developer.atlassian.com/platform/teamwork-graph/scopes/), [object types](https://developer.atlassian.com/platform/teamwork-graph/api-reference/object-types/overview/), [deployment-to-commit relationship](https://developer.atlassian.com/platform/teamwork-graph/api-reference/relationship-types/external-deployment-has-external-commit/)
- [Forge LLMs API](https://developer.atlassian.com/platform/forge/runtime-reference/forge-llms-api/), [Forge invocation limits](https://developer.atlassian.com/platform/forge/limits-invocation/), [Async events API](https://developer.atlassian.com/platform/forge/runtime-reference/async-events-api)
- [Calling Bitbucket from Forge](https://developer.atlassian.com/platform/forge/call-a-bitbucket-api/), [ECO-329 scope conflict](https://jira.atlassian.com/browse/ECO-329), [App compatibility](https://developer.atlassian.com/platform/forge/app-compatibility/)
- [JSM AIOps guide](https://www.atlassian.com/ru/collections/service/guides/incident-management-aiops), [Team '25 JSM AI recap](https://community.atlassian.com/forums/discussion/3013875/team-25-recap-new-ai-capabilities-in-jira-service-management)

**Research**

- [Meta: Leveraging AI for efficient incident response (2024)](https://engineering.fb.com/2024/06/24/data-infrastructure/leveraging-ai-for-efficient-incident-response/)
- [RCACopilot (EuroSys 2024)](https://www.microsoft.com/en-us/research/publication/automatic-root-cause-analysis-via-large-language-models-for-cloud-incidents)
- [RCAgent (CIKM 2024)](https://arxiv.org/abs/2310.16340v3)
- [OpenRCA (ICLR 2025)](https://microsoft.github.io/OpenRCA)
- [Exploring LLM-based agents for RCA (2024)](https://arxiv.org/html/2403.04123v1)
- [LLM reasoning failures in cloud RCA (FORGE 2026)](https://uwaterloo.ca/waterloo-intelligent-systems-engineering-lab/projects/llm-reasoning-failures-cloud-root-cause-analysis)
- [SpecRCA (ICSE-NIER 2026)](https://arxiv.org/html/2601.02736v1), [TopoEvo (2026)](https://arxiv.org/html/2605.15611)
- [LLM4SZZ](https://arxiv.org/html/2504.01404v1), [AgentSZZ](https://arxiv.org/html/2604.02665v1), [LLMBisect](https://arxiv.org/abs/2510.26086v1)
- [Deployment risk assessment at Prime Video (2026)](https://arxiv.org/pdf/2607.06766)

**Other Codegeist 2026 entries**

- [OpsContext MCP](https://github.com/rhtlemfwkd-tech/ops-context-mcp), [brief-forge](https://github.com/BaptisteFaisy/brief-forge), [Context Bridge MCP](https://glama.ai/mcp/servers/AuthorJoseRubenAmador/codegeist-context-bridge)
