#!/usr/bin/env node
// SessionStart hook: injects the workflow text as additionalContext (same output format as superpowers on Claude Code).
const fs = require("fs");
const path = require("path");

const plug = process.env.CLAUDE_PLUGIN_ROOT || path.join(__dirname, "..");
let text;
try { text = fs.readFileSync(path.join(plug, "templates", "claude-snippet.md"), "utf8").trim(); }
catch { text = "hragents: workflow text not found. Code edits are blocked until a task ID is approved (/hragents:prompt <ID>, then /hragents:chot <ID>)."; }

const out = {
  hookSpecificOutput: {
    hookEventName: "SessionStart",
    additionalContext: "<EXTREMELY_IMPORTANT>\nThe hragents plugin is active.\n\n" + text + "\n</EXTREMELY_IMPORTANT>",
  },
};
process.stdout.write(JSON.stringify(out, null, 2) + "\n");
process.exit(0);
