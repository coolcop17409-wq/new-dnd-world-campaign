# Unattended campaign CI through a GitHub App

The four PR-producing workflows use `actions/create-github-app-token`, pinned to
commit `f418cff399f7aef4c2f0ad47e25ca7a6abbdd6fc` (v3). Each job requests a
short-lived token for this repository only. The action revokes it at job
completion. The scheduler, accepted-play submitter and recovery bridge request
Contents write and Pull requests write. The repair collector additionally
requests Actions read to inspect failure diagnostics. Built-in workflow tokens
have Contents read; checkout does not persist credentials in writer jobs.

GitHub requires approval for PR workflow runs created using its built-in
`GITHUB_TOKEN`. An installed App token allows normal `pull_request` checks to
start automatically. This changes authentication, not validation or merge rules.
There is deliberately no built-in or legacy-token fallback: a missing or invalid
App configuration must be visible instead of silently restoring manual approvals.

## One-time account setup, before merging

1. Register an owner-controlled GitHub App (suggested name: Solo DnD World
   Automation, with a unique suffix if needed). Use the repository URL as its
   homepage. Disable webhooks; no callback, OAuth authorization or event
   subscription is needed for this Actions token generator. Limit installation
   to the owning account.
2. Grant repository Contents **Read and write**, Pull requests **Read and write**,
   and Actions **Read-only**. Metadata read is implicit. No organization,
   administration, workflows-write or approval-bypass permissions are needed.
3. Install the App on **only** `coolcop17409-wq/new-dnd-world-campaign`.
4. Create repository Actions variable `CAMPAIGN_APP_CLIENT_ID` with the App's
   Client ID. Generate an App private key and store its complete PEM as repository
   Actions secret `CAMPAIGN_APP_PRIVATE_KEY`. Never commit or paste the private
   key into chat, logs, PRs or documents. The account owner controls key setup.
5. Merge the authentication change only after those settings exist. Legacy
   `CAMPAIGN_SYNC_TOKEN` / `CAMPAIGN_REPAIR_TOKEN` secrets are no longer used by
   these four workflows; do not remove them without checking other consumers.

## Verification and existing pending runs

After rollout, verify the next genuine scheduled request (or the existing
explicit smoke route) creates a draft PR as the App bot, that its exact-head
`pull_request` checks start without `action_required`, and that the existing Work
executor records independent delivery. Inspect actual test results; automatic
start does not imply a test pass. Never manufacture a gameplay event to test CI.

Previously blocked workflow runs, including the run originally associated with
PR #94, are not retroactively approved by installing the App or merging this
change. Approve those existing runs once, or record them as historical if newer
verified evidence supersedes them. Do not recreate old requests or replay work.
Transport PRs remain draft and unmerged; this configuration PR is separate.

No existing workflow is converted to `pull_request_target`. No blanket automatic
approval workflow, merge automation, new recurring task, or repository-wide
security-setting relaxation is introduced. Existing source checks, deduplication,
claims and failure-collector event filters remain in force. App-authenticated
pushes can trigger the existing path-filtered push workflows; assess their real
results during rollout without dispatching duplicate campaign work.

Rollback: revert the authentication commit to restore the previous token
selection, which may restore manual approval requirements. Only after verifying
rollback should the owner revoke this App installation/key if desired.

References:
- https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow
- https://github.com/actions/create-github-app-token/tree/f418cff399f7aef4c2f0ad47e25ca7a6abbdd6fc
