// ============================================================
//  LeetCode Tracker — Popup Script
// ============================================================

const $ = (id) => document.getElementById(id);

// ── On load ──────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", async () => {
  await loadConfiguration();
  await showPendingSuccessToast();
  await renderHistory();
  bindEvents();
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "SHEET_WRITE_SUCCESS") {
    const name = msg.data?.problemName || "Question";
    showToast(`${name} added to sheet`);
    chrome.storage.local.remove("lastSheetWrite").catch(() => {});
    renderHistory();
  }
});

// ── Load saved setup values ───────────────────────────────────
async function loadConfiguration() {
  const { webAppUrl, sheetUrl } = await chrome.storage.sync.get(["webAppUrl", "sheetUrl"]);
  $("webAppUrlInput").value = webAppUrl || "";
  $("sheetUrlInput").value = sheetUrl || "";
  updateSheetFooterLink(sheetUrl || "");
  updateAppsScriptFooterLink();
}

async function showPendingSuccessToast() {
  const { lastSheetWrite } = await chrome.storage.local.get("lastSheetWrite");
  if (!lastSheetWrite?.problemName) return;

  showToast(`${lastSheetWrite.problemName} added to sheet`);
  await chrome.storage.local.remove("lastSheetWrite");
}

// ── Render recent submission history ─────────────────────────
async function renderHistory() {
  const { history = [] } = await chrome.storage.local.get("history");
  const list = $("recentList");
  const stats = summarizeHistory(history);

  // Update stats
  $("statTotal").textContent = stats.total;
  $("statEasy").textContent   = stats.easy;
  $("statMedium").textContent = stats.medium;
  $("statHard").textContent   = stats.hard;

  if (!history.length) {
    list.innerHTML = `<div class="empty-state">No submissions tracked yet.<br/>Solve a problem on LeetCode!</div>`;
    return;
  }

  list.innerHTML = history
    .slice(0, 15)
    .map((item) => {
      const diff = item.difficulty || "x";
      const diffClass = ["Easy", "Medium", "Hard"].includes(diff) ? diff : "x";
      const date = item.date || "—";
      const name = item.problemName || "Unknown";
      return `
        <div class="recent-item">
          <span class="recent-diff ${diffClass}" title="${diff}"></span>
          <span class="recent-name" title="${name}">${name}</span>
          <span class="recent-date">${date}</span>
        </div>`;
    })
    .join("");
}

function summarizeHistory(history) {
  const seen = new Set();
  const stats = { total: 0, easy: 0, medium: 0, hard: 0 };

  for (const item of history) {
    const key = normalizeHistoryKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    stats.total += 1;
    if (item.difficulty === "Easy") stats.easy += 1;
    else if (item.difficulty === "Medium") stats.medium += 1;
    else if (item.difficulty === "Hard") stats.hard += 1;
  }

  return stats;
}

function normalizeHistoryKey(item) {
  const name = String(item?.problemName || "").trim().toLowerCase();
  const url = String(item?.problemUrl || "").trim().toLowerCase();
  if (!name && !url) return "";
  return name || url;
}

// ── Event bindings ───────────────────────────────────────────
function bindEvents() {
  // Save web app + sheet link
  $("saveWebAppBtn").addEventListener("click", async () => {
    const webAppInput = $("webAppUrlInput").value.trim();
    const sheetInput = $("sheetUrlInput").value.trim();

    if (!webAppInput) {
      showToast("⚠️ Please enter Apps Script /exec URL", "error");
      return;
    }

    const normalizedWebAppUrl = normalizeWebAppUrl(webAppInput);
    if (!normalizedWebAppUrl) {
      showToast("Invalid Apps Script /exec URL", "error");
      return;
    }

    let normalizedSheetUrl = "";
    let sheetId = "";
    if (sheetInput) {
      const sheetConfig = normalizeSheetUrl(sheetInput);
      if (!sheetConfig) {
        showToast("Invalid Google Sheet link", "error");
        return;
      }
      normalizedSheetUrl = sheetConfig.sheetUrl;
      sheetId = sheetConfig.sheetId;
    }

    await chrome.storage.sync.set({
      webAppUrl: normalizedWebAppUrl,
      sheetUrl: normalizedSheetUrl,
    });

    $("webAppUrlInput").value = normalizedWebAppUrl;
    $("sheetUrlInput").value = normalizedSheetUrl;
    updateSheetFooterLink(normalizedSheetUrl);

    showToast("Configuration saved!");
  });

  // Clear history
  $("clearHistoryBtn").addEventListener("click", async () => {
    await chrome.storage.local.set({ history: [] });
    await renderHistory();
  });
}

// ── Toast inside popup ───────────────────────────────────────
function showToast(msg, type = "success") {
  const existing = document.querySelector(".save-toast");
  if (existing) existing.remove();

  const el = document.createElement("div");
  el.className = "save-toast";
  el.textContent = msg;
  el.style.color = type === "error" ? "var(--hard)" : "var(--accent2)";
  $("setupCard").appendChild(el);
  setTimeout(() => el.remove(), 2500);
}

function normalizeWebAppUrl(value) {
  const scriptUrlMatch = value.match(/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec(?:\?.*)?$/);
  if (scriptUrlMatch) return value;

  const userContentMatch = value.match(/^https:\/\/script\.googleusercontent\.com\/macros\/echo\?.+$/);
  if (userContentMatch) return value;

  const bareIdMatch = value.match(/^[a-zA-Z0-9_-]{20,}$/);
  if (bareIdMatch) {
    return `https://script.google.com/macros/s/${value}/exec`;
  }

  return null;
}

function normalizeSheetUrl(value) {
  const sheetUrlMatch = value.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)(?:\/.*)?$/);
  if (sheetUrlMatch) {
    return { sheetUrl: value, sheetId: sheetUrlMatch[1] };
  }

  return null;
}

function updateSheetFooterLink(sheetUrl) {
  const link = $("sheetFooterLink");
  if (!link) return;

  if (sheetUrl) {
    link.href = sheetUrl;
    link.textContent = "Saved Sheet ↗";
    link.title = sheetUrl;
    link.removeAttribute("aria-disabled");
    link.classList.remove("disabled");
    return;
  }

  link.href = "#";
  link.textContent = "No sheet saved";
  link.title = "Save a Google Sheet link above";
  link.setAttribute("aria-disabled", "true");
  link.classList.add("disabled");
}

function updateAppsScriptFooterLink() {
  const link = $("appsScriptFooterLink");
  if (!link) return;

  const url = chrome.runtime.getURL("apps-script/Code.gs.txt");
  link.href = url;
  link.textContent = "Apps Script .txt";
  link.title = "Open the Apps Script code text file";
}