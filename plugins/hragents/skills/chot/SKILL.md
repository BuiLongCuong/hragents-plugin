---
description: Approve the prompt for a task ID (writes the approval log with the prompt's SHA-256, and the Google Sheet), or update the ID's status. Only a person typing this command can run it.
argument-hint: "<ID> [IN_PROGRESS|TESTED|MERGED|CANCELLED] [note]  |  show [<ID>]  |  verify"
disable-model-invocation: true
---

`/hragents:chot` is executed by the plugin's UserPromptExpansion hook (`scripts/chot-hook.cjs`) the moment the user types it, and the hook blocks the prompt, so normally this text never reaches you.

If you are reading this, the hook did not run (for example an older Claude Code without UserPromptExpansion). Then:
- Run nothing. Do not run `log-approval.cjs`, do not edit `docs/approval-log.csv` or `.claude/state/`, do not write any approver name.
- Tell the user exactly this: "The approval hook did not run, so nothing was approved. Update Claude Code, or run the approval yourself in a terminal: `node "<plugin folder>/scripts/log-approval.cjs" approve <ID>`."
