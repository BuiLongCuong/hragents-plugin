---
description: Optional. Run the hragents bootstrap explicitly (creates docs/, templates, the approval log, .gitignore entries). Not required: /hragents:prompt and /hragents:chot do this automatically. Never edits CLAUDE.md.
argument-hint: "[--gate]"
disable-model-invocation: true
---

The user just typed `/hragents:init $ARGUMENTS`. Run exactly one command and copy its output to the user verbatim:

`node "${CLAUDE_PLUGIN_ROOT}/scripts/init.cjs" $ARGUMENTS`

(`--gate` also creates `.claude/gate.json` with the defaults.) The command is safe to re-run and never overwrites existing files. Do nothing else.
