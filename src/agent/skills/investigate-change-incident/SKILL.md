---
name: investigate-change-incident
description: Investigate a production incident that may have been caused by a recent code, config or deploy change, and report the ranked suspect changes with cited evidence.
allowed-tools: get_case
---

# Investigate a change-induced incident

Spike stub. The full playbook arrives with the investigation actions.

1. Ask for the incident's Jira issue key if the user has not given one.
2. Use `get_case` with the case ID to read progress and results.
3. Report the top suspect changes. Cite the evidence IDs for every claim. If the case is not found, say so plainly.
