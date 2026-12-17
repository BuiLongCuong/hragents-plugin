---
description: Set up the hragents workflow in the current project (creates docs/, templates, the approval log, and appends the workflow section to CLAUDE.md). Run once per project.
disable-model-invocation: true
---

The user just typed `/hragents:init`. Run exactly one command and copy its output to the user verbatim:

`node "${CLAUDE_PLUGIN_ROOT}/scripts/init.cjs"`

The command is safe to re-run and never overwrites existing files. Do nothing else.
