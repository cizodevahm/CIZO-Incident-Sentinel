# CIZO Incident Sentinel

**Explainable security incident triage for Jira Service Management, built on Atlassian Forge and Rovo.**

When a security incident is raised, responders lose valuable minutes working out how serious it is, which systems are involved, which runbook applies and whether the team has seen it before. CIZO Incident Sentinel does that groundwork inside the incident itself:

- It **classifies** the incident and assigns a **severity (SEV1–SEV4) with the reasons behind it**.
- It identifies **affected systems** and a **recommended owner team and escalation path**.
- It finds the matching **Confluence runbook** and shows its steps.
- It lists **similar past incidents** and how they were resolved.
- It recommends **response actions**. A responder **reviews and approves** them before anything is changed in Jira.

The same analysis is available in two places: a **Jira issue panel** on every incident, and a **Rovo agent** you can chat with ("Triage this incident").

> Built by CIZOTECH SOFTWARE PRIVATE LIMITED for Codegeist 2026.

---

## Contents

- [Screens](#screens)
- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Forge and Rovo modules used](#forge-and-rovo-modules-used)
- [Technology stack](#technology-stack)
- [Installation](#installation)
- [Setup and test data](#setup-and-test-data)
- [Testing instructions](#testing-instructions)
- [What is working](#what-is-working)
- [Technical challenges and how we solved them](#technical-challenges-and-how-we-solved-them)
- [Limitations and known issues](#limitations-and-known-issues)
- [Project structure](#project-structure)
- [Developing locally](#developing-locally)

---

## Screens

| Screen | What it shows |
|---|---|
| **Incident panel** (Jira Service Management work item) | Severity, incident type, confidence, "Why this severity", affected systems, owner and escalation, runbook with steps, similar incidents, recommended actions |
| **Review and apply** | The responder ticks which subtasks to create and whether to add an internal triage note, then confirms in an approval dialog |
| **Rovo agent** (Ask Rovo → CIZO Incident Sentinel) | A conversational triage report, runbook search, and subtask / note creation after the user approves |

<!-- Screenshots: add images to docs/screenshots and reference them here, e.g. ![Incident panel](docs/screenshots/panel.png) -->

---

## How it works

1. **Read the incident.** The app reads the work item's summary, description, priority and the JSM *Urgency* and *Impact* fields. All reads use `asUser()`, so Jira enforces the viewer's own permissions.
2. **Classify and score (rule-based, explainable).** Seven security playbooks (credential attack, phishing, malware/ransomware, data leak, denial of service, unauthorized access, vulnerability exploitation) are matched against the text. The severity score starts from the playbook's base score and is adjusted by priority, urgency, impact, critical signals (e.g. "production", "customer data") and the number of affected systems. **Every adjustment is recorded as a reason**, so a human can see exactly why a severity was suggested.
3. **Gather context in parallel.**
   - **Confluence:** a CQL search for pages labelled `runbook` (or with "runbook" in the title) that match the incident's terms. The top runbook's numbered steps are extracted.
   - **Jira:** a JQL search for earlier incidents in the same project with similar terms. Subtasks are excluded, resolved incidents are shown first, and the last comment is shown as "how it was resolved".
   - If one source fails (for example, the app is not installed on Confluence), the rest of the triage still loads and a warning explains what is missing.
4. **Human approval before any change.** Nothing is written to Jira until a responder approves:
   - In the panel, the responder chooses actions in **Review and apply** and confirms them in an **approval dialog**.
   - In Rovo, the agent lists exactly what it will create and asks for approval. Rovo also asks the user to confirm every CREATE / UPDATE action.
5. **Apply.** The approved actions become `[Sentinel] …` subtasks under the incident plus an **internal** (agent-only) triage note. The incident is also labelled `sentinel-triaged`.

---

## Architecture

```mermaid
flowchart LR
    subgraph User["Responder"]
        P["Jira Service Management<br/>incident (e.g. SEC-1)"]
        R["Ask Rovo"]
    end

    subgraph Forge["Atlassian Forge (hosted by Atlassian)"]
        UI["jira:issuePanel<br/>UI Kit frontend"]
        RES["resolver function<br/>getTriage / applyActions"]
        AG["rovo:agent<br/>CIZO Incident Sentinel"]
        ACT["Rovo actions<br/>analyze-incident, search-runbooks,<br/>create-response-subtasks, add-triage-note"]
        CORE["Shared triage core<br/>analysis.js (rules + reasons)<br/>triage.js (orchestration)"]
    end

    subgraph Atlassian["Atlassian product APIs (asUser)"]
        J["Jira REST API<br/>read incident, JQL search,<br/>create subtasks, internal note"]
        C["Confluence REST API<br/>CQL search, read page body"]
    end

    P --> UI --> RES --> CORE
    R --> AG --> ACT --> CORE
    CORE --> J
    CORE --> C
```

**Workflow:**

```mermaid
sequenceDiagram
    actor Responder
    participant Panel as Issue panel / Rovo agent
    participant Core as Triage core
    participant Jira
    participant Confluence

    Responder->>Panel: Open incident / "Triage this incident"
    Panel->>Core: buildTriage(issueKey)
    Core->>Jira: Read incident fields
    Core->>Core: Classify, score, collect reasons
    par In parallel
        Core->>Confluence: CQL search for runbooks + read steps
        Core->>Jira: JQL search for similar incidents
    end
    Core-->>Panel: Severity, reasons, systems, owner, runbook, similar incidents, actions
    Responder->>Panel: Review and approve selected actions
    Panel->>Jira: Create [Sentinel] subtasks + internal triage note
    Jira-->>Responder: Created keys shown in the panel / chat
```

The panel and the Rovo agent share **one triage core** (`src/lib`), so both always give the same answer for the same incident.

---

## Forge and Rovo modules used

| Module | Key | Purpose |
|---|---|---|
| `jira:issuePanel` (UI Kit, `render: native`) | `sentinel-incident-panel` | The "CIZO Incident Sentinel" panel on every work item |
| `rovo:agent` | `sentinel-agent` | Conversational triage agent with conversation starters |
| `action` | `analyze-incident` | Full triage of an incident (GET) |
| `action` | `search-runbooks` | Confluence runbook search by topic (GET) |
| `action` | `create-response-subtasks` | Creates approved response subtasks (CREATE) |
| `action` | `add-triage-note` | Adds an approved internal note (UPDATE) |
| `function` | `resolver`, `action-analyze`, `action-runbooks`, `action-subtasks`, `action-note` | Backend handlers for the panel and the four actions |

**Scopes:** least privilege, four scopes only.

| Scope | Why |
|---|---|
| `read:jira-work` | Read incidents and search for similar incidents |
| `write:jira-work` | Create subtasks, add internal notes and a label (only after approval) |
| `search:confluence` | CQL search for runbooks |
| `read:page:confluence` | Read a runbook page body to extract its steps |

No external egress: the app calls only Atlassian APIs, and no data leaves Atlassian. The app stores no data. See the [Privacy Policy](PRIVACY.md).

---

## Technology stack

- **Atlassian Forge** (Node.js 24 runtime, arm64, 256 MB)
- **Forge UI Kit** (`@forge/react`) for the issue panel, and `@forge/bridge` for frontend-to-backend calls
- **Forge Resolver** (`@forge/resolver`) for the panel backend
- **Forge API** (`@forge/api`) with `asUser()` calls to the **Jira REST API v3** and **Confluence REST API** (v1 search, v2 pages)
- **Rovo**: a Rovo agent plus four Forge actions
- **Jira Service Management** (incident work type, Urgency / Impact fields, internal comments)
- **Confluence** (runbooks found by label with CQL)
- **JavaScript (ES modules), React 18**, ESLint

---

## Installation

### For judges (installation link)

1. Open the installation link from the submission.
2. Install the app on your site for **Jira**. Jira Service Management is required, since the panel is designed for incidents.
3. Install it on the same site for **Confluence** as well. Without this, the runbook search cannot run, and the panel shows a warning while everything else still works.
4. Open any incident, find the **CIZO Incident Sentinel** panel, and if prompted click **Allow access** and accept.

### From source (Forge CLI)

Requirements: Node.js 22+ and the Forge CLI (`npm install -g @forge/cli`), logged in with `forge login`.

```bash
npm install
forge register          # only if you are deploying under your own developer account
forge deploy
forge install --product jira --site <your-site>.atlassian.net
forge install --product confluence --site <your-site>.atlassian.net
```

After a change to scopes, run `forge deploy` and then `forge install --upgrade` for each product.

---

## Setup and test data

The app needs some context to show its full value: runbooks in Confluence and a few resolved incidents. Create the following once (details in [`docs/demo-data.md`](docs/demo-data.md)):

1. **A Jira Service Management project** (we used *Security Incidents*, key `SEC`) with the **[System] Incident** work type and subtasks enabled.
2. **Two Confluence pages with the label `runbook`**, each with a numbered list of steps:
   - `Runbook - VPN Brute Force and Credential Attacks`
   - `Runbook - Phishing Email Response`

   To add the label, scroll to the bottom of the page, click **Add labels**, type `runbook` and press **Enter**.
3. **Three past incidents**, each with a comment describing how it was resolved, then moved to **Resolved / Done**:
   - *Brute force attack on VPN from foreign IPs*
   - *Password spray against Active Directory accounts*
   - *Phishing email impersonating HR payroll*
4. **The demo incident** (left open):
   - Summary: `Suspicious login attempts on VPN gateway`
   - Description: `Multiple failed login attempts from unknown IPs on the corporate VPN gateway. Possible brute-force attack. Affected system: VPN, Active Directory.`
   - Urgency: **High**

---

## Testing instructions

**Issue panel**

1. Open the demo incident and reload the page.
2. In the **CIZO Incident Sentinel** panel, expect:
   - **SEV3 – Medium**, *Credential attack / brute force*, confidence **High**
   - Why: keywords matched, base score 3, **+1 Urgency is High**
   - Affected systems: **VPN, Active Directory**
   - Owner: **Identity & Access Management**, with SEV3 escalation steps
   - Runbook: **Runbook - VPN Brute Force and Credential Attacks** (link plus its 7 steps)
   - Similar incidents: the VPN brute-force and AD password-spray incidents, each with its resolution comment
3. Click **Review and apply**, keep the actions ticked, click **Approve**, then confirm. The panel lists the created subtask keys. Reload to see the `[Sentinel] …` subtasks and the internal triage note in Activity.

**Rovo agent**

1. On the incident, open **Ask Rovo**, select the agent **CIZO Incident Sentinel**, and type `Triage this incident`.
2. Expect the same severity, systems, owner, runbook (with a working link) and similar incidents.
3. Ask it to create the subtasks. It lists them and asks for approval, then Rovo asks you to confirm the action. The reply contains the created keys.
4. Also try: `Which runbook should we follow for a phishing email?` This uses the search-runbooks action.

**Try other incident types:** create an incident mentioning e.g. *ransomware on production file server* and check that the type, severity (with critical-signal reasons) and owner change accordingly.

---

## What is working

All of the following has been deployed and tested end to end on a live Jira Service Management + Confluence site:

- ✅ Issue panel on JSM incidents with severity, type, confidence and **explained reasons**
- ✅ Affected-system detection (10 system families) and owner team + escalation by severity
- ✅ Confluence runbook search by label/title with CQL, and extraction of the runbook's steps
- ✅ Similar past incidents with JQL: resolved first, with resolution notes, and the app's own subtasks excluded
- ✅ Human-in-the-loop **Review and apply** with an approval dialog, creating `[Sentinel]` subtasks, an internal (agent-only) triage note and the `sentinel-triaged` label
- ✅ Rovo agent with 4 actions: analyze, runbook search, create subtasks, add note. The runbook link is the real Confluence URL.
- ✅ Graceful degradation: if Confluence or the similar-incident search fails, the panel still shows the rest and a clear warning
- ✅ All product calls run as the current user (`asUser()`), so users can only see and change what Jira already allows them to

---

## Technical challenges and how we solved them

| Challenge | Solution |
|---|---|
| **The Rovo agent invented a runbook link.** The analyze action returned only the runbook title, and the LLM made up a Confluence URL that did not exist. | The Confluence search now builds the real page URL from the API's `_links.base` plus the result path and returns it to the agent. The agent prompt says to use only URLs that an action returned and never to build one. |
| **The app's own subtasks appeared as "similar incidents"**, because `[Sentinel]` subtasks contain the same keywords. | The JQL now excludes subtasks with `issuetype not in subTaskIssueTypes()`. |
| **Adding Confluence scopes triggered a major version upgrade.** The deploy was blocked and the Jira site kept running the old version. | Deployed with `--approve MAJOR_VERSION_RULE`, then `forge install --upgrade` so the site admin approves the new scopes. This is documented in the install steps. |
| **Runbook search needs Confluence access** but the app started as a Jira app. | Installed the same app on the Confluence product of the site. Runbooks and similar incidents are fetched with `Promise.allSettled`, so a missing Confluence install shows a warning instead of breaking the panel. |
| **Keyword false positives.** For example "rce" matched inside "fo**rce**" (brute force), which misclassified incidents. | Keywords now match only at the start of a word, which still allows plurals ("laptops"). |
| **JSM workflows differ between sites.** "Resolved" can be a status category or a resolution field, and the resolve screen may require a resolution. | An incident counts as resolved if its status category is *Done* **or** it has a resolution, so it works with either workflow. |
| **Notes must not reach the customer.** A plain Jira comment on a JSM request is public. | Triage notes are posted with the `sd.public.comment` property set to `internal: true`, so they are visible to agents only. |
| **Trust in AI output.** Security teams need to know why a severity was suggested. | Classification and scoring are deterministic rules that output a reason for every point. Rovo is used for the conversation, but its answers are based only on what the actions return. |

---

## Limitations and known issues

- **Rule-based classification.** It covers 7 security playbooks with English keywords. Incidents that match none are treated as *General security incident* with low confidence. The playbooks are in `src/lib/analysis.js` and are easy to extend.
- **Similar incidents** come from the **same project** only, use text matching (JQL `text ~`), and are limited to the top 5.
- **Runbooks** must have the label `runbook` or "runbook" in the title. Steps are taken from the first list on the page (at most 8), or else from the first paragraphs.
- **The app must be installed on both Jira and Confluence** for runbook search. Without Confluence, the panel shows a warning.
- **The owner team** is a recommendation (a team name). The app does not auto-assign the incident.
- **No duplicate check.** Approving the same actions twice creates the subtasks twice.
- **The `sentinel-triaged` label** is optional. If the Labels field is not on the work type's edit screen, the note and subtasks are still created and the panel shows a non-blocking message.
- **The project needs a subtask work type**, otherwise subtask creation shows an error.
- **The Rovo agent** requires Rovo to be enabled on the site. As with any LLM, the wording of its answers can vary, but the facts come from the actions.

---

## Project structure

```
manifest.yml               Forge modules, Rovo agent prompt, actions, scopes
src/
  index.js                 Exports the panel resolver and Rovo action handlers
  frontend/index.jsx       Issue panel UI (Forge UI Kit)
  resolvers/index.js       Panel backend: getTriage, applyActions
  actions/index.js         Rovo action handlers
  lib/
    analysis.js            Rule-based classification, severity scoring and reasons
    triage.js              Combines analysis + runbooks + similar incidents; applies approved actions
    jira.js                Jira REST calls (asUser): incident, JQL search, subtasks, internal note
    confluence.js          Confluence REST calls (asUser): CQL runbook search, page steps
docs/
  demo-data.md             Test data to create on a site
```

---

## Developing locally

```bash
npm install
forge lint          # validate manifest and code
forge deploy        # deploy to the development environment
forge tunnel        # optional: hot-reload backend changes while testing
forge logs          # view backend logs
```

See the [Forge documentation](https://developer.atlassian.com/platform/forge/) for more.
