# DevSherlock: judges' guide

DevSherlock investigates a production incident filed in Jira. It finds the change that most likely caused it and shows
the evidence for every claim. This guide takes about 10 minutes.

**You need** an Atlassian Cloud site where you are a Jira admin. Add Confluence to see the postmortem and runbook used as
evidence. Steps 5 and 6 need a site with Rovo turned on, such as a Forge demo site; steps 1 to 4 work without it. You don't need a Bitbucket account: the app reads our public demo repo,
[payments-service](https://bitbucket.org/pratyush-devsherlock/payments-service).

## 1. Install

1. Open the install link: **INSTALL_LINK**
2. Choose your site, install DevSherlock in **Jira**, and connect it to **Confluence** as well.

The app asks for permission to create projects, spaces and pages. Only the **Load demo data** button uses it.

## 2. Load the demo data

1. In Jira, open the settings menu (**⚙**), choose **Marketplace apps**, then **DevSherlock** in the sidebar.
2. Click **Load demo data**. If Atlassian asks for access, allow it.
3. When it finishes, click the link to the live incident.

This creates a new Jira project and a new Confluence space for a fictional company, Tessera Pay. Both use the key `OPS`, or
`DSDEMO` if you already have an `OPS`. Your existing projects and spaces aren't changed.

## 3. Investigate

1. On the incident, click **+** or **Apps** under the title and choose **DevSherlock**. The panel opens above **Activity**.
2. Click **Investigate**. It usually takes less than a minute.

What to look for:

- **The right culprit.** Hypothesis 1 should blame PR #1, "Reduce DB pool timeout and add retry". The error comes from the
  connection pool, but the cause is a retry loop that never closes a bad connection. Two later pull requests are decoys.
- **Receipts.** Every claim links to its evidence: pull requests, past incidents, a postmortem or a runbook.
- **Rejected claims.** A second AI call checks each claim against its evidence. Claims that fail are listed with the reason,
  not hidden. Results vary a little between runs, so there may be none.

## 4. Approve the one write

Click **Post RCA comment**. DevSherlock adds the root cause, evidence links and suggested fix as a comment from you. An
investigation never changes anything in Jira, Confluence or Bitbucket until you click this button.

## 5. Ask Rovo (needs a Rovo-enabled site)

1. Click **Ask Rovo** and pick the **DevSherlock** agent.
2. Ask "What did you find for OPS-5?", using your incident's key. The answer should match the panel.

You can also ask it to "Investigate OPS-5" to start a new run.

## 6. Use it as a tool in Rovo Studio (needs a Rovo-enabled site)

1. In the Rovo side panel, open the agent selector and choose **Create agent**, then skip to the manual step.
2. Under **Tools**, choose **Add tools**. In **Connected apps**, pick DevSherlock and add **Get investigation case**.
3. Publish the agent and ask it "Get the DevSherlock case for OPS-5".

The tool is read-only, and it only returns cases for issues you can see.

**Optional, for Claude Code, Cursor and other MCP clients:** in Atlassian Administration, open **Apps > Sites > your site >
Connected apps > DevSherlock** and turn on the tool. Then connect the client to
`https://mcp.atlassian.com/forge/5d1337ce-62f5-4848-8ee0-b41e55e7f770`.

## If something doesn't work

- **The panel or admin page stays grey.** Some networks block the address that serves Forge apps. Turn on secure DNS in your
  browser, or try another network.
- **Loading the demo data stopped.** Click the button again. It continues where it left off.
- **You can't load the demo data.** Create an issue yourself in any Jira project, with the text below, then go to step 3. The
  result will have less evidence, because there are no past incidents or runbook.

Summary:

```text
Checkout 500s: HikariPool connection timeout
```

Description. Keep the "First seen" date, because DevSherlock looks at changes from the 72 hours before it:

```text
POST /api/checkout is returning HTTP 500 for a growing share of requests.

Service: payments-service
First seen: 2026-12-21T17:00:00.000Z
Impact: 34% of checkouts are failing, and the rate is still rising.

Restarting the pods helps for a few minutes, then errors return. payments-pool stats: total=20, active=20, idle=0, waiting=37. Active connections stay at 20 even when traffic drops. Database CPU is normal at 22%.

java.sql.SQLTransientConnectionException: payments-pool - Connection is not available, request timed out after 2000ms.
	at com.zaxxer.hikari.pool.HikariPool.createTimeoutException(HikariPool.java:696)
	at com.zaxxer.hikari.pool.HikariPool.getConnection(HikariPool.java:197)
	at com.zaxxer.hikari.HikariDataSource.getConnection(HikariDataSource.java:100)
	at com.tesserapay.payments.db.RetryingConnectionProvider.acquire(RetryingConnectionProvider.java:26)
	at com.tesserapay.payments.checkout.CheckoutRepository.saveOrder(CheckoutRepository.java:22)
	at com.tesserapay.payments.checkout.CheckoutService.placeOrder(CheckoutService.java:17)
	at com.tesserapay.payments.api.CheckoutController.create(CheckoutController.java:21)
	at java.base/java.lang.Thread.run(Thread.java:1583)
```

## Removing it

Uninstall DevSherlock from **Manage apps**, then delete the demo project and space.
