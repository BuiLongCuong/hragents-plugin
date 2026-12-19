# Connect the approval log to Google Sheets (one-time setup, about 5 minutes)

Optional. Without the environment variables the log is written only to `docs/approval-log.csv` in each project.

1. Create a new Google Sheet, e.g. "HR Agents - Decision log".
2. Extensions -> Apps Script. Delete the sample code and paste all of `apps-script.gs`.
3. In Apps Script: Project Settings -> Script Properties -> add `TOKEN` = a secret string you choose.
4. Select the `setup` function and click Run (grant permissions). The sheet gets a "Decision log" tab with the right columns.
5. Deploy -> New deployment -> type Web app -> Execute as: Me -> Who has access: Anyone -> Deploy. Copy the URL.
6. On the approver's machine set environment variables (add them to your shell profile, or to the Windows user environment variables):
   ```
   HRA_SHEET_WEBHOOK=<the URL you copied>
   HRA_SHEET_TOKEN=<the TOKEN from step 3>
   ```
7. Restart the terminal / Claude Code, run `/hragents:chot <ID>`; a new row appears in the sheet.

8. Share the file: Viewer for people who only read it (e.g. a manager), Editor for people who may correct rows by hand.

Columns (same order as `docs/approval-log.csv`, plus one): ID, Version, Timestamp, Module, Title, Requirement, Prompt, Prompt SHA-256, Proposed by, Approved by, Status, Note, Received at (server, UTC).
Statuses: APPROVED, IN_PROGRESS, TESTED, MERGED, CANCELLED. Every status change is a new row; the script only appends and never edits a row. "Received at" is set by Google, not by the sending machine. The tab is not protected, so editors can change rows by hand; File -> Version history shows every manual change, and the CSV in git plus the SHA-256 remain the reference.

Upgrading from 0.3.x: paste the new `apps-script.gs`, then Deploy -> Manage deployments -> edit -> Version: New version (the URL stays the same). Old 11-column rows stay as they are; add the "Prompt SHA-256" column header by hand if the tab already exists.

Security note: anyone who knows the web app URL can call it, so the token is the only protection. Keep it secret and never commit it.
