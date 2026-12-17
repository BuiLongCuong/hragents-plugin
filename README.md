# hragents: AI workflow plugin with a human approval gate

Designed to run alongside the superpowers plugin. Works right after install, with no per-project setup (React, Next.js, Node, Java...).

## What it does
| Component | Purpose |
| --- | --- |
| SessionStart hook (automatic) | Injects the workflow text into every session (like superpowers), so nothing is appended to `CLAUDE.md` |
| `/hragents:prompt <ID>` | Writes the execution prompt for an ID, then stops and waits for the approver |
| `/hragents:chot <ID>` | The approver signs off (writes the CSV, and a Google Sheet if connected). `/hragents:chot <ID> TESTED <note>` changes the status |
| Hook (automatic) | Blocks edits to code files until the ID is APPROVED |
| `/hragents:init` | Optional. Runs the bootstrap explicitly (`/hragents:init --gate` also creates `.claude/gate.json`). Never edits `CLAUDE.md` |

("chot" is Vietnamese for "finalize / sign off". Rename the skill folder `skills/chot` if you prefer, and update the references in the README and snippet.)

The project is bootstrapped automatically: `/hragents:prompt` and `/hragents:chot` create any missing `docs/requirements/_TEMPLATE.md`, `docs/prompts/_TEMPLATE.md`, `docs/plans/.gitkeep`, `docs/approval-log.csv`, `.gitignore` entries and `.claude/state/`, and never overwrite existing files. If the project has the old `<!-- hragents:workflow -->` section in `CLAUDE.md` (from 0.2.x), it is redundant and can be deleted.

If the plugin is enabled, the gate is on: without `docs/approval-log.csv` or `.claude/state/current-id` code edits are simply blocked with a message to run `/hragents:prompt` then `/hragents:chot`.

## Install
1. Create a GitHub repository and push this folder (e.g. `<account>/hragents-plugin`).
2. In Claude Code, add the marketplace and install with **project scope**:
   ```
   /plugin marketplace add <account>/hragents-plugin
   /plugin install hragents@hragents-marketplace --scope project
   ```
   (or pick the scope in the `/plugin` UI). Commit the resulting `.claude/settings.json`: teammates are then prompted to install the plugin when they open the project.
   To try it before pushing: `claude plugin marketplace add ./hragents-plugin` (a local path), then `claude plugin install hragents@hragents-marketplace --scope project`.
3. Restart the Claude Code session (or run `/reload-plugins`).
4. Set `git config user.name` and `user.email` (this becomes the approver name). No init is needed.

### Scope decides where the gate applies
The plugin never decides per project whether it is enabled; Claude Code's install scope does.
- **project** (recommended): the gate applies only to that repository, for everyone who installs it.
- **local**: only for you, only in that repository.
- **user**: the gate is on in **every** project you open, including ones that have nothing to do with this workflow.

To update: edit the repo, bump `version` in `plugins/hragents/.claude-plugin/plugin.json`, push; machines update through `/plugin`.

## How the hook decides (independent of folder names)
By default it gates by **code file extension**: ts, tsx, js, jsx, mjs, cjs, vue, svelte, astro, css, scss, sass, less, html, java, kt, kts, groovy, scala, py, go, rs, cs, php, rb, sql, graphql, prisma.
Skipped: folders `node_modules, .next, .nuxt, dist, build, out, target, .gradle, .mvn, bin, obj, venv, .git, .claude, .github, docs, public, coverage`; files `*.config.*`, `next-env.d.ts`, `*.min.js`; and every non-code file (md, json, yml, xml, svg...).

Examples: `app/[locale]/x/page.tsx`, `modules/acceptance/api/index.ts`, `components/Button.jsx`, `backend/src/main/java/.../UserService.java` and `server/routes/user.js` are blocked until approval; `package.json`, `pom.xml`, `application.yml`, `README.md` and `docs/...` are not.

### Per-project tuning: create `.claude/gate.json`
```json
{
  "extra_code_extensions": [".yml"],
  "exempt_dirs": ["node_modules", ".next", "docs", "scripts"],
  "exempt_files": ["*.config.*"],
  "allowed_statuses": ["APPROVED", "IN_PROGRESS"]
}
```
- To gate only specific folders: `{ "gated": ["src/", "backend/"] }` (when `gated` is set, folder mode replaces extension mode).
- To turn gating off for a project: install at project/local scope only where you want it, disable the plugin there (`/plugin`), or use `{ "gated": ["no-such-folder/"] }`.
- A key you set replaces the default for that key entirely (no merging). If you set `exempt_dirs`, list every folder you want exempt.
- The AI cannot edit `gate.json` (the hook protects it); edit it by hand.

## Google Sheet (optional)
See `tools/google-sheet/README.md`. Without it, the log is only `docs/approval-log.csv` in each project.

## Self-test
`node tools/selftest.cjs` (Node 18+ and git). Expected: all cases pass, 0 failed.

## Known limits
- The hook only blocks the file-editing tools (Edit, Write...). The AI can still write files through shell commands; a CI check that every PR references an approved ID is the natural second layer.
- The approver comes from the git config of the machine running the command; fine for a small trusted team.
- The folder `docs` is skipped, so code placed in a folder named `docs` (e.g. `app/docs/page.tsx`) is not blocked; fix with `exempt_dirs` in `gate.json`.
- Plugin structure was checked with `claude plugin validate` and a local install; the blocking behaviour inside a live Claude Code session (especially on Windows) should be confirmed once on your machine.
