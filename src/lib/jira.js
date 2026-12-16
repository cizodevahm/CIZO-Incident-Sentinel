/**
 * Jira / Jira Service Management REST calls.
 * All calls use asUser(), so Jira enforces the current user's own permissions.
 */
import api, { route } from '@forge/api';

// ---------- helpers ----------

async function jira(path, options = {}) {
  const res = await api.asUser().requestJira(path, {
    ...options,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Jira API ${res.status}: ${body.slice(0, 300)}`);
  }
  return res.status === 204 ? null : res.json();
}

/** Convert Atlassian Document Format (rich text JSON) into plain text. */
export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  const children = (node.content || []).map(adfToText).join(node.type === 'doc' ? '\n' : '');
  return ['paragraph', 'heading', 'listItem'].includes(node.type) ? `${children}\n` : children;
}

/** Build a simple ADF document: a list of paragraphs, lines starting with "- " become bullets. */
export function textToAdf(lines) {
  const content = [];
  let bullets = null;
  for (const line of lines) {
    if (line.startsWith('- ')) {
      bullets = bullets || { type: 'bulletList', content: [] };
      bullets.content.push({ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: line.slice(2) }] }] });
      continue;
    }
    if (bullets) { content.push(bullets); bullets = null; }
    content.push(line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' });
  }
  if (bullets) content.push(bullets);
  return { type: 'doc', version: 1, content };
}

// Read a JSM select field (e.g. Urgency, Impact) by its display name.
function fieldByName(data, name) {
  const entry = Object.entries(data.names || {}).find(([, n]) => (n || '').toLowerCase() === name);
  if (!entry) return null;
  const value = data.fields[entry[0]];
  return value?.value || value?.name || (typeof value === 'string' ? value : null);
}

// ---------- incidents ----------

export async function getIncident(issueKey) {
  const data = await jira(route`/rest/api/3/issue/${issueKey}?expand=names`);
  const f = data.fields;
  return {
    key: data.key,
    id: data.id,
    summary: f.summary,
    description: adfToText(f.description).trim(),
    priority: f.priority?.name || null,
    status: f.status?.name || null,
    issueType: f.issuetype?.name || null,
    projectKey: f.project?.key,
    labels: f.labels || [],
    assignee: f.assignee?.displayName || null,
    urgency: fieldByName(data, 'urgency'),
    impact: fieldByName(data, 'impact'),
  };
}

/** Find previous incidents in the same project that mention the same terms. */
export async function findSimilarIncidents(incident, terms, max = 5) {
  const clean = terms.map((t) => t.replace(/["\\]/g, '').trim()).filter(Boolean).slice(0, 6);
  if (!clean.length) return [];
  const textClause = clean.map((t) => `text ~ "\\"${t}\\""`).join(' OR ');
  // `issuetype not in subTaskIssueTypes()` leaves out subtasks: these are response tasks
  // (including the "[Sentinel] ..." ones this app creates), not past incidents.
  const jql =
    `project = "${incident.projectKey}" AND issuekey != "${incident.key}" ` +
    `AND issuetype not in subTaskIssueTypes() AND (${textClause}) ORDER BY created DESC`;

  const data = await jira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    body: JSON.stringify({ jql, maxResults: 10, fields: ['summary', 'status', 'resolution', 'assignee', 'comment', 'resolutiondate'] }),
  });

  const issues = (data.issues || []).map((issue) => {
    const f = issue.fields;
    const comments = f.comment?.comments || [];
    const lastComment = comments.length ? adfToText(comments[comments.length - 1].body).trim() : '';
    const done = f.status?.statusCategory?.key === 'done' || !!f.resolution;
    return {
      key: issue.key,
      summary: f.summary,
      status: f.status?.name,
      done,
      resolution: f.resolution?.name || null,
      resolvedOn: f.resolutiondate ? f.resolutiondate.slice(0, 10) : null,
      assignee: f.assignee?.displayName || null,
      resolutionNote: lastComment ? lastComment.slice(0, 220) : f.resolution?.name || 'No resolution notes recorded',
    };
  });

  // Resolved incidents first (they have a known resolution to learn from).
  return issues.sort((a, b) => Number(b.done) - Number(a.done)).slice(0, max);
}

// ---------- write actions (only called after human approval) ----------

async function getSubtaskTypeId(projectKey) {
  const data = await jira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`);
  const types = data.issueTypes || data.values || [];
  const subtask = types.find((t) => t.subtask);
  if (!subtask) throw new Error(`Project ${projectKey} has no subtask work type enabled.`);
  return subtask.id;
}

export async function createSubtasks(incident, summaries) {
  const typeId = await getSubtaskTypeId(incident.projectKey);
  const created = [];
  for (const summary of summaries) {
    const result = await jira(route`/rest/api/3/issue`, {
      method: 'POST',
      body: JSON.stringify({
        fields: {
          project: { key: incident.projectKey },
          parent: { key: incident.key },
          issuetype: { id: typeId },
          summary: `[Sentinel] ${summary}`.slice(0, 250),
          description: textToAdf([`Response action recommended by CIZO Incident Sentinel for ${incident.key} and approved by a responder.`]),
        },
      }),
    });
    created.push(result.key);
  }
  return created;
}

/** Add an INTERNAL comment (visible to agents only, not the customer). */
export async function addInternalComment(issueKey, lines) {
  await jira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    body: JSON.stringify({
      body: textToAdf(lines),
      properties: [{ key: 'sd.public.comment', value: { internal: true } }],
    }),
  });
}

export async function addLabel(issueKey, label) {
  await jira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    body: JSON.stringify({ update: { labels: [{ add: label }] } }),
  });
}
