(() => {
  "use strict";

  // Dedicated Cloudflare Worker created for the SSS Robotics visitor counter.
  const API_BASE = "https://sssrobotics-counter.acestark-zip.workers.dev";
  const VISITOR_ID_KEY = "sss-robotics-visitor-id-v1";
  const ROOT_ID = "sss-visitor-counter";

  function makeVisitorId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }

    const bytes = new Uint8Array(16);
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let index = 0; index < bytes.length; index += 1) {
        bytes[index] = Math.floor(Math.random() * 256);
      }
    }

    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");

    return [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20)
    ].join("-");
  }

  function readOrCreateVisitorId() {
    try {
      let id = localStorage.getItem(VISITOR_ID_KEY);
      if (!id) {
        id = makeVisitorId();
        localStorage.setItem(VISITOR_ID_KEY, id);
      }
      return id;
    } catch (_) {
      try {
        let id = sessionStorage.getItem(VISITOR_ID_KEY);
        if (!id) {
          id = makeVisitorId();
          sessionStorage.setItem(VISITOR_ID_KEY, id);
        }
        return id;
      } catch (_) {
        return makeVisitorId();
      }
    }
  }

  function buildWidget() {
    const footer = document.querySelector(".site-footer");
    if (!footer || document.getElementById(ROOT_ID)) return null;

    const isKorean = (document.documentElement.lang || "ko").toLowerCase().startsWith("ko");
    const section = document.createElement("section");
    section.className = "visitor-counter";
    section.id = ROOT_ID;
    section.hidden = true;
    section.setAttribute(
      "aria-label",
      isKorean ? "사이트 방문 통계" : "Website visitor statistics"
    );

    const heading = document.createElement("span");
    heading.className = "visitor-counter-heading";
    heading.textContent = "VISITOR STATISTICS";

    const stats = document.createElement("div");
    stats.className = "visitor-counter-stats";

    const total = document.createElement("div");
    total.className = "visitor-counter-item";

    const totalLabel = document.createElement("span");
    totalLabel.className = "visitor-counter-label";
    totalLabel.textContent = isKorean ? "누적 방문자" : "TOTAL VISITORS";

    const totalValue = document.createElement("strong");
    totalValue.className = "visitor-counter-value";
    totalValue.dataset.visitorTotal = "";

    const today = document.createElement("div");
    today.className = "visitor-counter-item";

    const todayLabel = document.createElement("span");
    todayLabel.className = "visitor-counter-label";
    todayLabel.textContent = isKorean ? "오늘 방문자" : "TODAY";

    const todayValue = document.createElement("strong");
    todayValue.className = "visitor-counter-value";
    todayValue.dataset.visitorToday = "";

    total.append(totalLabel, totalValue);
    today.append(todayLabel, todayValue);
    stats.append(total, today);

    const note = document.createElement("span");
    note.className = "visitor-counter-note";
    note.textContent = isKorean
      ? "익명 브라우저 기준 · 한국시간"
      : "Anonymous browser count · KST";

    section.append(heading, stats, note);

    const footerBottom = footer.querySelector(".footer-bottom");
    footer.insertBefore(section, footerBottom || null);

    return { section, totalValue, todayValue };
  }

  function render(widget, data) {
    const total = Number(data && data.totalVisitors);
    const today = Number(data && data.todayVisitors);
    if (!Number.isFinite(total) || !Number.isFinite(today)) return false;

    const language = (document.documentElement.lang || "ko").toLowerCase();
    const locale = language.startsWith("ko") ? "ko-KR" : "en-US";
    const formatter = new Intl.NumberFormat(locale);

    widget.totalValue.textContent = formatter.format(total);
    widget.todayValue.textContent = formatter.format(today);
    widget.section.hidden = false;
    return true;
  }

  async function requestJson(url, options) {
    const response = await fetch(url, {
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      ...options
    });

    if (!response.ok) {
      throw new Error("Visitor counter request failed: " + response.status);
    }

    return response.json();
  }

  async function recordVisit(visitorId) {
    // Send pathname only: query strings and fragments are not collected.
    return requestJson(API_BASE + "/track", {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({
        visitorId,
        path: window.location.pathname || "/"
      })
    });
  }

  async function fetchStats() {
    return requestJson(API_BASE + "/stats", {
      method: "GET",
      headers: { "Accept": "application/json" }
    });
  }

  async function init() {
    const widget = buildWidget();
    if (!widget) return;

    try {
      const visitorId = readOrCreateVisitorId();

      // The Worker/D1 unique keys deduplicate visitors by browser and KST day.
      // Track every homepage load so page_views counts actual page loads.
      await recordVisit(visitorId);

      const stats = await fetchStats();
      if (!render(widget, stats)) {
        throw new Error("Visitor counter returned an invalid statistics payload.");
      }
    } catch (error) {
      // Keep the footer clean when the analytics service is temporarily unavailable.
      console.warn("SSS Robotics visitor counter is temporarily unavailable.", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
