// ============================================================
//  LeetCode Tracker — Content Script
//  Intercepts submission check API calls and watches for
//  "Accepted" status, then relays to background worker.
// ============================================================

(function () {
  "use strict";

  const PAGE_EVENT_SOURCE = "LEETTRACKER_PAGE";

  // Inject a page-context hook so we can observe the real network requests.
  try {
    injectPageHook();
  } catch (error) {
    console.warn("[LeetTracker] Hook injection skipped:", error);
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.source !== PAGE_EVENT_SOURCE || msg.type !== "SUBMISSION_ACCEPTED") return;
    handleAcceptedEvent(msg.submissionId || null);
  });

  let lastLoggedSubmissionId = null;

  async function handleAcceptedEvent(submissionId) {
    // Deduplicate because both fetch and XHR hooks can observe same check call.
    if (submissionId && submissionId === lastLoggedSubmissionId) return;
    lastLoggedSubmissionId = submissionId;

    const problemName = extractProblemName();
    const difficulty  = extractDifficulty();
    const problemUrl  = extractProblemURL();

    console.log("[LeetTracker] ✅ Accepted:", problemName);

    if (!chrome?.runtime?.id) {
      return;
    }

    try {
      chrome.runtime.sendMessage({
        type: "SUBMISSION_ACCEPTED",
        data: {
          problemName,
          difficulty,
          problemUrl,
          submissionId,
          timestamp: Date.now(),
        },
      }, (res) => {
        const lastError = chrome.runtime.lastError;
        if (lastError) {
          if (!String(lastError.message || "").includes("Extension context invalidated")) {
            console.warn("[LeetTracker] Message error:", lastError);
          }
          return;
        }
        if (res?.success) {
          showInPageToast(`✅ Logged: "${problemName}"`);
        } else if (res?.duplicate) {
          showInPageToast(`⚠️ Already tracked: "${problemName}"`);
        }
      });
    } catch (error) {
      if (!String(error?.message || error).includes("Extension context invalidated")) {
        console.warn("[LeetTracker] sendMessage skipped:", error);
      }
    }
  }

  function injectPageHook() {
    if (!chrome?.runtime?.id) return;
    if (document.getElementById("leettracker-page-hook")) return;

    const script = document.createElement("script");
    script.id = "leettracker-page-hook";
    script.src = chrome.runtime.getURL("page-hook.js");
    script.async = false;

    (document.documentElement || document.head || document.body).appendChild(script);
    script.onload = () => {
      try {
        script.remove();
      } catch (_) {}
    };
  }

  // ── Scrape problem name from the page ─────────────────────
  function extractProblemName() {
    // Try multiple selectors LeetCode has used over time
    const selectors = [
      'a[href*="/problems/"][data-cy="question-title"]',
      '.mr-2.text-label-1',
      'title',
      '[class*="question-title"]',
      'h4[data-cy="question-title"]',
      '.css-v3d350',                      // older class
      '.text-title-large',
    ];

    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) {
        let text = el.textContent.trim();
        // Strip leading number "42. Trapping Rain Water" → "Trapping Rain Water"
        text = text.replace(/^\d+\.\s*/, "").trim();
        if (text && text !== "LeetCode") return text;
      }
    }

    // Fallback: parse from URL  /problems/two-sum/
    const match = window.location.pathname.match(/\/problems\/([^/]+)/);
    if (match) {
      return match[1]
        .split("-")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
    }

    return "Unknown Problem";
  }

  // ── Scrape difficulty ──────────────────────────────────────
  function extractDifficulty() {
    const selectors = [
      '[diff]',
      '.text-difficulty-easy',
      '.text-difficulty-medium',
      '.text-difficulty-hard',
      '[class*="difficulty"]',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) {
        const t = el.textContent.trim();
        if (["Easy", "Medium", "Hard"].includes(t)) return t;
      }
    }
    // Try text matching
    const all = Array.from(document.querySelectorAll("*")).find((el) =>
      ["Easy", "Medium", "Hard"].includes(el.textContent.trim()) &&
      el.children.length === 0
    );
    return all ? all.textContent.trim() : "—";
  }

  // ── Build problem URL ──────────────────────────────────────
  function extractProblemURL() {
    const match = window.location.pathname.match(/(\/problems\/[^/]+)/);
    return match ? `https://leetcode.com${match[1]}` : window.location.href;
  }

  // ── In-page toast notification ─────────────────────────────
  function showInPageToast(message) {
    // Remove existing toast
    document.getElementById("lc-tracker-toast")?.remove();

    const toast = document.createElement("div");
    toast.id = "lc-tracker-toast";
    toast.textContent = message;
    Object.assign(toast.style, {
      position: "fixed",
      bottom: "24px",
      right: "24px",
      background: "#1a1d27",
      color: "#fcbf18",
      border: "1px solid #fcbf18",
      padding: "12px 20px",
      borderRadius: "8px",
      fontSize: "14px",
      fontFamily: "'JetBrains Mono', monospace",
      fontWeight: "600",
      zIndex: "999999",
      boxShadow: "0 4px 24px rgba(0,0,0,0.5)",
      transition: "opacity 0.4s ease",
      opacity: "1",
    });
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      setTimeout(() => toast.remove(), 400);
    }, 3500);
  }
})();
