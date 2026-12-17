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

Columns (same order as `docs/approval-log.csv`): ID, Version, Timestamp, Module, Title, Requirement, Prompt, Proposed by, Approved by, Status, Note.
Statuses: APPROVED, IN_PROGRESS, TESTED, MERGED, CANCELLED. Every status change is a new row; old rows are never edited.

Security note: anyone who knows the web app URL can call it, so the token is the only protection. Keep it secret and never commit it.
