---
name: find-similar-incidents
description: Find past incidents and postmortems that resemble the current incident, so the team can reuse earlier root causes and fixes.
allowed-tools: get_case
---

# Find similar incidents

1. Call `get_case` with the Jira issue key of the current incident. If there is no case, say that the incident has to be investigated first.
2. Look for past incidents, postmortems and runbooks among the evidence cited in the claims.
3. For each one, give the link, what it has in common with this incident, and what is different.
4. If none are cited, say that the case cites no similar incidents. Never invent one.
