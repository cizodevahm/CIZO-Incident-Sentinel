# Demo data for CIZO Incident Sentinel

Create this data once on the test site. It is also what judges follow in the setup instructions.

## A. Confluence runbook pages (create 2 pages, add the label `runbook` to each)

### Page 1 - title: `Runbook - VPN Brute Force and Credential Attacks`
Body (use a numbered list):
1. Confirm the attack in VPN and Active Directory authentication logs.
2. Block the attacking source IPs on the VPN gateway and firewall.
3. Check whether any login from those IPs succeeded.
4. Force a password reset and MFA re-registration for targeted accounts.
5. Enable account lockout / rate limiting if it is not active.
6. Notify the Identity & Access Management team lead.
7. Document indicators of compromise in the incident.

### Page 2 - title: `Runbook - Phishing Email Response`
1. Collect the original email with full headers.
2. Quarantine the email from all mailboxes.
3. Block the sender domain and the malicious URLs.
4. Identify users who clicked the link or entered credentials.
5. Reset credentials for affected users.
6. Send an awareness reminder to staff.

How to add a label: open the page → `•••` → **Labels** (or the label icon at the bottom of the page) → type `runbook` → Enter.

## B. Past incidents in the SEC project (create 3, then resolve them)

For each: Create → Work type **[System] Incident**.

| Summary | Description | Resolve with this comment |
|---|---|---|
| Brute force attack on VPN from foreign IPs | 2,000 failed login attempts on the VPN gateway in 1 hour. Affected system: VPN. | Blocked 14 source IPs on the firewall, enforced MFA for 3 targeted accounts. No successful login found. |
| Password spray against Active Directory accounts | Failed login attempts against many AD accounts, low and slow. Affected: Active Directory. | Enabled smart lockout, reset passwords of 5 accounts, added detection rule in SIEM. |
| Phishing email impersonating HR payroll | Staff received a suspicious email with a malicious link to a fake login page. | Email quarantined, domain blocked, 2 users reset credentials. |

After adding the comment, move each one to **Resolved / Done** (status button at the top right).

## C. The demo incident
`SEC-1 - Suspicious login attempts on VPN gateway` (already created) is the incident shown in the demo.
