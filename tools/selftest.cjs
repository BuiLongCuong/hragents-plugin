// Self-test for the hook + init + log-approval, no Claude Code needed. Run: node tools/selftest.cjs
const fs = require("fs"), os = require("os"), path = require("path");
const { spawnSync, execFileSync } = require("child_process");
const plug = path.join(__dirname, "..", "plugins", "hragents");
const S = (n) => path.join(plug, "scripts", n);
const proj = fs.mkdtempSync(path.join(os.tmpdir(), "hra-"));
const env = { ...process.env, CLAUDE_PROJECT_DIR: proj, CLAUDE_PLUGIN_ROOT: plug };
delete env.HRA_SHEET_WEBHOOK;
const run = (script, args = [], input) => spawnSync("node", [S(script), ...args], { env, cwd: proj, input, encoding: "utf8" });
const git = (...a) => execFileSync("git", a, { cwd: proj });
git("init", "-q"); git("config", "user.name", "Alex Nguyen"); git("config", "user.email", "a@example.com");
let pass = 0, fail = 0;
const check = (name, got, want) => { if (got === want) { console.log("OK   " + name); pass++; } else { console.log(`FAIL ${name} (expected ${want}, got ${got})`); fail++; } };
const hook = (file) => run("require-approval.cjs", [], JSON.stringify({ tool_name: "Write", tool_input: { file_path: path.join(proj, file) }, cwd: proj })).status;
const log = (...a) => run("log-approval.cjs", a).status;

const read = (f) => fs.readFileSync(path.join(proj, f), "utf8");
const ex = (f) => fs.existsSync(path.join(proj, f));

console.log("--- fresh project: no docs/, no init");
check("(a) fresh project: code edit blocked", hook("src/App.tsx"), 2);
const blocked = run("require-approval.cjs", [], JSON.stringify({ tool_name: "Write", tool_input: { file_path: path.join(proj, "src/App.tsx") }, cwd: proj }));
check("(a) block message names /hragents:prompt and /hragents:chot", blocked.stderr.includes("/hragents:prompt") && blocked.stderr.includes("/hragents:chot"), true);
check("(a) fresh project has no docs/ yet", ex("docs"), false);

console.log("--- session-start");
const ss = run("session-start.cjs");
check("(c) session-start exits 0", ss.status, 0);
let ssj = null; try { ssj = JSON.parse(ss.stdout); } catch {}
check("(c) session-start prints valid JSON", ssj !== null, true);
check("(c) hookEventName is SessionStart", ssj && ssj.hookSpecificOutput.hookEventName, "SessionStart");
check("(c) additionalContext has the workflow", !!ssj && ssj.hookSpecificOutput.additionalContext.includes("Mandatory workflow"), true);
const hj = JSON.parse(fs.readFileSync(path.join(plug, "hooks/hooks.json"), "utf8"));
check("(c) SessionStart registered with startup|resume|clear|compact", hj.hooks.SessionStart[0].matcher, "startup|resume|clear|compact");
check("UserPromptExpansion runs chot-hook", JSON.stringify(hj.hooks.UserPromptExpansion).includes("chot-hook.cjs"), true);
check("PreToolUse guards Bash|PowerShell", hj.hooks.PreToolUse.some((h) => h.matcher === "Bash|PowerShell"), true);

console.log("--- bootstrap");
const b1 = run("bootstrap.cjs"); check("(d) bootstrap runs", b1.status, 0);
for (const f of ["docs/requirements/_TEMPLATE.md", "docs/prompts/_TEMPLATE.md", "docs/plans/.gitkeep", "docs/approval-log.csv", ".claude/state"]) check("(d) bootstrap creates " + f, ex(f), true);
check("(d) .gitignore has current-id", read(".gitignore").includes(".claude/state/current-id"), true);
fs.writeFileSync(path.join(proj, "docs/requirements/_TEMPLATE.md"), "CUSTOM");
fs.appendFileSync(path.join(proj, "docs/approval-log.csv"), "");
const logBefore = read("docs/approval-log.csv"), giBefore = read(".gitignore");
const b2 = run("bootstrap.cjs");
check("(d) second run creates nothing", /already set up/.test(b2.stdout), true);
check("(d) second run keeps customised template", read("docs/requirements/_TEMPLATE.md"), "CUSTOM");
check("(d) second run keeps log", read("docs/approval-log.csv"), logBefore);
check("(d) second run does not duplicate .gitignore", read(".gitignore"), giBefore);
fs.rmSync(path.join(proj, "docs"), { recursive: true, force: true });
fs.rmSync(path.join(proj, ".claude"), { recursive: true, force: true });
fs.rmSync(path.join(proj, ".gitignore"));

console.log("--- init (optional, never touches CLAUDE.md)");
const i1 = run("init.cjs"); check("init runs", i1.status, 0);
check("init creates the log", ex("docs/approval-log.csv"), true);
check("(e) init does not create CLAUDE.md", ex("CLAUDE.md"), false);
const OLD = "# Old project\nOld content\n";
fs.writeFileSync(path.join(proj, "CLAUDE.md"), OLD);
run("init.cjs");
check("(e) init leaves existing CLAUDE.md untouched", read("CLAUDE.md"), OLD);
const WITH = "# P\n<!-- hragents:workflow -->\nold\n<!-- /hragents:workflow -->\n";
fs.writeFileSync(path.join(proj, "CLAUDE.md"), WITH);
const i3 = run("init.cjs");
check("(e) init notes the old section is redundant", /redundant/.test(i3.stdout), true);
check("(e) init leaves old-section CLAUDE.md untouched", read("CLAUDE.md"), WITH);
const i4 = run("init.cjs", ["--gate"]);
check("init --gate creates gate.json", ex(".claude/gate.json"), true);
fs.rmSync(path.join(proj, ".claude/gate.json"));
fs.rmSync(path.join(proj, "CLAUDE.md"));

console.log("--- not approved: code files are blocked (any project layout)");
for (const f of ["src/App.tsx", "app/[locale]/contracts/page.tsx", "modules/acceptance/api/index.ts",
  "components/ui/Button.jsx", "hooks/useX.ts", "lib/a.js", "backend/src/main/java/com/x/UserService.java",
  "server/routes/user.js", "styles/global.css"]) check("blocks " + f, hook(f), 2);

console.log("--- non-code / exempt files");
for (const f of ["docs/requirements/ROOM-001.md", "README.md", "package.json", "tailwind.config.js", "vite.config.ts",
  "next-env.d.ts", "node_modules/x/index.js", ".next/server/a.js", "backend/target/classes/A.java", "pom.xml",
  "public/logo.svg", "backend/src/main/resources/application.yml"]) check("allows " + f, hook(f), 0);
check("AI editing the log is blocked", hook("docs/approval-log.csv"), 2);
check("AI editing gate.json is blocked", hook(".claude/gate.json"), 2);

console.log("--- approval flow (first prompt + chot on a bare project bootstraps it)");
fs.rmSync(path.join(proj, "docs"), { recursive: true, force: true });
fs.rmSync(path.join(proj, ".claude"), { recursive: true, force: true });
fs.rmSync(path.join(proj, ".gitignore"), { force: true });
check("(b) bare: edit blocked", hook("src/App.tsx"), 2);
check("approving without a prompt is rejected", log("approve", "ROOM-001"), 1);
check("(b) bootstrap (prompt skill step) before writing the prompt", run("bootstrap.cjs").status, 0);
fs.writeFileSync(path.join(proj, "docs/requirements/ROOM-001.md"), "x");
const fm = (v, t) => `---\nid: ROOM-001\nmodule: Phong\ntitle: ${t}\nrequirement: docs/requirements/ROOM-001.md\nproposed_by: B <b@example.com>\n---\n`;
fs.writeFileSync(path.join(proj, "docs/prompts/ROOM-001_v1.md"), fm(1, "Add button, with comma"));
check("(b) approve ROOM-001 v1", log("approve", "ROOM-001"), 0);
check("(b) chot left the files in place", ex("docs/prompts/_TEMPLATE.md") && ex(".claude/state/current-id"), true);
check("approved: code edit allowed", hook("src/App.tsx"), 0);
check("approved: Java edit allowed", hook("backend/src/main/java/A.java"), 0);
check("approver recorded correctly", fs.readFileSync(path.join(proj, "docs/approval-log.csv"), "utf8").includes("Alex Nguyen <a@example.com>"), true);
check("re-approving the same version is rejected", log("approve", "ROOM-001"), 1);
check("IN_PROGRESS", log("status", "ROOM-001", "IN_PROGRESS", "bat", "dau"), 0);
check("TESTED", log("status", "ROOM-001", "TESTED", "ok"), 0);
check("TESTED: code blocked again", hook("src/App.tsx"), 2);
fs.writeFileSync(path.join(proj, "docs/prompts/ROOM-001_v2.md"), fm(2, "v2"));
check("approve v2", log("approve", "ROOM-001"), 0);
check("MERGED", log("status", "ROOM-001", "MERGED", "pr1"), 0);
check("MERGED: code blocked", hook("src/App.tsx"), 2);
check("malformed ID is rejected", log("approve", "room-1"), 1);

fs.mkdirSync(path.join(proj, ".claude"), { recursive: true });
fs.writeFileSync(path.join(proj, ".claude/gate.json"), JSON.stringify({ gated: ["backend/"] }));
check("folder mode: backend/ blocked", hook("backend/x.txt"), 2);
check("folder mode: outside backend/ allowed", hook("src/App.tsx"), 0);
fs.writeFileSync(path.join(proj, ".claude/gate.json"), JSON.stringify({ extra_code_extensions: [".yml"] }));
check("extra .yml extension is gated", hook("backend/src/main/resources/application.yml"), 2);

console.log("--- SHA-256 of the approved prompt");
const crypto = require("crypto");
const rowsNow = () => require(path.join(plug, "scripts", "csv.cjs")).parseCsv(read("docs/approval-log.csv"));
const v1row = rowsNow().find((r) => r.id === "ROOM-001" && r.version === "v1");
check("log has a prompt_sha256 column", read("docs/approval-log.csv").split("\n")[0].includes("prompt_sha256"), true);
check("hash = SHA-256 of the prompt", v1row && v1row.prompt_sha256,
  crypto.createHash("sha256").update(read("docs/prompts/ROOM-001_v1.md")).digest("hex"));
fs.writeFileSync(path.join(proj, "docs/prompts/ROOM-001_v1.md"), read("docs/prompts/ROOM-001_v1.md").replace(/\n/g, "\r\n"));
check("CRLF checkout gives the same hash (verify OK)", log("verify"), 0);
check("hook blocks editing an approved prompt (v1)", hook("docs/prompts/ROOM-001_v1.md"), 2);
check("hook blocks editing an approved prompt (v2)", hook("docs/prompts/ROOM-001_v2.md"), 2);
check("hook allows a new draft v3", hook("docs/prompts/ROOM-001_v3.md"), 0);
check("hook allows requirement edits", hook("docs/requirements/ROOM-001.md"), 0);

fs.writeFileSync(path.join(proj, "docs/requirements/PAY-001.md"), "x");
const fmP = `---\nid: PAY-001\nmodule: Payroll\ntitle: Tax\nrequirement: docs/requirements/PAY-001.md\nproposed_by: B <b@example.com>\n---\nround to 1 dong\n`;
fs.writeFileSync(path.join(proj, "docs/prompts/PAY-001_v1.md"), fmP);
check("approve PAY-001", log("approve", "PAY-001"), 0);
fs.writeFileSync(path.join(proj, "docs/prompts/PAY-001_v1.md"), fmP.replace("1 dong", "1000 dong"));
check("verify detects a changed approved prompt", log("verify"), 1);
check("status refused while the approved prompt is changed", log("status", "PAY-001", "IN_PROGRESS"), 1);
fs.writeFileSync(path.join(proj, "docs/prompts/PAY-001_v1.md"), fmP);
check("status works again once restored", log("status", "PAY-001", "IN_PROGRESS"), 0);
check("verify OK after restore", log("verify"), 0);

console.log("--- /hragents:chot runs in the UserPromptExpansion hook");
const chot = (name, args) => run("chot-hook.cjs", [], JSON.stringify({ hook_event_name: "UserPromptExpansion", command_name: name, command_args: args, cwd: proj }));
const other = chot("superpowers:brainstorming", "x");
check("other commands pass through", other.status === 0 && other.stdout === "", true);
fs.writeFileSync(path.join(proj, "docs/requirements/REC-001.md"), "x");
fs.writeFileSync(path.join(proj, "docs/prompts/REC-001_v1.md"), fmP.replace(/PAY-001/g, "REC-001"));
const c1 = chot("hragents:chot", "REC-001");
let c1j = null; try { c1j = JSON.parse(c1.stdout); } catch {}
check("chot hook blocks the prompt (model never sees it)", c1j && c1j.decision, "block");
check("chot hook approves", !!c1j && /APPROVED REC-001 v1/.test(c1j.reason), true);
check("chot hook wrote the row", rowsNow().some((r) => r.id === "REC-001" && r.status === "APPROVED" && r.prompt_sha256.length === 64), true);
const c2 = JSON.parse(chot("chot", "REC-001 IN_PROGRESS start").stdout);
check("chot hook sets a status", /APPROVED -> IN_PROGRESS/.test(c2.reason), true);
const c3 = JSON.parse(chot("hragents:chot", "bad id").stdout);
check("chot hook rejects a bad ID without writing", c3.decision === "block" && /usage/.test(c3.reason), true);

console.log("--- the shell is not a way around the gate");
const sh = (command, tool = "Bash") => run("guard-bash.cjs", [], JSON.stringify({ tool_name: tool, tool_input: { command }, cwd: proj })).status;
check("blocks log-approval approve", sh(`node "${S("log-approval.cjs")}" approve ROOM-009`), 2);
check("blocks log-approval status", sh("node log-approval.cjs status ROOM-001 IN_PROGRESS"), 2);
check("allows log-approval verify", sh("node log-approval.cjs verify"), 0);
check("allows log-approval show", sh("node log-approval.cjs show PAY-001"), 0);
check("blocks appending to the log", sh("echo x >> docs/approval-log.csv"), 2);
check("blocks writing current-id", sh("Set-Content .claude/state/current-id ROOM-009", "PowerShell"), 2);
check("blocks sed -i on an approved prompt", sh("sed -i s/1/2/ docs/prompts/PAY-001_v1.md"), 2);
check("allows reading the log", sh("cat docs/approval-log.csv 2>/dev/null"), 0);
check("allows git add of the log", sh("git add docs/approval-log.csv"), 0);
check("allows writing a draft prompt", sh("echo x > docs/prompts/PAY-001_v2.md"), 0);
check("allows ordinary commands", sh("./mvnw -q test > target/out.txt"), 0);

console.log(run("log-approval.cjs", ["show"]).stdout.trim());
console.log(`Result: ${pass} passed, ${fail} failed`);
fs.rmSync(proj, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
