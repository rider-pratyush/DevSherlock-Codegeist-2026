---
name: investigate-change-incident
description: Investigate a production incident that may have been caused by a recent code, config or deploy change, and report the ranked suspect changes with cited evidence.
allowed-tools: start_investigation get_case
---

# Investigate a change-induced incident

1. Find the incident's Jira issue key. Use the issue the user is viewing. If there is none, ask for the key.
2. If the user asks for results, call `get_case` with the issue key first. If they ask you to investigate, or no case exists, call `start_investigation`.
3. After starting, tell the user the case ID and that it usually takes a minute or two. Then call `get_case`. If it is still queued or running, say which step it is on and ask the user to check back. Don't call it over and over.
4. When the case is done, report:
   - the top hypothesis, its confidence and a link to the suspect change
   - each claim with its evidence IDs, as links
   - the suggested fix, if there is one
   - what to check next
5. Always pass on anything in `notes`, because it says what the result is missing. Mention rejected claims if there are any, and why they were rejected.

If there are no hypotheses, say so. Never fill the gap with your own theory. If the case failed, offer to start it again.
