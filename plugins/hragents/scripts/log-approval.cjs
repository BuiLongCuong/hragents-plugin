#!/usr/bin/env node
// Approval log: writes a CSV in the repo (docs/approval-log.csv) and, if a webhook is set, a Google Sheet.
//
// Usage:
//   node log-approval.cjs approve <ID>                         the approver approves the latest prompt of an ID
//   node log-approval.cjs status <ID> <STATUS> [note]          IN_PROGRESS | TESTED | MERGED | CANCELLED
//   node log-approval.cjs show [<ID>]
//
// The approver is git config user.name / user.email of the machine running this; it never takes a name
// from arguments, so the AI cannot fill in someone else's name.
// Optional env vars: HRA_SHEET_WEBHOOK, HRA_SHEET_TOKEN -> also push the row to a Google Sheet.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { parseCsv, toCsvLine } = require("./csv.cjs");
const { bootstrap } = require("./bootstrap.cjs");

const ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const LOG = path.join(ROOT, "docs", "approval-log.csv");
const STATE = path.join(ROOT, ".claude", "state", "current-id");
const COLS = ["id", "version", "approved_at", "module", "title", "requirement_file",
  "prompt_file", "proposed_by", "approved_by", "status", "note"];
const STATUSES = ["APPROVED", "IN_PROGRESS", "TESTED", "MERGED", "CANCELLED"];
const ID_RE = /^[A-Z0-9]{2,6}-\d{3}$/;

const die = (msg) => { process.stderr.write("ERROR: " + msg + "\n"); process.exit(1); };
const git = (key) => {
  try { return execFileSync("git", ["config", key], { cwd: ROOT, encoding: "utf8" }).trim(); }
  catch { return ""; }
};
const readRows = () => (fs.existsSync(LOG) ? parseCsv(fs.readFileSync(LOG, "utf8")) : []);
const current = (id) => readRows().filter((r) => r.id === id).pop() || null;

function appendRow(row) {
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  const fresh = !fs.existsSync(LOG) || fs.statSync(LOG).size === 0;
  let out = fresh ? toCsvLine(COLS) : "";
  out += toCsvLine(COLS.map((c) => row[c] || ""));
  fs.appendFileSync(LOG, out, "utf8");
}

async function pushSheet(row) {
  const url = process.env.HRA_SHEET_WEBHOOK;
  if (!url) {
    console.log("(HRA_SHEET_WEBHOOK is not set: written to docs/approval-log.csv only, not to Google Sheet)");
    return;
  }
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: process.env.HRA_SHEET_TOKEN || "", row: COLS.map((c) => row[c] || "") }),
      redirect: "follow",
    });
    console.log("Google Sheet:", (await res.text()).slice(0, 200));
  } catch (e) {
    console.log(`WARNING: the CSV row was written but the Google Sheet push failed (${e.message}). Retry later or paste the row by hand.`);
  }
}

const now = () => {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  const off = -d.getTimezoneOffset(), sign = off >= 0 ? "+" : "-";
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}` +
    `${sign}${p(Math.floor(Math.abs(off) / 60))}:${p(Math.abs(off) % 60)}`;
};

function parseFront(file) {
  const m = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---/);
  const out = {};
  if (m) for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}

function latestPrompt(id) {
  const dir = path.join(ROOT, "docs", "prompts");
  if (!fs.existsSync(dir)) return null;
  const re = new RegExp("^" + id + "_v(\\d+)\\.md$");
  let best = null, bestV = 0;
  for (const f of fs.readdirSync(dir)) {
    const m = f.match(re);
    if (m && Number(m[1]) > bestV) { bestV = Number(m[1]); best = path.join(dir, f); }
  }
  return best ? { file: best, ver: String(bestV) } : null;
}

async function approve(id) {
  if (!ID_RE.test(id)) die("ID must look like ROOM-001, PAY-005, HOTFIX-001 (2-6 uppercase letters/digits, a dash, 3 digits).");
  const name = git("user.name"), email = git("user.email");
  if (!name || !email) die("git config user.name / user.email is not set, so the approver is unknown.");
  const p = latestPrompt(id);
  if (!p) die(`No docs/prompts/${id}_v<n>.md yet. Run /hragents:prompt first.`);
  const fm = parseFront(p.file);
  const missing = ["module", "title", "requirement", "proposed_by"].filter((k) => !fm[k]);
  if (missing.length) die("The prompt is missing front-matter fields: " + missing.join(", "));
  if (!fs.existsSync(path.join(ROOT, fm.requirement))) die(`Requirement file not found: ${fm.requirement}.`);
  const prev = current(id);
  if (prev && prev.version === "v" + p.ver && ["APPROVED", "IN_PROGRESS", "TESTED"].includes(prev.status)) {
    die(`${id} v${p.ver} is already approved (${prev.status}). To change the prompt, create v${Number(p.ver) + 1}.`);
  }
  const row = {
    id, version: "v" + p.ver, approved_at: now(), module: fm.module, title: fm.title,
    requirement_file: fm.requirement,
    prompt_file: path.relative(ROOT, p.file).split(path.sep).join("/"),
    proposed_by: fm.proposed_by, approved_by: `${name} <${email}>`, status: "APPROVED", note: "",
  };
  appendRow(row);
  fs.mkdirSync(path.dirname(STATE), { recursive: true });
  fs.writeFileSync(STATE, id, "utf8");
  console.log(`APPROVED ${id} v${p.ver} by ${row.approved_by} (proposed by: ${row.proposed_by}).`);
  console.log("The AI may now edit code for this ID.");
  await pushSheet(row);
}

async function setStatus(id, status, note) {
  status = (status || "").toUpperCase();
  if (!STATUSES.includes(status) || status === "APPROVED") {
    die("Valid statuses: IN_PROGRESS, TESTED, MERGED, CANCELLED (APPROVED only via the approve command).");
  }
  const prev = current(id);
  if (!prev) die(`${id} is not in the log yet. Approve it first.`);
  const row = { ...prev, approved_at: now(), status, note };
  appendRow(row);
  if (status === "MERGED" || status === "CANCELLED") {
    if (fs.existsSync(STATE) && fs.readFileSync(STATE, "utf8").trim() === id) fs.unlinkSync(STATE);
  } else {
    fs.mkdirSync(path.dirname(STATE), { recursive: true });
    fs.writeFileSync(STATE, id, "utf8");
  }
  console.log(`${id}: ${prev.status} -> ${status}`);
  await pushSheet(row);
}

function show(id) {
  const latest = {};
  for (const r of readRows()) latest[r.id] = r;
  const keys = Object.keys(latest).filter((k) => !id || k === id);
  if (!keys.length) return console.log("(log is empty)");
  for (const k of keys) {
    const r = latest[k];
    console.log(`${k} ${r.version} ${r.status.padEnd(11)} approver: ${r.approved_by}  | ${r.title}`);
  }
}

(async () => {
  const [cmd, a, b, ...rest] = process.argv.slice(2);
  const boot = () => { const r = bootstrap({ root: ROOT }); if (r.created.length) console.log("Bootstrapped the project: " + r.created.join(", ")); };
  if (cmd === "approve" && a) { boot(); await approve(a); }
  else if (cmd === "status" && a && b) { boot(); await setStatus(a, b, rest.join(" ")); }
  else if (cmd === "show") show(a);
  else { console.log("Usage:\n  approve <ID>\n  status <ID> <IN_PROGRESS|TESTED|MERGED|CANCELLED> [note]\n  show [<ID>]"); process.exit(1); }
})();
