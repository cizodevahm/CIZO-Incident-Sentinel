/**
 * Confluence runbook search.
 * A "runbook" is any Confluence page with the label "runbook" or with "runbook" in its title.
 * NOTE: the app must also be installed on Confluence (forge install --product confluence).
 */
import api, { route } from '@forge/api';

async function confluence(path) {
  const res = await api.asUser().requestConfluence(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Confluence API ${res.status}: ${body.slice(0, 300)}`);
  }
  return res.json();
}

const stripHtml = (html) =>
  (html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/@@@(end)?hl@@@/g, '')
    .replace(/\s+/g, ' ')
    .trim();

async function searchCql(cql, limit) {
  const data = await confluence(route`/wiki/rest/api/search?cql=${cql}&limit=${limit}`);
  const base = data._links?.base || ''; // e.g. https://site.atlassian.net/wiki
  return (data.results || [])
    .filter((r) => r.content?.id)
    .map((r) => ({
      id: r.content.id,
      title: r.content.title || stripHtml(r.title),
      excerpt: stripHtml(r.excerpt).slice(0, 240),
      path: r.url, // relative to /wiki, the UI builds the full link
      url: base && r.url ? `${base}${r.url}` : null, // full link, used by the Rovo actions
    }));
}

/**
 * Find runbooks for the given terms.
 * Returns { runbooks: [...], exactMatch: boolean }
 */
export async function findRunbooks(terms, limit = 3) {
  const clean = terms.map((t) => t.replace(/["\\]/g, '').trim()).filter(Boolean).slice(0, 6);
  const runbookClause = '(label = "runbook" OR title ~ "runbook")';

  if (clean.length) {
    const textClause = clean.map((t) => `text ~ "${t}"`).join(' OR ');
    const runbooks = await searchCql(`type = page AND ${runbookClause} AND (${textClause})`, limit);
    if (runbooks.length) return { runbooks, exactMatch: true };
  }
  // Fallback: any runbook (e.g. a general incident response runbook).
  const runbooks = await searchCql(`type = page AND ${runbookClause}`, limit);
  return { runbooks, exactMatch: false };
}

/** Read a runbook page and extract its steps (list items), max 8. */
export async function getRunbookSteps(pageId) {
  const data = await confluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`);
  const html = data.body?.storage?.value || '';
  const items = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => stripHtml(m[1])).filter(Boolean);
  if (items.length) return items.slice(0, 8);
  // No list in the page: fall back to the first paragraphs.
  return [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => stripHtml(m[1])).filter(Boolean).slice(0, 5);
}
