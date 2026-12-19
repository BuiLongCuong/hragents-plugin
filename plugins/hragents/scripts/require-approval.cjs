#!/usr/bin/env node
// PreToolUse hook: blocks edits to CODE files until a task ID has been approved (APPROVED).
// Reads JSON from stdin. Exit 2 + stderr = block; exit 0 = allow.
//
// Works with zero config: it gates by FILE EXTENSION (ts, tsx, js, java, py, css...),
// skips generated/doc folders (node_modules, .next, target, docs...) and config files (*.config.*).
// So it fits React, Next.js, Node and Java without depending on folder names (src/, app/, modules/...).
// To change it: create .claude/gate.json in the project (see README).
const fs = require("fs");
const path = require("path");
const { parseCsv } = require("./csv.cjs");

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const deny = (msg) => { process.stderr.write(msg + "\n"); process.exit(2); };

let raw = "";
try { raw = fs.readFileSync(0, "utf8"); } catch { process.exit(0); }
let data;
try { data = JSON.parse(raw); } catch { process.exit(0); } // unreadable input: do not block by mistake

const ti = data.tool_input || {};
const target = ti.file_path || ti.notebook_path || "";
if (!target) process.exit(0);

const defaults = {
  // If "gated" is non-empty: only files under these folders are gated (folder mode).
  // If empty: gate by code file extension (default mode).
  gated: [],
  code_extensions: [
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".vue", ".svelte", ".astro",
    ".css", ".scss", ".sass", ".less", ".html",
    ".java", ".kt", ".kts", ".groovy", ".scala",
    ".py", ".go", ".rs", ".cs", ".php", ".rb", ".sql", ".graphql", ".prisma",
  ],
  extra_code_extensions: [],
  exempt_dirs: [
    "node_modules", ".next", ".nuxt", ".turbo", "dist", "build", "out", "coverage",
    "target", ".gradle", ".mvn", "bin", "obj", "__pycache__", ".venv", "venv",
    ".git", ".idea", ".vscode", ".claude", ".github", "docs", "public",
  ],
  exempt_files: ["*.config.*", "next-env.d.ts", "*.min.js", "*.min.css"],
  protected: ["docs/approval-log.csv", ".claude/state/", ".claude/gate.json"],
  allowed_statuses: ["APPROVED", "IN_PROGRESS"],
};
let user = {};
try { user = JSON.parse(fs.readFileSync(path.join(root, ".claude", "gate.json"), "utf8")); } catch {}
const cfg = { ...defaults, ...user };

const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
const abs = path.isAbsolute(target) ? target : path.join(data.cwd || root, target);
const rel = path.relative(real(root), path.resolve(abs)).split(path.sep).join("/");
if (rel.startsWith("..")) process.exit(0); // outside the project

for (const p of cfg.protected || []) {
  const q = p.replace(/\/$/, "");
  if (rel === q || rel.startsWith(q + "/")) {
    deny(`BLOCKED: ${rel} is the approval log / gate config and must not be edited by the AI. The approver uses /hragents:chot, or edits the file by hand in an editor.`);
  }
}

const logPath = path.join(root, "docs", "approval-log.csv");
const logRows = () => (fs.existsSync(logPath) ? parseCsv(fs.readFileSync(logPath, "utf8")) : []);

// An approved prompt is evidence of what the approver signed off: it is never edited in place.
const pm = rel.match(/^docs\/prompts\/([A-Z0-9]{2,6}-\d{3})_v(\d+)\.md$/);
if (pm && logRows().some((r) => r.id === pm[1] && r.version === "v" + pm[2])) {
  deny(`BLOCKED: ${rel} was already approved and must stay exactly as approved (its SHA-256 is in the approval log). ` +
    `Write the change into ${pm[1]}_v${Number(pm[2]) + 1}.md and have it approved again.`);
}

const globRe = (g) => new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*") + "$");
const segs = rel.split("/");
const base = segs[segs.length - 1];

let isGated;
if ((cfg.gated || []).length) {
  isGated = cfg.gated.some((g) => rel.startsWith(g));
} else {
  const ext = path.extname(base).toLowerCase();
  const exts = [...cfg.code_extensions, ...(cfg.extra_code_extensions || [])];
  isGated = exts.includes(ext)
    && !segs.slice(0, -1).some((s) => (cfg.exempt_dirs || []).includes(s))
    && !(cfg.exempt_files || []).some((g) => globRe(g).test(base));
}
if (!isGated) process.exit(0);

const statePath = path.join(root, ".claude", "state", "current-id");
const cur = fs.existsSync(statePath) ? fs.readFileSync(statePath, "utf8").trim() : "";
if (!cur) {
  deny(`BLOCKED: no approved ID, so ${rel} cannot be edited. ` +
    "Run /hragents:prompt <ID> to write the prompt, then the approver runs /hragents:chot <ID>. " +
    "Small fixes (typo, config) use an ID like HOTFIX-001 and still need approval.");
}

let status = null;
for (const row of logRows()) {
  if (row.id === cur) status = row.status; // the last row for an ID is its current status
}
if (!(cfg.allowed_statuses || []).includes(status)) {
  deny(`BLOCKED: ID ${cur} is in status ${status || "not found in the approval log"}. ` +
    "Code can be edited only while the ID is APPROVED or IN_PROGRESS. The approver uses /hragents:chot.");
}
process.exit(0);
