/**
 * Rule-based incident analysis.
 *
 * Deliberately deterministic and explainable: every severity decision comes
 * with a list of reasons, so a human approver can see WHY Sentinel suggests it.
 * (The conversational AI part is handled by the Rovo agent, which calls this.)
 */

// Incident "playbooks": how to recognise an incident type and what to do about it.
export const PLAYBOOKS = [
  {
    type: 'Credential attack / brute force',
    keywords: ['brute force', 'brute-force', 'failed login', 'login attempts', 'password spray', 'credential stuffing', 'account lockout', 'mfa fatigue'],
    baseScore: 3,
    ownerTeam: 'Identity & Access Management',
    searchTerms: ['brute force', 'login', 'credential'],
    actions: [
      'Block offending source IPs at the firewall / VPN gateway',
      'Force password reset and verify MFA for targeted accounts',
      'Review authentication logs for successful logins from the same IPs',
      'Enable or tighten account lockout and rate limiting',
    ],
  },
  {
    type: 'Phishing',
    keywords: ['phishing', 'suspicious email', 'spoofed', 'malicious link', 'credential harvesting', 'fake login page'],
    baseScore: 2,
    ownerTeam: 'Security Operations (SOC) - Email Security',
    searchTerms: ['phishing', 'email'],
    actions: [
      'Quarantine the reported email from all mailboxes',
      'Block the sender domain and malicious URLs',
      'Reset credentials for users who clicked the link',
      'Notify affected users and send an awareness reminder',
    ],
  },
  {
    type: 'Malware / ransomware',
    keywords: ['malware', 'ransomware', 'virus', 'trojan', 'encrypted files', 'ransom', 'edr alert', 'infected'],
    baseScore: 4,
    ownerTeam: 'Endpoint Security / SOC',
    searchTerms: ['malware', 'ransomware'],
    actions: [
      'Isolate affected endpoints from the network',
      'Collect EDR telemetry and a malware sample for analysis',
      'Check backups and integrity of affected systems',
      'Scan the environment for the same indicators of compromise',
    ],
  },
  {
    type: 'Data leak / exfiltration',
    keywords: ['data leak', 'exfiltration', 'data breach', 'exposed', 'public bucket', 'sensitive data', 'pii', 'leaked'],
    baseScore: 4,
    ownerTeam: 'Data Protection & Privacy + SOC',
    searchTerms: ['data leak', 'breach'],
    actions: [
      'Revoke public access / contain the exposed data source',
      'Identify what data and how many records were exposed',
      'Engage Legal / DPO to assess notification obligations',
      'Preserve logs for forensic investigation',
    ],
  },
  {
    type: 'Denial of service',
    keywords: ['ddos', 'denial of service', 'traffic spike', 'flood', 'service unavailable'],
    baseScore: 3,
    ownerTeam: 'Network Operations',
    searchTerms: ['ddos', 'denial of service'],
    actions: [
      'Enable DDoS protection / rate limiting at the edge',
      'Identify attacking sources and block them',
      'Scale out or fail over the affected services',
      'Coordinate with the ISP / CDN provider',
    ],
  },
  {
    type: 'Unauthorized access',
    keywords: ['unauthorized access', 'unauthorised access', 'privilege escalation', 'compromised account', 'suspicious admin', 'unknown user', 'impossible travel'],
    baseScore: 3,
    ownerTeam: 'Identity & Access Management + SOC',
    searchTerms: ['unauthorized access', 'compromised account'],
    actions: [
      'Disable or lock the compromised account',
      'Revoke active sessions and API tokens',
      'Review audit logs for actions taken by the account',
      'Reset credentials and re-enable with MFA',
    ],
  },
  {
    type: 'Vulnerability exploitation',
    keywords: ['vulnerability', 'cve', 'exploit', 'rce', 'sql injection', 'zero-day', 'unpatched'],
    baseScore: 3,
    ownerTeam: 'Application Security / Vulnerability Management',
    searchTerms: ['vulnerability', 'patch'],
    actions: [
      'Apply the patch or a temporary mitigation (e.g. WAF rule)',
      'Identify all affected assets and versions',
      'Check logs for signs of successful exploitation',
      'Schedule a verification scan after remediation',
    ],
  },
];

// Used when no playbook keyword matches.
export const GENERAL_PLAYBOOK = {
  type: 'General security incident',
  keywords: [],
  baseScore: 2,
  ownerTeam: 'Security Operations (SOC)',
  searchTerms: ['incident response'],
  actions: [
    'Confirm the scope and impact of the incident',
    'Contain the affected systems',
    'Collect and preserve evidence',
    'Communicate status to stakeholders',
  ],
};

// Known systems we try to spot in the incident text.
const SYSTEMS = [
  { name: 'VPN', patterns: ['vpn'] },
  { name: 'Active Directory', patterns: ['active directory', 'ldap', 'domain controller', 'entra', 'azure ad'] },
  { name: 'Email', patterns: ['email', 'e-mail', 'outlook', 'exchange', 'mailbox', 'gmail'] },
  { name: 'Database', patterns: ['database', 'sql server', 'postgres', 'mysql', 'oracle db'] },
  { name: 'Web application', patterns: ['website', 'web app', 'web server', 'web application', 'portal', 'api gateway'] },
  { name: 'Firewall', patterns: ['firewall'] },
  { name: 'Endpoints', patterns: ['laptop', 'workstation', 'endpoint', 'desktop'] },
  { name: 'Cloud infrastructure', patterns: ['aws', 'azure', 'gcp', 's3', 'cloud'] },
  { name: 'File storage', patterns: ['file server', 'sharepoint', 'shared drive', 'onedrive'] },
  { name: 'Payment systems', patterns: ['payment', 'card data', 'pci'] },
];

// Words that make an incident more serious.
const CRITICAL_SIGNALS = ['production', 'customer data', 'admin', 'domain controller', 'ransom', 'exfiltrat', 'all users', 'outage', 'pii', 'payment'];

export const ESCALATION = {
  SEV1: ['Page the on-call security lead immediately', 'Open a major incident bridge within 15 minutes', 'Notify the CISO and IT leadership', 'Send stakeholder updates every 30 minutes'],
  SEV2: ['Notify the security lead within 1 hour', 'Assign an incident commander', 'Send stakeholder updates every 2 hours'],
  SEV3: ['Handle in the owning team queue', 'Escalate to the security lead if the scope grows', 'Daily status update'],
  SEV4: ['Handle as normal priority work', 'Review in the weekly security meeting'],
};

const SEVERITY_LABELS = { SEV1: 'Critical', SEV2: 'High', SEV3: 'Medium', SEV4: 'Low' };

// Match a keyword only at the START of a word: "rce" will not match inside "force",
// but plurals still match ("laptop" matches "laptops").
const contains = (text, phrase) => {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}`, 'i').test(text);
};

/**
 * Analyse an incident (as returned by jira.getIncident).
 * Returns: { incidentType, confidence, matchedKeywords, severity, severityLabel, score,
 *            reasons[], affectedSystems[], ownerTeam, escalation[], recommendedActions[], searchTerms[] }
 */
export function analyzeIncident(incident) {
  const text = `${incident.summary || ''}\n${incident.description || ''}`.toLowerCase();
  const reasons = [];

  // 1. Incident type = playbook with the most keyword hits.
  let best = { playbook: GENERAL_PLAYBOOK, hits: [] };
  for (const playbook of PLAYBOOKS) {
    const hits = playbook.keywords.filter((kw) => contains(text, kw));
    if (hits.length > best.hits.length) best = { playbook, hits };
  }
  const { playbook } = best;
  const confidence = best.hits.length >= 2 ? 'High' : best.hits.length === 1 ? 'Medium' : 'Low';
  if (best.hits.length) {
    reasons.push(`Classified as "${playbook.type}" because the incident mentions: ${best.hits.join(', ')}`);
  } else {
    reasons.push('No specific incident pattern matched - treated as a general security incident');
  }

  // 2. Affected systems.
  const affectedSystems = SYSTEMS.filter((s) => s.patterns.some((p) => contains(text, p))).map((s) => s.name);

  // 3. Severity score.
  let score = playbook.baseScore;
  reasons.push(`Base score ${playbook.baseScore} for this incident type`);

  const priority = (incident.priority || '').toLowerCase();
  if (priority === 'highest' || priority === 'critical') { score += 2; reasons.push(`+2 Jira priority is ${incident.priority}`); }
  else if (priority === 'high') { score += 1; reasons.push('+1 Jira priority is High'); }
  else if (priority === 'low' || priority === 'lowest') { score -= 1; reasons.push(`-1 Jira priority is ${incident.priority}`); }

  const urgency = (incident.urgency || '').toLowerCase();
  if (urgency === 'critical') { score += 2; reasons.push('+2 Urgency is Critical'); }
  else if (urgency === 'high') { score += 1; reasons.push('+1 Urgency is High'); }

  const impact = (incident.impact || '').toLowerCase();
  if (['extensive', 'widespread'].some((w) => impact.includes(w))) { score += 2; reasons.push(`+2 Impact is ${incident.impact}`); }
  else if (['significant', 'large'].some((w) => impact.includes(w))) { score += 1; reasons.push(`+1 Impact is ${incident.impact}`); }

  const signals = CRITICAL_SIGNALS.filter((s) => text.includes(s));
  if (signals.length) {
    const bonus = Math.min(signals.length, 2);
    score += bonus;
    reasons.push(`+${bonus} critical signal(s) in text: ${signals.join(', ')}`);
  }

  if (affectedSystems.length >= 3) { score += 1; reasons.push(`+1 ${affectedSystems.length} systems affected`); }

  const severity = score >= 6 ? 'SEV1' : score === 5 ? 'SEV2' : score >= 3 ? 'SEV3' : 'SEV4';

  // Search terms for runbooks / similar incidents: playbook hits + systems + playbook defaults.
  const searchTerms = [...new Set([...best.hits, ...affectedSystems.map((s) => s.toLowerCase()), ...playbook.searchTerms])].slice(0, 6);

  return {
    incidentType: playbook.type,
    confidence,
    matchedKeywords: best.hits,
    severity,
    severityLabel: SEVERITY_LABELS[severity],
    score,
    reasons,
    affectedSystems,
    ownerTeam: playbook.ownerTeam,
    escalation: ESCALATION[severity],
    recommendedActions: playbook.actions,
    searchTerms,
  };
}
