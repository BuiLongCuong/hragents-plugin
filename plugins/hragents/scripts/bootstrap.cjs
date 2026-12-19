#!/usr/bin/env node
// Shared bootstrap: creates the files the workflow needs in the current project.
// Never overwrites an existing file. Used by init.cjs, log-approval.cjs and the prompt skill.
// Usage as a module: require("./bootstrap.cjs").bootstrap({ root, plug }) -> { created: [], kept: [] }
// Usage as a script: node bootstrap.cjs
const fs = require("fs");
const path = require("path");

const LOG_HEADER = "id,version,approved_at,module,title,requirement_file,prompt_file,prompt_sha256,proposed_by,approved_by,status,note\n";
const IGNORE_LINES = [".claude/state/current-id", ".claude/settings.local.json"];

function bootstrap(opts = {}) {
  const root = opts.root || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const plug = opts.plug || process.env.CLAUDE_PLUGIN_ROOT || path.join(__dirname, "..");
  const created = [], kept = [];
  const rel = (p) => path.relative(root, p).split(path.sep).join("/");

  const make = (dst, writer) => {
    if (fs.existsSync(dst)) { kept.push(rel(dst)); return; }
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    writer(dst);
    created.push(rel(dst));
  };
  const copy = (srcRel, dstRel) =>
    make(path.join(root, dstRel), (d) => fs.copyFileSync(path.join(plug, srcRel), d));

  copy("templates/requirements/_TEMPLATE.md", "docs/requirements/_TEMPLATE.md");
  copy("templates/prompts/_TEMPLATE.md", "docs/prompts/_TEMPLATE.md");
  make(path.join(root, "docs/plans/.gitkeep"), (d) => fs.writeFileSync(d, ""));
  make(path.join(root, "docs/approval-log.csv"), (d) => fs.writeFileSync(d, LOG_HEADER));

  const gi = path.join(root, ".gitignore");
  const have = fs.existsSync(gi) ? fs.readFileSync(gi, "utf8") : "";
  const add = IGNORE_LINES.filter((l) => !have.split(/\r?\n/).includes(l));
  if (add.length) {
    fs.appendFileSync(gi, (have && !have.endsWith("\n") ? "\n" : "") + add.join("\n") + "\n");
    created.push(".gitignore entries: " + add.join(", "));
  }

  const state = path.join(root, ".claude", "state");
  if (!fs.existsSync(state)) { fs.mkdirSync(state, { recursive: true }); created.push(".claude/state/"); }
  return { created, kept };
}

module.exports = { bootstrap };

if (require.main === module) {
  const r = bootstrap();
  console.log(r.created.length
    ? "Bootstrapped:\n" + r.created.map((c) => "  created  " + c).join("\n")
    : "Project already set up (nothing to create).");
}
