# DevSherlock demo video script

Target: 3:50, and always under 5:00. Record on one-atlas-k1v3j with OPS-5.

| Time | On screen | Say |
| --- | --- | --- |
| 0:00–0:20 | OPS-5 in Jira. Scroll slowly through the description to the stack trace. | "Checkout is failing for a third of customers. The error says the database connection pool timed out. So you start opening tabs: pull requests, old incidents, runbooks. Somewhere in there is the change that broke it." |
| 0:20–0:35 | Title card: **DevSherlock. From production incident to root cause, with receipts.** | "DevSherlock does that search inside Jira. And it shows its evidence for every claim it makes." |
| 0:35–1:00 | Open the DevSherlock panel and click **Investigate**. Leave the progress bar uncut. | "I click Investigate. This is real time. It reads this issue, past incidents and Confluence as me, so it only sees what I can see. Then it pulls the pull requests merged in the 72 hours before the incident, and compares them with the stack trace, file by file and line by line." |
| 1:00–1:40 | Hypothesis 1. Then click the suspect change and show the retry loop in the diff. | "Its top suspect is pull request one: reduce the pool timeout and add retry. Here's why. The new retry loop takes a connection, checks it, and if the check fails, takes another one. It never closes the first. Every failed check leaks a connection until none are left. The error came from the connection pool, but the pool isn't the cause. Two other changes were merged after this one, and it wasn't fooled by them." |
| 1:40–2:05 | Back to the panel. Point at the evidence IDs, then click the postmortem or runbook. | "Every claim has a receipt. This one links to the pull request. This one links to our runbook, which says to look for exactly this kind of leak." |
| 2:05–2:30 | Click **Show rejected claims** and stay on one reason. | "This is my favourite part. A second AI call checks each claim against the evidence it cites. These claims didn't hold up, so they were rejected. DevSherlock doesn't hide them. It tells you why." |
| 2:30–2:50 | Show the suggested fix. Click **Post RCA comment**, then show the comment in Jira. | "It also suggests a fix. Nothing has changed in Jira so far. When I approve it, one comment is posted under my name, with all its evidence links. That approval is logged." |
| 2:50–3:10 | Rovo chat, DevSherlock agent: "What did you find for OPS-5?" | "The same investigation is available in Rovo. I can start one from chat, or ask what it found." |
| 3:10–3:30 | Rovo Studio agent that uses the **Get investigation case** tool, answering about OPS-5. | "It's also an MCP server, so other agents can read a case. This is a separate agent I made in Rovo Studio, calling DevSherlock as a tool. The tool is read-only, and it respects Jira's permissions." |
| 3:30–3:50 | Admin page with **Load demo data**, then the title card again. | "It's built entirely on Forge, with Forge-hosted AI. To try it, install it and click Load demo data. DevSherlock: from production incident to root cause, with receipts." |

## Before you record

- Delete the `DSDEMO` project and Confluence space, so OPS-5 doesn't show the postmortem and runbook twice.
- Run OPS-5 once more and read the result. **Match the words at 1:00, 1:40 and 2:05 to what is on screen**, because each run
  differs a little. If the run has no rejected claims, click **Investigate again**.
- The investigation takes about 12 to 18 seconds. If you cut any of it, don't say "this is real time".
- Turn on secure DNS, set the browser zoom to 125%, close other tabs, turn off notifications, and hide the bookmarks bar.
- Practise once with a timer. If you run long, cut the 3:10 scene to one sentence. Don't cut the rejected claims.

## Before you upload

- Set the video to **Public** on YouTube, and check that it plays in a private window.
- Don't use music unless you have the rights to it.
- Check that no email address or API token is visible.
