#!/usr/bin/env node
// UserPromptExpansion hook: runs /hragents:chot itself, the moment the user types it.
// Claude Code fires this event only for a command a person typed, before the prompt reaches the model,
// so approval never goes through the model and the model cannot trigger it. The prompt is then blocked,
// and the result is shown to the user as the block reason: the model never sees the command.
//   /hragents:chot <ID>                                approve the latest prompt of <ID>
//   /hragents:chot <ID> <STATUS> [note]                IN_PROGRESS | TESTED | MERGED | CANCELLED
//   /hragents:chot show [<ID>]   /hragents:chot verify
const path = require("path");
const { spawnSync } = require("child_process");

let data;
try { data = JSON.parse(require("fs").readFileSync(0, "utf8")); } catch { process.exit(0); }
const name = String(data.command_name || "").replace(/^\//, "");
if (!/^(hragents:)?chot$/.test(name)) process.exit(0); // not our command: let it through

const block = (text) => {
  process.stdout.write(JSON.stringify({
    decision: "block",
    reason: text.trim(),
    hookSpecificOutput: { hookEventName: "UserPromptExpansion", suppressOriginalPrompt: true },
  }) + "\n");
  process.exit(0);
};

const args = String(data.command_args || "").trim().split(/\s+/).filter(Boolean);
const [first, second, ...rest] = args;
let cli;
if (first === "show") cli = ["show", ...(second ? [second] : [])];
else if (first === "verify") cli = ["verify"];
else if (!first || !/^[A-Z0-9]{2,6}-\d{3}$/.test(first)) {
  block("hragents: usage /hragents:chot <ID> [IN_PROGRESS|TESTED|MERGED|CANCELLED] [note]  " +
    "(ID like PAY-005: 2-6 uppercase letters/digits, a dash, 3 digits). Nothing was written.");
} else if (!second) cli = ["approve", first];
else cli = ["status", first, second, ...rest];

const root = process.env.CLAUDE_PROJECT_DIR || data.cwd || process.cwd();
const r = spawnSync(process.execPath, [path.join(__dirname, "log-approval.cjs"), ...cli], {
  cwd: root, env: { ...process.env, CLAUDE_PROJECT_DIR: root }, encoding: "utf8", timeout: 60000,
});
const out = [r.stdout, r.stderr].filter(Boolean).join("\n").trim() || (r.error ? String(r.error) : "(no output)");
block(`hragents /chot ${args.join(" ")}\n${out}` + (r.status && cli[0] !== "verify" ? "\n(failed: nothing was written)" : ""));
