// ============================================================
//  LeetCode Tracker — Background Service Worker
//  Handles: submission routing and free Apps Script writes
// ============================================================

const APPS_SCRIPT_URL_KEY = "webAppUrl";

function extractSheetIdFromUrl(sheetUrl) {
  if (!sheetUrl || typeof sheetUrl !== "string") return null;
  const match = sheetUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}

async function postAcceptedSubmission(webAppUrl, submission) {
  const response = await fetch(webAppUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      action: "appendAccepted",
      problemName: submission.problemName,
      difficulty: submission.difficulty || "—",
      status: submission.status || "Accepted",
      problemUrl: submission.problemUrl || "",
      submissionId: submission.submissionId || "",
      timestamp: submission.timestamp || Date.now(),
      sheetId: submission.sheetId || "",
      sheetUrl: submission.sheetUrl || "",
    }),
  });

  const rawText = await response.text();
  let data = {};

  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch (_) {
    data = { raw: rawText };
  }

  if (!response.ok || data.success === false) {
    const message = data.error || `Apps Script returned HTTP ${response.status}`;
    throw new Error(message);
  }

  return data;
}

// ── Main: log an accepted submission ────────────────────────
async function logAcceptedSubmission(submission) {
  const { webAppUrl, sheetUrl } = await chrome.storage.sync.get([APPS_SCRIPT_URL_KEY, "sheetUrl"]);
  const resolvedSheetId = extractSheetIdFromUrl(sheetUrl);
  if (!webAppUrl) {
    if (sheetUrl) {
      showNotification("⚠️ Web App Missing", "You saved a Google Sheet link. Deploy the Apps Script web app from that sheet, then paste the /exec URL.");
    } else {
      showNotification("⚠️ Web App Missing", "Open the extension popup and paste your Apps Script web app URL.");
    }
    return { success: false, error: "No webAppUrl" };
  }

  try {
    const today = new Date().toLocaleDateString("en-IN", {
      day: "2-digit", month: "short", year: "numeric",
    });

    const result = await postAcceptedSubmission(webAppUrl, {
      ...submission,
      date: today,
      sheetId: resolvedSheetId,
      sheetUrl,
    });

    if (result.duplicate) {
      console.log("[LeetTracker] Duplicate, skipping:", submission.problemName);
      return { success: false, duplicate: true };
    }

    showNotification("✅ Logged to Sheet!", `"${submission.problemName}" added`);

    // Persist to local history
    const { history = [] } = await chrome.storage.local.get("history");
    const historyEntry = { ...submission, date: today, row: result.row || history.length + 1, sheetId: resolvedSheetId };
    history.unshift(historyEntry);
    await chrome.storage.local.set({
      history: history.slice(0, 50),
      lastSheetWrite: {
        problemName: submission.problemName,
        difficulty: submission.difficulty || "—",
        date: today,
      },
    });

    chrome.runtime.sendMessage({
      type: "SHEET_WRITE_SUCCESS",
      data: {
        problemName: submission.problemName,
        difficulty: submission.difficulty || "—",
        date: today,
      },
    }, () => void chrome.runtime.lastError);

    return { success: true, row: result.row || null };
  } catch (err) {
    console.error("[LeetTracker] Web app write error:", err);
    showNotification("❌ Write Failed", err.message || "Could not write to sheet.");
    return { success: false, error: err.message };
  }
}

// ── Browser notification helper ─────────────────────────────
function showNotification(title, message) {
  chrome.notifications.create({
    type: "basic",
    iconUrl: "icons/icon48.png",
    title,
    message,
  });
}

// ── Message listener (from content script / popup) ──────────
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "SUBMISSION_ACCEPTED") {
    logAcceptedSubmission(msg.data).then(sendResponse);
    return true; // keep channel open for async
  }

  if (msg.type === "CHECK_AUTH") {
    chrome.storage.sync.get(APPS_SCRIPT_URL_KEY).then(({ webAppUrl }) => {
      sendResponse({ ok: Boolean(webAppUrl), webAppUrl: webAppUrl ? webAppUrl.slice(0, 24) + "…" : "" });
    });
    return true;
  }

  return false;
});