// Jira issue panel (UI Kit): start an investigation, follow its progress, read and approve the result.
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, ButtonGroup, CodeBlock, DynamicTable, Heading, Inline, Link, List, ListItem, LoadingButton, Lozenge, ProgressBar,
  SectionMessage, Spinner, Stack, Strong, Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import type { PanelResult, PanelState } from '../panelTypes';

type Investigation = NonNullable<PanelState['investigation']>;
type Hypothesis = Investigation['hypotheses'][number];

const POLL_MS = 3000;
const STEPS: Record<string, { label: string; progress: number }> = {
  gather: { label: 'Reading recent changes in Bitbucket', progress: 0.25 },
  score: { label: 'Scoring changes against the stack trace', progress: 0.4 },
  hypothesize: { label: 'Ranking suspects and writing hypotheses', progress: 0.6 },
  verify: { label: 'Checking every claim against its evidence', progress: 0.85 },
};
const KINDS: Record<string, string> = { issue: 'Incident', change: 'Change', incident: 'Past incident', runbook: 'Confluence page' };

const isRunning = (investigation?: Investigation) => investigation?.status === 'queued' || investigation?.status === 'running';

const Cite = ({ id, url }: { id: string; url?: string }) => (url ? <Link href={url} openNewTab>{id}</Link> : <Text>{id}</Text>);

const Confidence = ({ value }: { value: number }) => (
  <Lozenge appearance={value >= 0.7 ? 'success' : value >= 0.4 ? 'inprogress' : 'default'}>{`${Math.round(value * 100)}% confidence`}</Lozenge>
);

const HypothesisView = ({ hypothesis, rank }: { hypothesis: Hypothesis; rank: number }) => (
  <Stack space="space.100">
    <Inline space="space.100" alignBlock="center" shouldWrap>
      <Heading size="small">{`${rank}. ${hypothesis.title}`}</Heading>
      <Confidence value={hypothesis.confidence} />
    </Inline>
    {hypothesis.suspectChange.url && (
      <Text>Suspect change: <Link href={hypothesis.suspectChange.url} openNewTab>{hypothesis.suspectChange.title ?? hypothesis.suspectChange.id}</Link></Text>
    )}
    <List type="unordered">
      {hypothesis.claims.map((claim, i) => (
        <ListItem key={i}>
          <Inline space="space.075" shouldWrap>
            <Text>{claim.text}</Text>
            {claim.evidence.map((item) => <Cite key={item.id} id={item.id} url={item.url} />)}
          </Inline>
        </ListItem>
      ))}
    </List>
    {hypothesis.suggestedFix && (
      <Stack space="space.050">
        <Text><Strong>Suggested fix:</Strong> {hypothesis.suggestedFix.summary}</Text>
        {hypothesis.suggestedFix.patch && <CodeBlock language="diff" text={hypothesis.suggestedFix.patch} />}
      </Stack>
    )}
  </Stack>
);

const Evidence = ({ items }: { items: Investigation['evidence'] }) => (
  <Stack space="space.100">
    <Heading size="small">Evidence</Heading>
    <DynamicTable
      head={{ cells: [{ key: 'id', content: 'ID', width: 10 }, { key: 'kind', content: 'Type', width: 20 }, { key: 'source', content: 'Source', width: 70 }] }}
      rows={items.map((item) => ({
        key: item.id,
        cells: [
          { key: 'id', content: item.id },
          { key: 'kind', content: KINDS[item.kind] ?? item.kind },
          { key: 'source', content: <Link href={item.url} openNewTab>{item.title}</Link> },
        ],
      }))}
    />
  </Stack>
);

const Rejected = ({ claims }: { claims: Investigation['rejectedClaims'] }) => {
  const [open, setOpen] = useState(false);
  if (claims.length === 0) return <Text>No claims were rejected.</Text>;
  return (
    <Stack space="space.100">
      <Box><Button appearance="subtle" onClick={() => setOpen(!open)}>{`${open ? 'Hide' : 'Show'} rejected claims (${claims.length})`}</Button></Box>
      {open && (
        <List type="unordered">
          {claims.map((claim, i) => <ListItem key={i}>{claim.text} <Strong>Rejected: {claim.reason}</Strong></ListItem>)}
        </List>
      )}
    </Stack>
  );
};

const App = () => {
  const [state, setState] = useState<PanelState>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<'start' | 'postRca'>();
  const investigation = state?.investigation;
  const running = isRunning(investigation);

  const load = useCallback(async () => {
    try {
      // No metadata option is passed, so the response is the body itself.
      setState((await invoke('load')) as PanelState);
    } catch {
      setError('DevSherlock could not load. Reload the page to try again.');
    }
  }, []);

  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [running, load]);

  const act = async (action: 'start' | 'postRca') => {
    setBusy(action);
    setError(undefined);
    try {
      const result = (await invoke(action, { caseId: investigation?.caseId })) as PanelResult;
      if (result.ok) setState(result.state);
      else setError(result.message);
    } catch {
      setError('Something went wrong. Reload the page to see the current state.');
    }
    setBusy(undefined);
  };

  if (!state) return error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : <Spinner label="Loading" />;

  const step = STEPS[investigation?.step ?? 'gather'] ?? STEPS.gather!;
  const startButton = (label: string, primary: boolean) => (
    <LoadingButton appearance={primary ? 'primary' : 'default'} isLoading={busy === 'start'} isDisabled={busy !== undefined} onClick={() => void act('start')}>{label}</LoadingButton>
  );

  return (
    <Stack space="space.200">
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}

      {!investigation && (
        <Stack space="space.100">
          <Text>Find the change that most likely caused this incident, with evidence for every claim.</Text>
          <Box>{startButton('Investigate', true)}</Box>
        </Stack>
      )}

      {investigation && running && (
        <Stack space="space.100">
          <Text>{investigation.status === 'queued' ? 'Waiting to start' : step.label}</Text>
          <ProgressBar value={investigation.status === 'queued' ? 0.1 : step.progress} ariaLabel="Investigation progress" />
        </Stack>
      )}

      {investigation?.status === 'failed' && (
        <Stack space="space.100">
          <SectionMessage appearance="error"><Text>{investigation.error ?? 'The investigation failed.'}</Text></SectionMessage>
          <Box>{startButton('Try again', true)}</Box>
        </Stack>
      )}

      {investigation?.status === 'done' && (
        <Stack space="space.200">
          {investigation.notes.length > 0 && (
            <SectionMessage appearance="warning" title="Keep in mind">
              {investigation.notes.map((note, i) => <Text key={i}>{note}</Text>)}
            </SectionMessage>
          )}
          {investigation.hypotheses.length === 0 && <Text>No supported root cause was found.</Text>}
          {investigation.hypotheses.map((hypothesis, i) => <HypothesisView key={i} hypothesis={hypothesis} rank={i + 1} />)}
          <Rejected claims={investigation.rejectedClaims} />
          <Evidence items={investigation.evidence} />
          {investigation.rca && <SectionMessage appearance="success"><Text>The root-cause comment was posted on this issue.</Text></SectionMessage>}
          {!investigation.rca && investigation.hypotheses.length > 0 && (
            <Text>Post RCA comment adds hypothesis 1, its evidence links and the suggested fix as a comment from you.</Text>
          )}
          <ButtonGroup>
            {!investigation.rca && investigation.hypotheses.length > 0 && (
              <LoadingButton appearance="primary" isLoading={busy === 'postRca'} isDisabled={busy !== undefined} onClick={() => void act('postRca')}>Post RCA comment</LoadingButton>
            )}
            {startButton('Investigate again', false)}
          </ButtonGroup>
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
