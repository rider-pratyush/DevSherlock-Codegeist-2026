# Devpost submission text

Copy each section into the matching Devpost field. Only VIDEO_LINK is left to replace.

## Project name

DevSherlock

## Tagline

From production incident to root cause, with receipts.

## Category and bonus prizes

- Category: **Apps for Software Teams**
- Bonus: **Best Agents** (Rovo agent, three skills and two actions)
- Bonus: **Best app with Atlassian MCP** (`rovo:mcp` server)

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
changes merged after it. In our live tests, investigations took 12 to 21 seconds.

### How it meets the Forge requirement

DevSherlock is built entirely on Atlassian Forge and works with Jira, Confluence, Bitbucket and Rovo.

- **Jira:** an issue panel and an admin page (`jira:issuePanel`, `jira:adminPage`), built with UI Kit. It reads incidents and posts
  the approved comment.
- **Confluence:** finds postmortems and runbooks to use as evidence.
- **Bitbucket:** reads merged pull requests and their diffs from our public demo repo.
- **Rovo agent:** `rovo:agent` with two actions, and three `rovo:skill` playbooks for investigating, finding similar incidents
  and drafting a postmortem.
- **MCP:** `rovo:mcp` exposes `get_case` as a read-only tool to Rovo Studio and MCP clients.
- **AI:** Forge LLMs with Claude Sonnet, so there are no external AI keys.
- **Background work and storage:** Forge async events, with progress saved after each step in Forge key-value storage.

### How we built it

DevSherlock is written in TypeScript. Plain code does the searching and scoring, so the AI only sees a short list of suspects, diffs and evidence snippets. Its replies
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

## Links

- Video: VIDEO_LINK
- Install:

```text
https://developer.atlassian.com/console/install/5d1337ce-62f5-4848-8ee0-b41e55e7f770?signature=AYABeNG0pvn3tlBWfwJhOjwqjBkAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB337cKxFRax3w2GJflUU3IwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE1QzpZzlu%2BZiawB7wIBEIA7RdzUyP5APddVj7tOv72VwWyB7c12diJPPQ6X8AuL6S7qZBeN3wR1AME40SmyD0eVbm%2FlDkDyGk3SalkAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHVNWBuT7EU2eSCKvT6OVPrAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMOCwMSHsHaBs%2BNFhxAgEQgDuk7I88jrIvCFdGSSzyE6KtEPskQ89G04BFmLqMAMwNi5CD2CnkfDTTp5KO8JqfqYVwkD053CzjHn6JkgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAVggQ%2BA9EvU6OO6MdH3sZ8QAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw9Gb91Ma7j7eirM%2BwCARCAOwj0DN2LYmtbLjBBJuF%2F0hEOUlcmPtDQXcKu8a148TEXtZren%2F2WzKA6GtI%2FWw7YoqvCLhfrVGoNBP3lAgAAAAAMAAAQAAAAAAAAAAAAAAAAALL3ZPGNTog0paaXrIvF8pb%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLDwB8hAdNJ3wVhCnyE8Wwi6SgkNSsFT41ieKp3b0Zt7RJku6o6CCQQXA0QA7oQ2queENZBiYFkuJReKt%2F9H9ek3Rw%3D&product=jira&product=confluence
```

## Setup and testing instructions

You need an Atlassian Cloud site with Jira and Confluence where you are an admin. You don't need a Bitbucket account.

1. **Install.** Open the install link, choose your site, and install DevSherlock in both Jira and Confluence.
2. **Load the demo data.** In Jira, open **⚙ > Marketplace apps > DevSherlock** and click **Load demo data**. Allow access if asked.
   This creates a new demo project and Confluence space, and doesn't change existing ones.
3. **Investigate.** Open the live incident it links to. Under the title, click **+** or **Apps** and choose **DevSherlock**. The panel
   opens above **Activity**. Click **Investigate**. It usually takes less than a minute.
4. **Check the result.** Hypothesis 1 should blame PR #1, "Reduce DB pool timeout and add retry". Open its evidence links and the
   rejected claims. Results vary a little between runs, so there may be no rejected claims.
5. **Approve.** Click **Post RCA comment**. One comment is added to the issue in your name.

These steps need a site with Rovo turned on, such as a Forge demo site. OPS-5 stands for your incident's key.

6. **Rovo agent.** Click **Ask Rovo**, pick **DevSherlock**, and ask "What did you find for OPS-5?"
7. **MCP tool in Rovo Studio.** In the agent selector, choose **Create agent** and skip to the manual step. Under **Tools**, choose
   **Add tools**, open **Connected apps**, pick DevSherlock and add **Get investigation case**. Publish the agent and ask it "Get
   the DevSherlock case for OPS-5".
8. **Optional: other MCP clients.** In Atlassian Administration, open **Apps > Sites > your site > Connected apps > DevSherlock** and
   turn on the tool. Then connect the client to `https://mcp.atlassian.com/forge/5d1337ce-62f5-4848-8ee0-b41e55e7f770`.

If the panel or admin page stays grey, your network may block the address that serves Forge apps. Turn on secure DNS in your
browser or try another network. If loading the demo data stops, click the button again and it continues.

App ID: `5d1337ce-62f5-4848-8ee0-b41e55e7f770`
