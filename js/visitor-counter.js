(() => {
  "use strict";

  const API = "/api/visitor-counter";
  const VISITOR_ID_KEY = "sss-robotics-visitor-id-v1";
  const LAST_COUNTED_DAY_KEY = "sss-robotics-last-counted-day-v1";
  const ROOT_ID = "sss-visitor-counter";

  function koreaDate() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }

  function makeVisitorId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    const bytes = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let index = 0; index < bytes.length; index += 1) {
        bytes[index] = Math.floor(Math.random() * 256);
      }
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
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
      let visitorId = localStorage.getItem(VISITOR_ID_KEY);
      if (!visitorId) {
        visitorId = makeVisitorId();
        localStorage.setItem(VISITOR_ID_KEY, visitorId);
      }
      return visitorId;
    } catch (_) {
      try {
        let visitorId = sessionStorage.getItem(VISITOR_ID_KEY);
        if (!visitorId) {
          visitorId = makeVisitorId();
          sessionStorage.setItem(VISITOR_ID_KEY, visitorId);
        }
        return visitorId;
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
    section.setAttribute("aria-label", isKorean ? "사이트 방문 통계" : "Website visitor statistics");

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
    note.textContent = isKorean ? "익명 브라우저 기준 · 한국시간" : "Anonymous browser count · KST";

    section.append(heading, stats, note);
    const footerBottom = footer.querySelector(".footer-bottom");
    footer.insertBefore(section, footerBottom || null);

    return { section, totalValue, todayValue };
  }

  function render(widget, data) {
    const language = (document.documentElement.lang || "ko").toLowerCase();
    const locale = language.startsWith("ko") ? "ko-KR" : "en-US";
    const total = Number(data.totalVisitors);
    const today = Number(data.todayVisitors);
    if (!Number.isFinite(total) || !Number.isFinite(today)) return false;

    const formatter = new Intl.NumberFormat(locale);
    widget.totalValue.textContent = formatter.format(total);
    widget.todayValue.textContent = formatter.format(today);
    widget.section.hidden = false;
    return true;
  }

  async function fetchStats() {
    const response = await fetch(`${API}/stats`, {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
      headers: { "Accept": "application/json" }
    });
    if (!response.ok) throw new Error("Visitor statistics are unavailable.");
    return response.json();
  }

  async function recordVisit(visitorId) {
    const response = await fetch(`${API}/visit`, {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({ visitorId })
    });
    if (!response.ok) throw new Error("Visitor count could not be recorded.");
    return response.json();
  }

  async function init() {
    const widget = buildWidget();
    if (!widget) return;

    const visitorId = readOrCreateVisitorId();
    const today = koreaDate();
    let data;

    try {
      let lastCountedDay = "";
      try {
        lastCountedDay = localStorage.getItem(LAST_COUNTED_DAY_KEY) || "";
      } catch (_) {
        // The server still deduplicates visits when browser storage is unavailable.
      }

      if (lastCountedDay === today) {
        data = await fetchStats();
      } else {
        data = await recordVisit(visitorId);
        try {
          localStorage.setItem(LAST_COUNTED_DAY_KEY, today);
        } catch (_) {
          // D1's unique key prevents double counting without local storage.
        }
      }

      if (!render(widget, data)) {
        data = await fetchStats();
        render(widget, data);
      }
    } catch (_) {
      // The counter stays hidden until the Worker and D1 database are configured.
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
