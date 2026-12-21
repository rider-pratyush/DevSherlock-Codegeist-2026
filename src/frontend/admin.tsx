// Jira admin page (UI Kit): loads the demo incident, so the app can be tried on any site.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Box, Heading, Link, List, ListItem, LoadingButton, ProgressBar, SectionMessage, Spinner, Stack, Strong, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import type { DemoStatus } from '../demo/load';
import type { AdminResult } from '../resolvers/admin';

const App = () => {
  const [status, setStatus] = useState<DemoStatus>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    invoke('demoStatus')
      .then((result) => setStatus(result as DemoStatus))
      .catch(() => setError('DevSherlock could not load. Reload the page to try again.'));
  }, []);

  const load = async () => {
    setLoading(true);
    setError(undefined);
    try {
      for (let first = true, more = true; more; first = false) {
        const result = (await invoke('loadDemo', { first })) as AdminResult;
        if (!result.ok) {
          setError(result.message);
          break;
        }
        setStatus(result.status);
        more = result.status.next !== undefined;
      }
    } catch {
      setError('Loading stopped. Click the button again to continue where it left off.');
    }
    setLoading(false);
  };

  if (!status) return error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : <Spinner label="Loading" />;
  const finished = status.next === undefined;
  const label = finished ? (status.noConfluence ? 'Try Confluence again' : 'Check demo data') : status.done > 0 ? 'Continue loading' : 'Load demo data';

  return (
    <Stack space="space.200">
      <Heading size="medium">Try DevSherlock with demo data</Heading>
      <Text>This adds a fictional production incident to your site, with the history DevSherlock needs to investigate it:</Text>
      <List type="unordered">
        <ListItem>A new Jira project with one open incident, three past incidents and one finished task</ListItem>
        <ListItem>A new Confluence space with a postmortem and a runbook</ListItem>
      </List>
      <Text>Your existing projects and spaces are not changed. The items are created in your name. To remove them later, delete the project and the space.</Text>

      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {loading && !finished && (
        <Stack space="space.100">
          <Text>{status.next}</Text>
          <ProgressBar value={status.done / status.total} ariaLabel="Demo data progress" />
        </Stack>
      )}

      {finished && status.liveIssueUrl && (
        <SectionMessage appearance="success" title="The demo data is ready">
          <Text>Next: open <Link href={status.liveIssueUrl} openNewTab>{`${status.liveIssueKey}: Checkout 500s`}</Link>, add the <Strong>DevSherlock</Strong> panel and click <Strong>Investigate</Strong>.</Text>
        </SectionMessage>
      )}
      {status.noConfluence && (
        <SectionMessage appearance="warning">
          <Text>The Confluence space could not be created, so the postmortem and runbook are missing. The investigation still works without them. To add them, connect DevSherlock to Confluence, then try again.</Text>
        </SectionMessage>
      )}
      <Box><LoadingButton appearance={finished ? 'default' : 'primary'} isLoading={loading} onClick={() => void load()}>{label}</LoadingButton></Box>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
