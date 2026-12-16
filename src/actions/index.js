/**
 * Rovo action handlers. Rovo passes the action inputs as fields of `payload`,
 * plus `payload.context` (e.g. the Jira work item the user is looking at).
 * Rovo asks the user to confirm CREATE / UPDATE actions before they run.
 */
import { buildTriage, triageNoteLines } from '../lib/triage';
import { getIncident, createSubtasks, addInternalComment } from '../lib/jira';
import { findRunbooks } from '../lib/confluence';

const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/;

function resolveIssueKey(payload) {
  const key = (payload.issueKey || payload.context?.jira?.issueKey || '').trim().toUpperCase();
  return ISSUE_KEY.test(key) ? key : null;
}

const missingKey = 'No incident key found. Ask the user for the incident key, for example SEC-1.';

export async function analyzeIncidentAction(payload) {
  const issueKey = resolveIssueKey(payload);
  if (!issueKey) return missingKey;
  try {
    const t = await buildTriage(issueKey);
    // Return a compact result so the agent has everything it needs, and nothing more.
    return JSON.stringify({
      incident: { key: t.incident.key, summary: t.incident.summary, status: t.incident.status, priority: t.incident.priority },
      severity: `${t.analysis.severity} (${t.analysis.severityLabel})`,
      incidentType: t.analysis.incidentType,
      confidence: t.analysis.confidence,
      reasons: t.analysis.reasons,
      affectedSystems: t.analysis.affectedSystems,
      recommendedOwnerTeam: t.owner.team,
      peopleWhoHandledSimilarIncidents: t.owner.experiencedResponders,
      escalation: t.analysis.escalation,
      recommendedActions: t.analysis.recommendedActions,
      runbook: t.runbooks[0]
        ? { title: t.runbooks[0].title, url: t.runbooks[0].url, exactMatch: t.runbookExactMatch, steps: t.runbookSteps }
        : null,
      similarIncidents: t.similarIncidents,
      warnings: t.warnings,
    });
  } catch (e) {
    return `Could not analyse ${issueKey}: ${e.message}`;
  }
}

export async function searchRunbooksAction(payload) {
  const terms = String(payload.query || '').split(/[,;]|\s+/).filter((w) => w.length > 2);
  try {
    const { runbooks, exactMatch } = await findRunbooks(terms, 5);
    if (!runbooks.length) return 'No runbooks found in Confluence. Runbook pages must have the label "runbook" or "Runbook" in the title.';
    return JSON.stringify({ exactMatch, runbooks: runbooks.map((r) => ({ title: r.title, url: r.url, excerpt: r.excerpt })) });
  } catch (e) {
    return `Runbook search failed: ${e.message}`;
  }
}

export async function createSubtasksAction(payload) {
  const issueKey = resolveIssueKey(payload);
  if (!issueKey) return missingKey;
  const tasks = String(payload.tasks || '').split(/;|\n/).map((t) => t.trim()).filter(Boolean).slice(0, 10);
  if (!tasks.length) return 'No tasks were given.';
  try {
    const incident = await getIncident(issueKey);
    const created = await createSubtasks(incident, tasks);
    return `Created ${created.length} subtask(s) under ${issueKey}: ${created.join(', ')}`;
  } catch (e) {
    return `Creating subtasks failed: ${e.message}`;
  }
}

export async function addTriageNoteAction(payload) {
  const issueKey = resolveIssueKey(payload);
  if (!issueKey) return missingKey;
  const note = String(payload.note || '').trim();
  try {
    // If the agent gave no text, add the standard Sentinel triage summary.
    const lines = note ? ['CIZO Incident Sentinel (via Rovo, approved by user)', ...note.split('\n')] : triageNoteLines(await buildTriage(issueKey));
    await addInternalComment(issueKey, lines);
    return `Internal triage note added to ${issueKey}.`;
  } catch (e) {
    return `Adding the note failed: ${e.message}`;
  }
}
