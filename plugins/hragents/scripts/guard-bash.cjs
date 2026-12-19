#!/usr/bin/env node
// PreToolUse hook for Bash / PowerShell: the shell must not be a way around the approval gate.
// Blocks (exit 2):
//   - running log-approval approve/status (only the user's own /hragents:chot may do that; it runs in a
//     UserPromptExpansion hook, not through the model);
//   - commands that write to the approval log, the gate state, gate.json, or an approved prompt.
// Reading them (cat, show, verify, git diff...) stays allowed.
// This is pattern matching, so it stops mistakes, not a determined attacker; the SHA-256 in the log,
// git history and the Google Sheet copy are what make tampering visible afterwards.
const fs = require("fs");
const path = require("path");
const { parseCsv } = require("./csv.cjs");

let data;
try { data = JSON.parse(fs.readFileSync(0, "utf8")); } catch { process.exit(0); }
const cmd = String((data.tool_input || {}).command || "");
if (!cmd) process.exit(0);
const deny = (msg) => { process.stderr.write(msg + "\n"); process.exit(2); };

if (/log-approval(\.cjs)?\b[\s\S]*\b(approve|status)\b/i.test(cmd)) {
  deny("BLOCKED: approving or changing a status is done only by the user typing /hragents:chot <ID> ... " +
    "The AI never runs log-approval approve/status. Ask the user to run /hragents:chot.");
}

// Write-like operations in sh and PowerShell.
const WRITES = /((^|[^0-9&>-])>|\btee\b|\bsed\s+-i|\bperl\s+-p?i|\bmv\b|\bcp\b|\brm\b|\bdd\b|\btruncate\b|\btouch\b|\bln\b|\bgit\s+(checkout|restore|reset|rm|mv|apply)\b|Set-Content|Add-Content|Out-File|Clear-Content|Remove-Item|Move-Item|Copy-Item|New-Item|Rename-Item|writeFile|appendFile|WriteAll|\.write\(|open\([^)]*['"][wa+])/i;

const root = process.env.CLAUDE_PROJECT_DIR || data.cwd || process.cwd();
const targets = [/approval-log\.csv/i, /\.claude[\\/]+state/i, /\.claude[\\/]+gate\.json/i];
try {
  const rows = parseCsv(fs.readFileSync(path.join(root, "docs", "approval-log.csv"), "utf8"));
  for (const r of rows) if (r.id && r.version) targets.push(new RegExp(`${r.id}_${r.version}\\.md`));
} catch {}

if (WRITES.test(cmd) && targets.some((t) => t.test(cmd))) {
  deny("BLOCKED: this command would change the approval log, the gate state/config or an approved prompt. " +
    "Those are evidence and are changed only by /hragents:chot (typed by the user). " +
    "To change an approved prompt, write a new version v(n+1).");
}
process.exit(0);
