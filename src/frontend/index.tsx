// Jira issue panel (UI Kit). Spike 1: hello panel that calls the resolver.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Heading, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

type Ping = { ok: boolean; issueKey: string | null };

const App = () => {
  const [ping, setPing] = useState<Ping | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    invoke<Ping>('ping')
      // No metadata option is passed, so the response is the body itself.
      .then((res) => setPing(res as Ping))
      .catch((e: unknown) => setError(String(e)));
  }, []);

  return (
    <Stack space="space.100">
      <Heading size="small">DevSherlock</Heading>
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {!error && !ping && <Spinner />}
      {ping && <Text>Connected. Issue: {ping.issueKey ?? 'unknown'}</Text>}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
