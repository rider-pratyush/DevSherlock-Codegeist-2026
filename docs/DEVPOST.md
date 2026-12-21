# Devpost submission text

Copy each section into the matching Devpost field. Replace INSTALL_LINK, VIDEO_LINK and REPO_LINK.

## Project name

DevSherlock

## Tagline

From production incident to root cause, with receipts.

## Category and bonus prizes

- Category: **Apps for Software Teams**
- Bonus: **Best Agents** (Rovo agent, three skills and two actions)
- Bonus: **Best app with Atlassian MCP** (`rovo:mcp` server)

Don't select Teamwork Graph. DevSherlock doesn't use it.

## About the project

### Inspiration

When production breaks, the first question is "what changed?" The answer is spread across pull requests, old incidents and
runbooks, and the error message often points at the wrong place. AI can search all of that quickly, but an on-call engineer
can't act on a confident answer they can't check. We wanted an investigator that shows its evidence.

### What it does

DevSherlock investigates a production incident filed in Jira and finds the change that most likely caused it.

- **Gathers evidence** from the incident, similar past incidents, Confluence postmortems and runbooks, and Bitbucket pull
  requests merged in the 72 hours before the incident.
- **Ranks the suspects** by comparing each diff with the files and lines in the stack trace, then uses AI to explain how the
  change could have caused the failure.
- **Links every claim to its evidence**, so you can open the pull request, ticket or page behind it.
- **Checks its own work.** A second AI call tests each claim against the evidence it cites. Claims that fail are shown in a
  rejected list with the reason.
- **Suggests a fix** as a patch, and posts the root cause to Jira only when a person approves it.

You can use it from a panel on the Jira issue, from its Rovo agent, or as a read-only MCP tool in other agents.

In our demo, checkout fails with a connection pool timeout. The pool is only where the error shows up. The cause is a new retry
loop that never closes a bad connection. DevSherlock names that pull request, not the pool, and isn't misled by two other
changes merged after it. In our live tests, an investigation took 12 to 18 seconds.

### How we built it

DevSherlock is a TypeScript app built entirely on Atlassian Forge.

- **Jira issue panel and admin page:** UI Kit
- **Rovo:** `rovo:agent` with two actions, and three `rovo:skill` playbooks for investigating, finding similar incidents and
  drafting a postmortem
- **MCP:** `rovo:mcp` exposes `get_case` to Rovo Studio and MCP clients
- **AI:** Forge LLMs with Claude Sonnet, so there are no external AI keys
- **Background work:** Forge async events, with progress saved after each step in Forge key-value storage

Plain code does the searching and scoring, so the AI only sees a short list of suspects, diffs and evidence snippets. Its replies
must match a strict schema, and code confirms that every cited evidence ID exists. If the AI ranking fails, DevSherlock falls
back to the scores and says so.

Security was part of the design. Jira and Confluence are read as the signed-in user, so their permissions apply. An investigation
writes nothing to Jira, Confluence or Bitbucket until someone clicks approve, and approved writes are logged.

### Challenges we ran into

- **Symptom or cause?** The class that throws the error is often innocent. We made the verifier look for claims that mistake one
  for the other.
- **Permissions in the background.** A background job has no signed-in user. DevSherlock reads Jira and Confluence while the user
  is present, then does the slow work in a queue.
- **A demo that works on any site.** Judges need an incident, its history and matching code. One button now creates a new demo
  project and space without changing existing ones.

### Accomplishments we're proud of

The rejected claims list. Most AI tools hide their mistakes. DevSherlock shows which of its own claims didn't hold up, and why.

### What we learned

Doing the search and scoring in plain code keeps the AI's job small and its answers easier to check. And a verifier is most
useful when people can see what it removed.

### What's next

- Connect each team's own repositories. This version reads one public demo repository.
- Use Teamwork Graph to bring in deployments and service ownership.
- Open a fix or revert pull request after approval.
- Measure accuracy on a larger set of past incidents.

## Built with

atlassian-forge, typescript, ui-kit, react, rovo, mcp, forge-llm, claude, jira, confluence, bitbucket, zod, vitest

## Try it out

- Install: INSTALL_LINK
- Code: REPO_LINK
- Video: VIDEO_LINK

## Testing instructions

1. Open INSTALL_LINK as a Jira admin. Install DevSherlock in Jira and connect it to Confluence.
2. In Jira, open **⚙ > Marketplace apps > DevSherlock** and click **Load demo data**. This creates a new demo project and space.
3. Open the live incident it links to. Under the title, click **+** or **Apps**, choose **DevSherlock**, then click **Investigate**.
4. Check hypothesis 1, its evidence links and the rejected claims, then click **Post RCA comment**.
5. On a site with Rovo, ask the DevSherlock agent "What did you find for OPS-5?", using your incident's key.

No Bitbucket account is needed. The full guide, including Rovo Studio and MCP setup, is in `docs/JUDGES_GUIDE.md`.

App ID: `5d1337ce-62f5-4848-8ee0-b41e55e7f770`
