const HEADER = ["Date", "Problem Name"];

// ── Paste your Google Sheet ID here as a hardcoded fallback ──
// Find it in your sheet URL:
// https://docs.google.com/spreadsheets/d/ >SHEET_ID_HERE< /edit
// This ensures the script always finds the sheet even if the
// extension sends an empty sheetId/sheetUrl.
const FALLBACK_SHEET_ID = "";  // e.g. "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms"

function doGet() {
  return jsonResponse({ ok: true, message: "LeetTracker web app is running" });
}

function doPost(e) {
  try {
    const payload = JSON.parse(e?.postData?.contents || "{}");

    if (payload.action !== "appendAccepted") {
      return jsonResponse({ success: false, error: "Unsupported action" });
    }

    const problemName = String(payload.problemName || "").trim();
    if (!problemName) {
      return jsonResponse({ success: false, error: "Missing problemName" });
    }

    const sheet = getTargetSheet(payload);
    assertValidSheet(sheet, "doPost");
    ensureHeader(sheet);

    if (isDuplicate(sheet, problemName)) {
      return jsonResponse({ success: true, duplicate: true });
    }

    const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd MMM yyyy");

    sheet.appendRow([today, problemName]);

    return jsonResponse({ success: true, row: sheet.getLastRow() });
  } catch (error) {
    return jsonResponse({ success: false, error: error.message || String(error) });
  }
}

function ensureHeader(sheet) {
  assertValidSheet(sheet, "ensureHeader");
  const firstRow = sheet.getLastRow() >= 1 ? sheet.getRange(1, 1, 1, HEADER.length).getValues()[0] : [];
  const headerMatches = HEADER.every((value, index) => String(firstRow[index] || "") === value);

  if (!headerMatches) {
    sheet.getRange(1, 1, 1, HEADER.length).setValues([HEADER]);
    sheet.setFrozenRows(1);
  }
}

function isDuplicate(sheet, problemName) {
  assertValidSheet(sheet, "isDuplicate");
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;

  const existingValues = sheet.getRange(2, 2, lastRow - 1, 1).getValues().flat();
  return existingValues.some((value) => String(value).trim().toLowerCase() === problemName.toLowerCase());
}

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}

function assertValidSheet(sheet, caller) {
  if (!sheet || typeof sheet.getLastRow !== "function") {
    throw new Error(`${caller}: target sheet is not available. Provide SHEET_ID or include sheetId/sheetUrl in the request payload.`);
  }
}

function extractSheetIdFromSheetUrl(value) {
  const text = String(value || "");
  const match = text.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}

function getTargetSheet(payload) {
  // Priority 1: payload.sheetId sent directly from extension
  const payloadSheetId = String(payload && payload.sheetId || "").trim();

  // Priority 2: extract ID from full sheetUrl sent by extension
  const payloadSheetUrlId = extractSheetIdFromSheetUrl(payload && payload.sheetUrl) || "";

  // Priority 3: script property SHEET_ID (set once in Project Settings)
  const props = PropertiesService.getScriptProperties();
  const propSheetId = String(props.getProperty("SHEET_ID") || "").trim();

  // Priority 4: script property SHEET_URL
  const propSheetUrlId = extractSheetIdFromSheetUrl(props.getProperty("SHEET_URL")) || "";

  // Priority 5: hardcoded constant at top of this file
  const resolvedId = payloadSheetId || payloadSheetUrlId || propSheetId || propSheetUrlId || FALLBACK_SHEET_ID;

  if (resolvedId) {
    const ss = SpreadsheetApp.openById(resolvedId);
    const sheets = ss.getSheets();
    return (sheets && sheets.length) ? sheets[0] : ss.insertSheet("Sheet1");
  }

  // Priority 6: container-bound fallback (only works when script lives inside the Sheet)
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) {
      const sheets = active.getSheets();
      return (sheets && sheets.length) ? sheets[0] : active.insertSheet("Sheet1");
    }
  } catch (_) {}

  throw new Error(
    "No sheet found. Either: (1) paste your Sheet URL in the extension popup and save, " +
    "or (2) open Code.gs and set FALLBACK_SHEET_ID at the top, " +
    "or (3) add SHEET_ID in Apps Script Project Settings > Script Properties."
  );
}