/**
 * Receives approval-log rows from log-approval.cjs and appends them to this Google Sheet.
 * Append-only: this script only ever adds rows; it never updates or deletes one.
 * Setup: see tools/google-sheet/README.md
 */
const SHEET_NAME = 'Decision log';
const HEADERS = ['ID', 'Version', 'Timestamp', 'Module', 'Title',
  'Requirement', 'Prompt', 'Prompt SHA-256', 'Proposed by', 'Approved by',
  'Status', 'Note / PR / test result', 'Received at (server, UTC)'];
const ROW_LEN = HEADERS.length - 1; // the last column is filled in by this script

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  // The tab is not protected: editors of the file can change rows by hand, and
  // File -> Version history records who changed what. This script itself only appends.
  return sh;
}

function doPost(e) {
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'json' }); }
  if (!token || d.token !== token) return out({ ok: false, error: 'token' });
  if (!Array.isArray(d.row) || d.row.length !== ROW_LEN) return out({ ok: false, error: 'row' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    // A cell starting with = + - @ would be read as a formula: store every cell as plain text.
    const row = d.row.map(function (v) {
      v = String(v == null ? '' : v);
      return /^[=+\-@]/.test(v) ? "'" + v : v;
    });
    row.push(new Date().toISOString());
    setup().appendRow(row);
  } finally {
    lock.releaseLock();
  }
  return out({ ok: true });
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
