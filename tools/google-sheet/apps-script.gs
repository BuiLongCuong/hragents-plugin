/**
 * Receives approval-log rows from log-approval.cjs and appends them to this Google Sheet.
 * Setup: see tools/google-sheet/README.md
 */
const SHEET_NAME = 'Decision log';
const HEADERS = ['ID', 'Version', 'Timestamp', 'Module', 'Title',
  'Requirement', 'Prompt', 'Proposed by', 'Approved by',
  'Status', 'Note / PR / test result'];

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
}

function doPost(e) {
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'json' }); }
  if (!token || d.token !== token) return out({ ok: false, error: 'token' });
  if (!Array.isArray(d.row) || d.row.length !== HEADERS.length) return out({ ok: false, error: 'row' });
  setup();
  SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME).appendRow(d.row);
  return out({ ok: true });
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
