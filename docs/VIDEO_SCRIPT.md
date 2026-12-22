# DevSherlock video script (Remotion)

A 4-minute pitch with a real product demo. Target 4:05, hard limit 4:45, so it stays under the 5-minute rule.

- **Format:** 1920 × 1080, 30 fps, 16:9
- **Voice:** confident, calm and warm, like a senior engineer showing a tool they trust. Not a hype advert. About 150 words a minute.
- **Story:** the pain of an incident, why AI alone isn't enough, the demo, how it works, then try it.
- **Rule for every claim:** everything the voiceover says must be visible in the recording. The judges will install the app and
  check.

## How to build it in Remotion

1. Record the screen clips in the asset list first, at 1920 × 1080 and 125% browser zoom.
2. Generate one voiceover file per scene (`vo/01-hook.mp3` and so on), not one long file. Then a scene can be re-recorded without
   re-timing the rest.
3. Set each scene's length from its audio: `durationInFrames = Math.ceil((audioSeconds + padSeconds) * 30)`. Use
   `getAudioDurationInSeconds()` from `@remotion/media-utils` in `calculateMetadata`. The frame counts below are targets, not
   rules.
4. Put each scene in its own `<Sequence>`, with the voiceover as `<Audio>` and the clips as `<OffthreadVideo>`. Use `startFrom`
   and `endAt` to trim clips. Speed up only waiting time, never the result appearing.
5. Burn in captions from the voiceover text. Many judges watch without sound.

```ts
// Scene list for Remotion. `pad` is silence after the voiceover, in seconds.
export const scenes = [
  { id: '01-hook', vo: 'vo/01-hook.mp3', pad: 0.6, target: 540 },
  { id: '02-problem', vo: 'vo/02-problem.mp3', pad: 0.5, target: 600 },
  { id: '03-intro', vo: 'vo/03-intro.mp3', pad: 0.8, target: 330 },
  { id: '04-investigate', vo: 'vo/04-investigate.mp3', pad: 0.5, target: 750 },
  { id: '05-culprit', vo: 'vo/05-culprit.mp3', pad: 0.8, target: 1170 },
  { id: '06-receipts', vo: 'vo/06-receipts.mp3', pad: 0.5, target: 570 },
  { id: '07-rejected', vo: 'vo/07-rejected.mp3', pad: 0.8, target: 750 },
  { id: '08-approve', vo: 'vo/08-approve.mp3', pad: 0.5, target: 600 },
  { id: '09-everywhere', vo: 'vo/09-everywhere.mp3', pad: 0.5, target: 750 },
  { id: '10-how', vo: 'vo/10-how.mp3', pad: 0.5, target: 750 },
  { id: '11-why', vo: 'vo/11-why.mp3', pad: 0.5, target: 540 },
  { id: '12-close', vo: 'vo/12-close.mp3', pad: 2.0, target: 300 },
] as const; // targets add up to 7,650 frames = 4:15
```

## Scenes

### 1. Hook (0:00–0:18, about 540 frames)

**Visual:** black screen. A clock types in: `02:14 AM`. A phone notification slides in: *"P1 · payments-service · Checkout
500s"*. Then a stat counts up from 0% to 34%, labelled *"checkouts failing"*. Cut to the real OPS-5 recording, slowly zooming
into the stack trace.

**On-screen text:** `02:14 AM` · `34% of checkouts failing`

**Voiceover:**
> It's two in the morning. Checkout is failing for a third of your customers. Every minute costs money, and trust.
> And the first question is always the same: what changed?

### 2. The problem (0:18–0:38, about 600 frames)

**Visual:** browser tabs multiply across the screen, labelled *Pull requests*, *Old incidents*, *Runbooks*, *Postmortems*,
*Logs*. They stack up until the screen is crowded. Then the tabs fade, and one floating chat bubble appears: *"The root cause
is probably the database."* A large question mark replaces the confident tone.

**On-screen text:** `5 tools. 0 answers.` then `"Probably" isn't good enough at 2 a.m.`

**Voiceover:**
> So you start opening tabs. Pull requests. Old incidents. Runbooks. The answer is in there somewhere, and the error message
> is often pointing at the wrong place.
> AI can search faster than you. But would you roll back production because a chatbot sounded confident?

### 3. Introducing DevSherlock (0:38–0:49, about 330 frames)

**Visual:** everything clears to a clean background. The DevSherlock name animates in, then the tagline underneath.

**On-screen text:** `DevSherlock` · `From production incident to root cause, with receipts.`

**Voiceover:**
> Meet DevSherlock. It finds the change that caused your incident, and it shows you the evidence for every single claim.

### 4. One click to investigate (0:49–1:14, about 750 frames)

**Recording:** `rec-01-investigate.mp4`. OPS-5 with the DevSherlock panel open. Click **Investigate**, wait for the progress bar,
and stop when the result appears. Keep it real time, or speed up the waiting only and show a `2× speed` badge.

**Overlay:** while the progress bar moves, show three small labels in turn: `Jira and Confluence, read as you` ·
`Pull requests from the last 72 hours` · `Diffs compared with the stack trace`.

**Voiceover:**
> It lives right inside the Jira incident. One click.
> DevSherlock reads the incident, past incidents and your Confluence runbooks, with your own permissions, so it only sees what
> you can see. It pulls every change merged in the seventy-two hours before the incident, and compares each diff with the stack
> trace, file by file and line by line.

### 5. The culprit (1:14–1:53, about 1,170 frames)

**Recording:** `rec-02-culprit.mp4`. Hypothesis 1 with its confidence, then click the suspect change and show the retry loop
in the pull request diff.

**Overlay:** highlight box on hypothesis 1. On the diff, a highlight on the loop that calls `getConnection()` and never
closes a rejected connection. Then a split label: `Symptom: connection pool` versus `Cause: retry loop that leaks connections`.

**Voiceover:**
> In under half a minute, it names a suspect: pull request one, "Reduce DB pool timeout and add retry".
> And it explains why. The new retry loop takes a connection, checks it, and if the check fails, simply takes another one.
> It never closes the bad one. Every failed check leaks a connection, until the pool is empty.
> Notice what it did not do. The error came from the connection pool, but the pool is only the symptom. And two other changes,
> merged later, didn't fool it.

> **Check before recording:** read the hypothesis on screen. If the AI's wording differs, keep the meaning and match its words.

### 6. Receipts (1:53–2:12, about 570 frames)

**Recording:** `rec-03-receipts.mp4`. Point at the evidence IDs next to the claims. Click one, show the pull request. Click
another, show the runbook or postmortem in Confluence.

**Overlay:** small receipt icons pop beside each evidence ID.

**Voiceover:**
> This is what makes it different. Every claim comes with a receipt. This one links to the pull request. This one links to your
> own runbook. You don't have to trust DevSherlock. You can check it, in one click.

### 7. It checks its own work (2:12–2:37, about 750 frames)

**Recording:** `rec-04-rejected.mp4`. Click **Show rejected claims** and hold on one rejection with its reason.

**Overlay:** slowly zoom in on one rejection reason, then show the label `Rejected claims are shown, not hidden`.

**Voiceover:**
> And here's my favourite part. Before you ever see a result, a second AI checks each claim against the evidence it cites.
> If a claim doesn't hold up, it's rejected. But DevSherlock doesn't quietly hide its mistakes. It shows you what it threw away,
> and why. That's how you earn trust from engineers.

> **Check before recording:** if the run has no rejected claims, click **Investigate again** and record a run that has some.

### 8. You stay in control (2:37–2:57, about 600 frames)

**Recording:** `rec-05-approve.mp4`. Scroll to the suggested fix patch. Click **Post RCA comment**. Show the success message,
then the comment in the Jira activity feed with its evidence links.

**On-screen text:** `Nothing changes until you approve.` · `Every approval is logged.`

**Voiceover:**
> It even suggests a fix. And until now, nothing in Jira has changed. DevSherlock never writes anything on its own.
> When you approve, it posts the root cause, the evidence and the fix as one comment, under your name. And that approval is
> logged.

### 9. Wherever you work (2:57–3:22, about 750 frames)

**Recording:** `rec-06-rovo.mp4`, then `rec-07-studio.mp4`. First, Rovo chat with the DevSherlock agent answering "What did you
find for OPS-5?". Then a custom Rovo Studio agent calling the **Get investigation case** tool.

**On-screen text:** `Rovo agent` then `MCP tool, read-only`

**Voiceover:**
> And it goes where your team already works. Ask the DevSherlock agent in Rovo. Start an investigation from chat, or ask what it
> found.
> It's also an MCP server, so your other AI agents can read the same case, like this one built in Rovo Studio. Read-only, and
> always within your Jira permissions.

### 10. How it works (3:22–3:47, about 750 frames)

**Visual:** an animated pipeline with five boxes lighting up in turn. Under each box, a short caption.

| Box | Caption |
| --- | --- |
| Gather | Jira, Confluence, Bitbucket |
| Score | Stack trace against diffs, in code |
| Rank | AI explains the top suspects |
| Verify | Second AI checks every claim |
| Approve | A person decides |

**On-screen text at the end:** `Built on Atlassian Forge · Forge LLMs · Rovo · MCP`

**Voiceover:**
> Under the hood, the search and the scoring are plain code, so the AI only sees a short list of suspects and the evidence.
> Then it ranks them, a second model verifies every claim, and a person makes the final call.
> It's built entirely on Atlassian Forge, with Forge-hosted AI. No external API keys.

### 11. Why it matters (3:47–4:05, about 540 frames)

**Visual:** return to the opening clock, `02:14 AM`. The tabs from scene 2 fly back in and collapse into the single
DevSherlock panel.

**On-screen text:** `Less searching. More fixing.` · `Answers you can verify.`

**Voiceover:**
> Incidents will always happen. Hunting through tabs at two in the morning shouldn't have to.
> DevSherlock gives your on-call engineer a ranked suspect, the evidence behind it, and a fix to review, in under a minute.

### 12. Close (4:05–4:15, about 300 frames)

**Recording:** `rec-08-demo-data.mp4`, three seconds of the admin page with **Load demo data**. Then the closing card.

**On-screen text:** `DevSherlock` · `From production incident to root cause, with receipts.` · `Install it, load the demo, and try it in
minutes.`

**Voiceover:**
> Install it, click Load demo data, and try it yourself. DevSherlock. From production incident to root cause, with receipts.

## Screen recordings to capture

| File | Shows | Length |
| --- | --- | --- |
| `rec-00-ops5.mp4` | OPS-5 issue, slow scroll from the summary to the stack trace | 10 s |
| `rec-01-investigate.mp4` | Click **Investigate** until the result appears | 15–25 s |
| `rec-02-culprit.mp4` | Hypothesis 1, then the suspect pull request and its retry loop | 25 s |
| `rec-03-receipts.mp4` | Click two evidence links: the pull request and the runbook or postmortem | 15 s |
| `rec-04-rejected.mp4` | **Show rejected claims**, hold on one reason | 10 s |
| `rec-05-approve.mp4` | Suggested fix, **Post RCA comment**, the posted comment | 15 s |
| `rec-06-rovo.mp4` | Rovo chat with the DevSherlock agent | 15 s |
| `rec-07-studio.mp4` | Rovo Studio agent using **Get investigation case** | 10 s |
| `rec-08-demo-data.mp4` | Admin page with **Load demo data** | 5 s |

## Pronunciation for the voiceover

Add these to your text-to-speech tool, or spell them this way in the script it reads.

| Word | Say |
| --- | --- |
| DevSherlock | dev-SHER-lock |
| Rovo | ROH-voh |
| MCP | M C P |
| OPS-5 | ops five |
| RCA | R C A |
| 72 | seventy-two |

## Before you record

- Delete the `DSDEMO` project and Confluence space on one-atlas, so OPS-5 doesn't show the postmortem and runbook twice.
- Click **Investigate again** on OPS-5, so the panel shows a case made by the current version.
- Read the result, then match the voiceover in scenes 5 and 7 to what is on screen.
- Turn on secure DNS, set the browser zoom to 125%, close other tabs, turn off notifications, and hide the bookmarks bar.
- Make sure no email address, API token or personal account name is visible.

## Before you upload

- Watch the full video once at normal speed. Check it is under 5 minutes and that every claim in the voiceover appears on screen.
- If the voiceover is AI-generated, check the Devpost rules allow it. Say so in the description if the rules ask.
- Only use music you have the rights to, such as royalty-free tracks, and keep it under the voice.
- Upload to YouTube as **Public**, check it plays in a private window, and paste the link into `docs/DEVPOST.md`.
