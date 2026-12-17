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

console.log("--- init");
const i1 = run("init.cjs"); check("init runs", i1.status, 0);
check("init creates the log", fs.existsSync(path.join(proj, "docs/approval-log.csv")), true);
check("init creates CLAUDE.md with the workflow section", fs.readFileSync(path.join(proj, "CLAUDE.md"), "utf8").includes("hragents:workflow"), true);
fs.writeFileSync(path.join(proj, "CLAUDE.md"), "# Old project\nOld content\n");
run("init.cjs");
const cm = fs.readFileSync(path.join(proj, "CLAUDE.md"), "utf8");
check("init keeps existing CLAUDE.md content", cm.startsWith("# Old project\nOld content"), true);
run("init.cjs");
check("init re-run does not append twice", (fs.readFileSync(path.join(proj, "CLAUDE.md"), "utf8").match(/hragents:workflow -->/g) || []).length, 2);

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

console.log("--- approval flow");
check("approving without a prompt is rejected", log("approve", "ROOM-001"), 1);
fs.mkdirSync(path.join(proj, "docs/requirements"), { recursive: true });
fs.mkdirSync(path.join(proj, "docs/prompts"), { recursive: true });
fs.writeFileSync(path.join(proj, "docs/requirements/ROOM-001.md"), "x");
const fm = (v, t) => `---\nid: ROOM-001\nmodule: Phong\ntitle: ${t}\nrequirement: docs/requirements/ROOM-001.md\nproposed_by: B <b@example.com>\n---\n`;
fs.writeFileSync(path.join(proj, "docs/prompts/ROOM-001_v1.md"), fm(1, "Add button, with comma"));
check("approve ROOM-001 v1", log("approve", "ROOM-001"), 0);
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

console.log("--- custom gate.json");
fs.mkdirSync(path.join(proj, ".claude"), { recursive: true });
fs.writeFileSync(path.join(proj, ".claude/gate.json"), JSON.stringify({ gated: ["backend/"] }));
check("folder mode: backend/ blocked", hook("backend/x.txt"), 2);
check("folder mode: outside backend/ allowed", hook("src/App.tsx"), 0);
fs.writeFileSync(path.join(proj, ".claude/gate.json"), JSON.stringify({ extra_code_extensions: [".yml"] }));
check("extra .yml extension is gated", hook("backend/src/main/resources/application.yml"), 2);

console.log(run("log-approval.cjs", ["show"]).stdout.trim());
console.log(`Result: ${pass} passed, ${fail} failed`);
fs.rmSync(proj, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
