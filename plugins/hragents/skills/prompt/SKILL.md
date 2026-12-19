---
description: Write the execution prompt for a task ID whose requirement is already approved, then stop and wait for the approver. Use after brainstorming (requirement + flow) and writing-plans are done, before any code is written. Does not approve anything or write the approval log.
argument-hint: "<ID>  e.g. ROOM-001"
---

# Write the prompt, then stop for approval

ID: $ARGUMENTS (format `ROOM-001`, `PAY-005`, `HOTFIX-001`: 2 to 6 uppercase letters or digits, a dash, 3 digits).

## Bootstrap (automatic)
The project is bootstrapped automatically: first run `node "${CLAUDE_PLUGIN_ROOT}/scripts/bootstrap.cjs"`. It creates any missing `docs/requirements/_TEMPLATE.md`, `docs/prompts/_TEMPLATE.md`, `docs/plans/.gitkeep`, `docs/approval-log.csv`, `.gitignore` entries and `.claude/state/`, and never overwrites existing files. No `/hragents:init` is needed.

## Preconditions
1. `docs/requirements/<ID>.md` exists (including a "Flow" section) and the user has agreed to its content. If not: stop and tell the user to write the requirement with brainstorming first.
2. A plan from writing-plans exists at `docs/plans/<ID>.md`. If not: run writing-plans first.

## Steps
1. Read the requirement, the plan, the root `CLAUDE.md` and the `CLAUDE.md` of the folders involved (rules, mandatory test cases).
2. Find the highest version in `docs/prompts/<ID>_v*.md`. None yet: create `v1`. One exists and was already approved: create `v(n+1)`; never edit an old version.
3. Create `docs/prompts/<ID>_v<n>.md` from `docs/prompts/_TEMPLATE.md`. Fill every front-matter field (`id`, `module`, `title`, `requirement`, `proposed_by`) and every section: Context, Scope, Files to change, Constraints, Test cases, Prohibitions.
   - `proposed_by`: the name and email of the person working now (from `git config user.name` and `user.email`). Never invent it.
   - "Files to change" lists concrete paths. "Test cases" come from the requirement's acceptance criteria and the mandatory cases in CLAUDE.md.
4. Self-check: every requirement code in the requirement appears in the prompt; no section is empty or "TBD".

## Stop here
End with exactly this message: "The prompt is ready at `docs/prompts/<ID>_v<n>.md`. An authorized person should read it and run `/hragents:chot <ID>` to approve."

Never:
- run `/hragents:chot`, run the `approve` or `status` command of log-approval, or edit `docs/approval-log.csv` or `.claude/state/`;
- edit a prompt version that is already in the approval log (create `v(n+1)` instead);
- fill in or guess the approver's name;
- start writing code before the ID is APPROVED (the hook will block it anyway).
