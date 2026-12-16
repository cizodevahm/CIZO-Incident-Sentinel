/**
 * Combines everything into one triage result. Used by both the issue panel and the Rovo agent.
 */
import { getIncident, findSimilarIncidents, createSubtasks, addInternalComment, addLabel } from './jira';
import { findRunbooks, getRunbookSteps } from './confluence';
import { analyzeIncident } from './analysis';

export async function buildTriage(issueKey) {
  const incident = await getIncident(issueKey);
  const analysis = analyzeIncident(incident);
  const warnings = [];

  // Runbooks and similar incidents are fetched in parallel. If one fails
  // (e.g. app not installed on Confluence) the rest of the triage still works.
  const [runbookResult, similarResult] = await Promise.allSettled([
    findRunbooks(analysis.searchTerms),
    findSimilarIncidents(incident, analysis.searchTerms),
  ]);

  let runbooks = [];
  let runbookExactMatch = false;
  let runbookSteps = [];
  if (runbookResult.status === 'fulfilled') {
    runbooks = runbookResult.value.runbooks;
    runbookExactMatch = runbookResult.value.exactMatch;
    if (runbooks.length) {
      try {
        runbookSteps = await getRunbookSteps(runbooks[0].id);
      } catch (e) {
        warnings.push(`Could not read runbook steps: ${e.message}`);
      }
    }
  } else {
    warnings.push(`Confluence runbook search failed: ${runbookResult.reason?.message}`);
  }

  let similarIncidents = [];
  if (similarResult.status === 'fulfilled') similarIncidents = similarResult.value;
  else warnings.push(`Similar incident search failed: ${similarResult.reason?.message}`);

  // Owner recommendation: owning team + people who handled similar incidents.
  const experiencedResponders = [...new Set(similarIncidents.map((s) => s.assignee).filter(Boolean))].slice(0, 3);

  return {
    incident,
    analysis,
    owner: { team: analysis.ownerTeam, experiencedResponders },
    runbooks,
    runbookExactMatch,
    runbookSteps,
    similarIncidents,
    warnings,
    generatedAt: new Date().toISOString(),
  };
}

/** Text of the internal triage note added to the incident after approval. */
export function triageNoteLines(triage, createdKeys = []) {
  const a = triage.analysis;
  const lines = [
    'CIZO Incident Sentinel - triage summary (approved by responder)',
    `Severity: ${a.severity} (${a.severityLabel}) - Type: ${a.incidentType} - Confidence: ${a.confidence}`,
    `Affected systems: ${a.affectedSystems.join(', ') || 'not identified'}`,
    `Recommended owner: ${triage.owner.team}`,
    'Why:',
    ...a.reasons.map((r) => `- ${r}`),
  ];
  if (triage.runbooks[0]) lines.push(`Runbook: ${triage.runbooks[0].title}`);
  if (triage.similarIncidents.length) lines.push(`Similar incidents: ${triage.similarIncidents.map((s) => s.key).join(', ')}`);
  if (createdKeys.length) lines.push(`Response subtasks created: ${createdKeys.join(', ')}`);
  return lines;
}

/**
 * Apply ONLY the actions the human approved.
 * approved = { subtasks: string[], addNote: boolean }
 */
export async function applyApprovedActions(issueKey, approved) {
  const triage = await buildTriage(issueKey);
  const result = { createdSubtasks: [], noteAdded: false, labelAdded: false, errors: [] };

  if (approved.subtasks?.length) {
    try {
      result.createdSubtasks = await createSubtasks(triage.incident, approved.subtasks);
    } catch (e) {
      result.errors.push(`Subtasks: ${e.message}`);
    }
  }
  if (approved.addNote) {
    try {
      await addInternalComment(issueKey, triageNoteLines(triage, result.createdSubtasks));
      result.noteAdded = true;
    } catch (e) {
      result.errors.push(`Triage note: ${e.message}`);
    }
    try {
      await addLabel(issueKey, 'sentinel-triaged');
      result.labelAdded = true;
    } catch (e) {
      // Labels may not be on the edit screen of the work type - not critical.
      result.errors.push(`Label (optional): ${e.message}`);
    }
  }
  return result;
}
