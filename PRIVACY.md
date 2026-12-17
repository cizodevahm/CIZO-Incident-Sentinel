# Privacy Policy: CIZO Incident Sentinel

**Effective date:** 17 December 2026
**Provider:** CIZOTECH SOFTWARE PRIVATE LIMITED ("we", "us")

This policy explains what data the **CIZO Incident Sentinel** app ("the app") accesses, how it uses that data and what it does **not** do. The app is a Forge app for Jira Service Management, Jira, Confluence and Rovo.

## Summary

- The app runs entirely on **Atlassian Forge**, Atlassian's hosting platform. We operate **no servers of our own**.
- The app **does not store** any data, personal or otherwise. It uses no Forge storage, no database and no files.
- The app **does not send any data outside Atlassian**. It has no external network access (no egress), no analytics and no tracking.
- The app reads and writes data **only as the signed-in user**, so it can access only what that user is already allowed to see and change.
- The app **changes Jira only after a user approves** the change.

## What data the app accesses

When a user opens the app's panel on a Jira work item or uses the CIZO Incident Sentinel Rovo agent, the app reads the following through Atlassian's APIs:

| Source | Data read | Why |
|---|---|---|
| Jira / Jira Service Management | The incident's key, summary, description, status, priority, work type, labels, assignee display name, and the Urgency and Impact fields | To classify the incident and calculate its severity |
| Jira | Earlier work items in the same project that match the incident's keywords: their key, summary, status, resolution, resolution date, assignee display name and comments | To show similar past incidents and how they were resolved |
| Confluence | Titles, excerpts, links and body content of pages labelled `runbook` (or with "runbook" in the title) | To show the matching runbook and its steps |

This data may include personal data that already exists in your Jira or Confluence site, such as people's display names or anything users wrote in incidents and comments. The app does not ask for or collect any additional personal data.

## How the data is used

The data is processed **only while the request runs**, to produce the triage result shown to the user: severity and reasons, incident type, affected systems, recommended owner team, runbook and similar incidents. When the request is finished, the app keeps nothing.

When the CIZO Incident Sentinel **Rovo agent** is used, the app's results are passed to **Atlassian Rovo** so it can write its answer. That processing is done by Atlassian under Atlassian's own terms and policies (see [Atlassian Trust Center](https://www.atlassian.com/trust) and the [Atlassian Intelligence and Rovo](https://www.atlassian.com/trust/atlassian-intelligence) information).

## What the app writes, and only after approval

Only after a user reviews and approves the actions, in the panel's **Review and apply** dialog or when the Rovo agent asks for approval, the app may:

- create **subtasks** under the incident (titled `[Sentinel] …`),
- add an **internal comment** (visible to agents only, not to customers) with the triage summary,
- add the label `sentinel-triaged` to the incident.

All of this is written into your own Jira site, as the approving user. You can edit or delete it like any other Jira content.

## Permissions (scopes)

The app requests only these Atlassian permissions:

- `read:jira-work`: read incidents and search for similar incidents
- `write:jira-work`: create the approved subtasks, internal comment and label
- `search:confluence`: search for runbook pages
- `read:page:confluence`: read the content of a runbook page

## Data storage, retention and location

The app stores no data, so there is nothing to retain, export or delete on our side. Your data stays in your Atlassian site, where Atlassian's data residency, retention and security controls apply. Like all Forge apps, the Forge platform may keep technical logs of app invocations under [Atlassian's policies](https://www.atlassian.com/legal/privacy-policy).

## Sharing and selling

We do not receive, sell, rent or share your data with anyone. The app has no access to send data to us or to any third party.

## Removing the app

A site administrator can uninstall the app at any time from **Settings → Apps → Manage apps**. After uninstalling, the app can no longer access any data. Subtasks and comments it created stay in Jira until you delete them.

## Children

The app is a business tool for Atlassian site users and is not directed at children.

## Changes to this policy

If the app's data handling changes, we will update this page and its effective date.

## Contact

For questions about this policy or the app, contact CIZOTECH SOFTWARE PRIVATE LIMITED at: *hello@cizotech.com*
