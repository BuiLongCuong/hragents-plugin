#!/usr/bin/env node
// Set up the workflow in the current project: docs/, templates, approval log, workflow section in CLAUDE.md.
// Safe to re-run: never overwrites existing files.
const fs = require("fs");
const path = require("path");

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const plug = process.env.CLAUDE_PLUGIN_ROOT || path.join(__dirname, "..");
const out = [];
const rel = (p) => path.relative(root, p).split(path.sep).join("/");

function copyIfMissing(src, dst) {
  if (fs.existsSync(dst)) { out.push(`kept        ${rel(dst)} (already exists)`); return; }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  out.push(`created     ${rel(dst)}`);
}

copyIfMissing(path.join(plug, "templates/requirements/_TEMPLATE.md"), path.join(root, "docs/requirements/_TEMPLATE.md"));
copyIfMissing(path.join(plug, "templates/prompts/_TEMPLATE.md"), path.join(root, "docs/prompts/_TEMPLATE.md"));
fs.mkdirSync(path.join(root, "docs/plans"), { recursive: true });
const keep = path.join(root, "docs/plans/.gitkeep");
if (!fs.existsSync(keep)) fs.writeFileSync(keep, "");

const logFile = path.join(root, "docs/approval-log.csv");
if (!fs.existsSync(logFile)) {
  fs.writeFileSync(logFile, "id,version,approved_at,module,title,requirement_file,prompt_file,proposed_by,approved_by,status,note\n");
  out.push("created     docs/approval-log.csv");
} else out.push("kept        docs/approval-log.csv (already exists)");

// CLAUDE.md: append the workflow section if it is not there yet
const snippet = fs.readFileSync(path.join(plug, "templates/claude-snippet.md"), "utf8");
const cm = path.join(root, "CLAUDE.md");
const cur = fs.existsSync(cm) ? fs.readFileSync(cm, "utf8") : "";
if (cur.includes("<!-- hragents:workflow -->")) out.push("kept        CLAUDE.md (workflow section already present)");
else {
  fs.writeFileSync(cm, (cur ? cur.replace(/\s*$/, "\n\n") : "") + snippet);
  out.push(cur ? "appended    the workflow section to the end of CLAUDE.md (existing content untouched)" : "created     CLAUDE.md");
}

// .gitignore
const gi = path.join(root, ".gitignore");
const want = [".claude/state/current-id", ".claude/settings.local.json"];
const have = fs.existsSync(gi) ? fs.readFileSync(gi, "utf8") : "";
const add = want.filter((l) => !have.split(/\r?\n/).includes(l));
if (add.length) {
  fs.appendFileSync(gi, (have && !have.endsWith("\n") ? "\n" : "") + add.join("\n") + "\n");
  out.push("added to .gitignore: " + add.join(", "));
}

fs.mkdirSync(path.join(root, ".claude/state"), { recursive: true });
console.log(out.join("\n"));
const hasGit = () => { try { return require("child_process").execFileSync("git", ["config", "user.name"], { cwd: root, encoding: "utf8" }).trim() && require("child_process").execFileSync("git", ["config", "user.email"], { cwd: root, encoding: "utf8" }).trim(); } catch { return ""; } };
if (!hasGit()) console.log("\nNOTE: git config user.name / user.email is not set. Set it before using /hragents:chot (it becomes the approver name).");
console.log("\nDone. By default the hook gates code files by extension (ts, tsx, js, java, py, css...). To tune it, create .claude/gate.json (see the plugin README).");
