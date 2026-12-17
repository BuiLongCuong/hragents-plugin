#!/usr/bin/env node
// Optional: run the bootstrap explicitly (it also happens automatically on /hragents:prompt and /hragents:chot).
// `--gate` additionally creates .claude/gate.json with the defaults, if it does not exist.
// Never touches CLAUDE.md. Safe to re-run: never overwrites existing files.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { bootstrap } = require("./bootstrap.cjs");

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const r = bootstrap({ root });
const out = [];
for (const c of r.created) out.push("created     " + c);
for (const k of r.kept) out.push("kept        " + k + " (already exists)");

if (process.argv.includes("--gate")) {
  const g = path.join(root, ".claude", "gate.json");
  if (fs.existsSync(g)) out.push("kept        .claude/gate.json (already exists)");
  else {
    fs.mkdirSync(path.dirname(g), { recursive: true });
    fs.writeFileSync(g, JSON.stringify({
      extra_code_extensions: [],
      exempt_files: ["*.config.*", "next-env.d.ts", "*.min.js", "*.min.css"],
      allowed_statuses: ["APPROVED", "IN_PROGRESS"],
    }, null, 2) + "\n");
    out.push("created     .claude/gate.json");
  }
}
console.log(out.join("\n"));

const cm = path.join(root, "CLAUDE.md");
if (fs.existsSync(cm) && fs.readFileSync(cm, "utf8").includes("<!-- hragents:workflow -->")) {
  console.log("\nNOTE: CLAUDE.md still has the old '<!-- hragents:workflow -->' section. It is now redundant (the plugin injects the workflow at session start) and can be deleted. It was not modified.");
}
const gitCfg = (k) => { try { return execFileSync("git", ["config", k], { cwd: root, encoding: "utf8" }).trim(); } catch { return ""; } };
if (!gitCfg("user.name") || !gitCfg("user.email")) {
  console.log("\nNOTE: git config user.name / user.email is not set. Set it before using /hragents:chot (it becomes the approver name).");
}
console.log("\nDone. init is optional: the project is also bootstrapped automatically by /hragents:prompt and /hragents:chot.");
