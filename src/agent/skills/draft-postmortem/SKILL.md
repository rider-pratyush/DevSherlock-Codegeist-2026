---
name: draft-postmortem
description: Draft a blameless postmortem for a resolved incident from the DevSherlock case results, citing the evidence for each finding.
allowed-tools: get_case
---

# Draft a postmortem

1. Call `get_case` with the case ID or the Jira issue key. If there is no finished case, say so and stop. Don't draft without results.
2. Draft these sections: Summary, Impact, Timeline, Root cause, Fix, Follow-ups.
3. Use only facts from the case, and cite evidence IDs as links. Where the case has no answer, write "To be confirmed".
4. Keep it blameless: describe the change and the system, not the person who made the change.
5. Say that this is a draft. Don't publish it anywhere.
