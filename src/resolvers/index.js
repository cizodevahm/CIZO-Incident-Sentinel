/**
 * Backend functions called from the issue panel with invoke('...').
 * The incident key is taken from the Forge context (the page the user is on),
 * not from the frontend payload, so the panel can only act on its own incident.
 */
import Resolver from '@forge/resolver';
import { buildTriage, applyApprovedActions } from '../lib/triage';

const resolver = new Resolver();

resolver.define('getTriage', async ({ context }) => {
  const issueKey = context.extension.issue.key;
  return buildTriage(issueKey);
});

resolver.define('applyActions', async ({ payload, context }) => {
  const issueKey = context.extension.issue.key;
  const subtasks = Array.isArray(payload.subtasks) ? payload.subtasks.map(String).slice(0, 10) : [];
  return applyApprovedActions(issueKey, { subtasks, addNote: !!payload.addNote });
});

export const handler = resolver.getDefinitions();
