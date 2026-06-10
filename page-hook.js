// ============================================================
//  LeetCode Tracker — Page Hook
//  Runs in page context to observe actual network responses.
// ============================================================

(function () {
  "use strict";

  if (window.__leetTrackerHookInstalled) return;
  window.__leetTrackerHookInstalled = true;

  const SOURCE = "LEETTRACKER_PAGE";

  function isSubmissionCheckURL(url) {
    return /(?:https?:\/\/[^/]+)?\/submissions\/detail\/\d+\/(v2\/)?check(?:\/|\?|$)/.test(String(url || ""));
  }

  function emitAccepted(url) {
    const idMatch = String(url || "").match(/detail\/(\d+)/);
    const submissionId = idMatch ? idMatch[1] : null;
    window.postMessage({ source: SOURCE, type: "SUBMISSION_ACCEPTED", submissionId: submissionId }, "*");
  }

  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__lcTrackerUrl = url;
    return originalOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (...args) {
    if (this.__lcTrackerUrl && isSubmissionCheckURL(this.__lcTrackerUrl)) {
      this.addEventListener("load", () => {
        try {
          const json = JSON.parse(this.responseText || "{}");
          if (json && json.status_msg === "Accepted") emitAccepted(this.__lcTrackerUrl);
        } catch (_) {}
      });
    }
    return originalSend.apply(this, args);
  };

  const originalFetch = window.fetch;
  window.fetch = async function (input, init) {
    const url = typeof input === "string" ? input : input && input.url;
    const response = await originalFetch.call(this, input, init);

    if (url && isSubmissionCheckURL(url)) {
      response
        .clone()
        .json()
        .then((json) => {
          if (json && json.status_msg === "Accepted") emitAccepted(url);
        })
        .catch(() => {});
    }

    return response;
  };
})();
