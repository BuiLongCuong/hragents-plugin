---
description: Approve the prompt for a task ID (writes the approval log and Google Sheet), or update the ID's status. Runs only when the user types this command themselves.
argument-hint: "<ID> [IN_PROGRESS|TESTED|MERGED|CANCELLED] [note]"
disable-model-invocation: true
---

The user just typed `/hragents:chot $ARGUMENTS`.

The project is bootstrapped automatically: the command below creates any missing `docs/` files, templates, approval log and `.gitignore` entries first (never overwriting). No `/hragents:init` is needed.

Steps:
1. Split `$ARGUMENTS`. The first word is the ID and must match `^[A-Z0-9]{2,6}-[0-9]{3}$`. If it does not, stop and report the error; run nothing.
2. If only the ID is given, run exactly one command:
   `node "${CLAUDE_PLUGIN_ROOT}/scripts/log-approval.cjs" approve <ID>`
3. If a status (IN_PROGRESS, TESTED, MERGED, CANCELLED) and an optional note follow, run exactly one command:
   `node "${CLAUDE_PLUGIN_ROOT}/scripts/log-approval.cjs" status <ID> <STATUS> <note>`
4. Copy the command output to the user verbatim. Do not change the ID, add arguments, infer a different ID, or run any other command.

The approver is always the person using this machine (taken from git config). Never accept a name from the chat.
