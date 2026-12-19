## Mandatory workflow (hragents plugin + superpowers)
No setup is needed: the first `/hragents:prompt` or `/hragents:chot` creates `docs/`, the templates and the approval log automatically.

1. Requirement and flow: `brainstorming` skill. Save to `docs/requirements/<ID>.md` using `docs/requirements/_TEMPLATE.md`; always include the "Flow" section. Do not save to any other default location.
2. Task breakdown: `writing-plans` skill. Save to `docs/plans/<ID>.md`.
3. Prompt: `/hragents:prompt <ID>` creates `docs/prompts/<ID>_v<n>.md`, then STOP.
4. Approval: the user types `/hragents:chot <ID>`. A hook runs it before the prompt reaches you and records the approver (git config) and the SHA-256 of the approved prompt.
5. Code: `executing-plans`, only after the ID is APPROVED. Put the ID in commit messages, e.g. `ROOM-001: ...`. When work starts, the approver runs `/hragents:chot <ID> IN_PROGRESS`.
6. Test: `test-driven-development` and `verification-before-completion`. When done run `/hragents:chot <ID> TESTED <note>`; after merge run `/hragents:chot <ID> MERGED <PR>`.

## Hard rules
- Do not edit code files until the ID is APPROVED (a hook blocks by file extension; see the plugin README to tune it).
- The AI never approves, never writes the approver's name, never edits `docs/approval-log.csv`, `.claude/state/` or `.claude/gate.json`, never runs `log-approval.cjs approve|status` (hooks block it, also through Bash/PowerShell), and never runs `/hragents:chot` on the user's behalf.
- An approved prompt file is never edited (a hook blocks it): write the change into `v(n+1)` and have it approved again. `log-approval.cjs verify` (read-only, allowed) checks every approved prompt against its SHA-256.
- Small fixes (typo, config) use the ID `HOTFIX-001` and still require approval.
