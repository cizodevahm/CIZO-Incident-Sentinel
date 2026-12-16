/**
 * CIZO Incident Sentinel - issue panel (UI Kit).
 * Shows the triage and lets a human approve which response actions to apply.
 * Only UI Kit components from @forge/react may be used here (no <div> etc.).
 */
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Checkbox,
  DynamicTable,
  Heading,
  Inline,
  Link,
  List,
  ListItem,
  LoadingButton,
  Lozenge,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Tag,
  TagGroup,
  Text,
  useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';

// Severity -> lozenge colour.
const SEVERITY_APPEARANCE = { SEV1: 'removed', SEV2: 'moved', SEV3: 'inprogress', SEV4: 'default' };

const App = () => {
  const context = useProductContext();
  const siteUrl = context?.siteUrl || '';

  const [triage, setTriage] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState([]); // one boolean per recommended action
  const [addNote, setAddNote] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyResult, setApplyResult] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await invoke('getTriage');
      setTriage(data);
      setSelected(data.analysis.recommendedActions.map(() => true));
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const approvedSubtasks = triage ? triage.analysis.recommendedActions.filter((_, i) => selected[i]) : [];

  const apply = async () => {
    setApplying(true);
    try {
      const result = await invoke('applyActions', { subtasks: approvedSubtasks, addNote });
      setApplyResult(result);
    } catch (e) {
      setApplyResult({ createdSubtasks: [], noteAdded: false, errors: [e.message || String(e)] });
    } finally {
      setApplying(false);
      setConfirmOpen(false);
    }
  };

  if (loading) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="medium" />
        <Text>Analysing incident...</Text>
      </Inline>
    );
  }

  if (error) {
    return (
      <SectionMessage appearance="error" title="Sentinel could not analyse this incident">
        <Text>{error}</Text>
        <Button onClick={load}>Try again</Button>
      </SectionMessage>
    );
  }

  const { analysis, owner, runbooks, runbookExactMatch, runbookSteps, similarIncidents, warnings } = triage;
  const topRunbook = runbooks[0];

  const similarTable = {
    head: {
      cells: [
        { key: 'key', content: 'Incident' },
        { key: 'status', content: 'Status' },
        { key: 'note', content: 'How it was resolved' },
      ],
    },
    rows: similarIncidents.map((s) => ({
      key: s.key,
      cells: [
        { key: 'key', content: <Link href={`${siteUrl}/browse/${s.key}`} openNewTab>{`${s.key} - ${s.summary}`}</Link> },
        { key: 'status', content: <Lozenge appearance={s.done ? 'success' : 'inprogress'}>{s.status}</Lozenge> },
        { key: 'note', content: s.resolutionNote },
      ],
    })),
  };

  return (
    <Stack space="space.200">
      {/* ---- Header: severity + type ---- */}
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance={SEVERITY_APPEARANCE[analysis.severity]} isBold>
          {`${analysis.severity} - ${analysis.severityLabel}`}
        </Lozenge>
        <Strong>{analysis.incidentType}</Strong>
        <Text>{`Confidence: ${analysis.confidence}`}</Text>
        <Button appearance="subtle" onClick={load}>Re-analyse</Button>
      </Inline>

      {warnings.length > 0 && (
        <SectionMessage appearance="warning" title="Some data could not be loaded">
          <List type="unordered">
            {warnings.map((w) => <ListItem key={w}>{w}</ListItem>)}
          </List>
        </SectionMessage>
      )}

      {/* ---- Why ---- */}
      <Box>
        <Heading as="h4">Why this severity</Heading>
        <List type="unordered">
          {analysis.reasons.map((r) => <ListItem key={r}>{r}</ListItem>)}
        </List>
      </Box>

      {/* ---- Affected systems ---- */}
      <Box>
        <Heading as="h4">Affected systems</Heading>
        {analysis.affectedSystems.length ? (
          <TagGroup>
            {analysis.affectedSystems.map((s) => <Tag key={s} text={s} />)}
          </TagGroup>
        ) : (
          <Text>No known systems detected in the description.</Text>
        )}
      </Box>

      {/* ---- Owner & escalation ---- */}
      <Box>
        <Heading as="h4">Recommended owner and escalation</Heading>
        <Text>
          <Strong>Owner team: </Strong>
          {owner.team}
        </Text>
        {owner.experiencedResponders.length > 0 && (
          <Text>
            <Strong>Handled similar incidents: </Strong>
            {owner.experiencedResponders.join(', ')}
          </Text>
        )}
        <List type="ordered">
          {analysis.escalation.map((e) => <ListItem key={e}>{e}</ListItem>)}
        </List>
      </Box>

      {/* ---- Runbook ---- */}
      <Box>
        <Heading as="h4">Runbook</Heading>
        {topRunbook ? (
          <Stack space="space.050">
            <Link href={`${siteUrl}/wiki${topRunbook.path}`} openNewTab>{topRunbook.title}</Link>
            {!runbookExactMatch && <Text>No exact match - showing a general runbook.</Text>}
            {runbookSteps.length > 0 && (
              <List type="ordered">
                {runbookSteps.map((s, i) => <ListItem key={`${i}-${s}`}>{s}</ListItem>)}
              </List>
            )}
            {runbooks.length > 1 && (
              <Text>
                {'Also relevant: '}
                {runbooks.slice(1).map((r) => r.title).join(', ')}
              </Text>
            )}
          </Stack>
        ) : (
          <Text>No runbook found. Add the label "runbook" to your Confluence runbook pages.</Text>
        )}
      </Box>

      {/* ---- Similar incidents ---- */}
      <Box>
        <Heading as="h4">Similar previous incidents</Heading>
        {similarIncidents.length ? (
          <DynamicTable head={similarTable.head} rows={similarTable.rows} />
        ) : (
          <Text>No similar incidents found in this project.</Text>
        )}
      </Box>

      {/* ---- Human approval ---- */}
      <Box>
        <Heading as="h4">Recommended response actions (needs your approval)</Heading>
        <Stack space="space.050">
          {analysis.recommendedActions.map((action, i) => (
            <Checkbox
              key={action}
              label={`Create subtask: ${action}`}
              isChecked={!!selected[i]}
              onChange={() => setSelected(selected.map((v, j) => (j === i ? !v : v)))}
            />
          ))}
          <Checkbox label="Add internal triage note to this incident" isChecked={addNote} onChange={() => setAddNote(!addNote)} />
        </Stack>
      </Box>

      <Inline space="space.100">
        <Button
          appearance="primary"
          isDisabled={approvedSubtasks.length === 0 && !addNote}
          onClick={() => {
            setApplyResult(null);
            setConfirmOpen(true);
          }}
        >
          Review and apply
        </Button>
      </Inline>

      {applyResult && (
        <SectionMessage
          appearance={applyResult.errors.filter((e) => !e.startsWith('Label')).length ? 'warning' : 'success'}
          title="Actions applied"
        >
          {applyResult.createdSubtasks.length > 0 && (
            <Text>{`Subtasks created: ${applyResult.createdSubtasks.join(', ')} (refresh the page to see them)`}</Text>
          )}
          {applyResult.noteAdded && <Text>Internal triage note added.</Text>}
          {applyResult.errors.map((e) => <Text key={e}>{e}</Text>)}
        </SectionMessage>
      )}

      {/* ---- Confirmation modal: nothing is written before this is approved ---- */}
      <ModalTransition>
        {confirmOpen && (
          <Modal onClose={() => setConfirmOpen(false)}>
            <ModalHeader>
              <ModalTitle>Approve these changes?</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Text>Sentinel will make these changes to this incident:</Text>
              <List type="unordered">
                {approvedSubtasks.map((s) => <ListItem key={s}>{`Create subtask "[Sentinel] ${s}"`}</ListItem>)}
                {addNote && <ListItem>Add an internal triage note and the label "sentinel-triaged"</ListItem>}
              </List>
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setConfirmOpen(false)}>Cancel</Button>
              <LoadingButton appearance="primary" isLoading={applying} onClick={apply}>Approve and apply</LoadingButton>
            </ModalFooter>
          </Modal>
        )}
      </ModalTransition>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
