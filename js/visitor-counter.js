/* Compatibility for generated archive articles that predate the shared member header.
   Keep the counter independent; load the same header script only if the page has no copy. */
(()=>{
 if(!document.querySelector(".site-header .primary-nav"))return;
 if(Array.from(document.scripts).some(s=>s.src&&["/js/member-auth-ui.js","/js/archive-member-ui.js"].includes(new URL(s.src,location.href).pathname)))return;
 const script=document.createElement("script");
 script.src="/js/member-auth-ui.js?v=20261213-header-grid-v3";
 script.async=false;document.head.append(script);
})();

(() => {
  "use strict";

  const API_BASE = "https://sssrobotics-counter.acestark-zip.workers.dev";
  const VISITOR_ID_KEY = "sss-robotics-visitor-id-v1";
  const ATTRIBUTION_KEY = "sss-robotics-attribution-v1";
  const ROOT_ID = "sss-visitor-counter";
  const trackOnly = document.currentScript?.dataset.counterMode === "track-only";
  const ATTRIBUTION_TTL = 30 * 24 * 60 * 60 * 1000;

  function makeVisitorId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    const bytes = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
    return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20)].join("-");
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

  function cleanCampaignValue(value, max = 100) {
    if (!value) return null;
    const raw = String(value).replace(/[\u0000-\u001f\u007f]/g, "").trim();
    if (!raw || raw.includes("@") || /\+?\d[\d\s().-]{7,}\d/.test(raw)) return null;
    return raw.replace(/[^a-zA-Z0-9._~+-]/g, "_").slice(0, max) || null;
  }

  function externalReferrerHost() {
    if (!document.referrer) return null;
    try {
      const ref = new URL(document.referrer);
      if (!/^https?:$/.test(ref.protocol)) return null;
      const host = ref.hostname.toLowerCase();
      if (host === location.hostname.toLowerCase()) return null;
      if (host === "sssrobotics.com" || host.endsWith(".sssrobotics.com")) return null;
      return host.slice(0, 253);
    } catch (_) { return null; }
  }

  function getAttribution() {
    const params = new URLSearchParams(location.search);
    const campaign = {
      utmSource: cleanCampaignValue(params.get("utm_source")),
      utmMedium: cleanCampaignValue(params.get("utm_medium")),
      utmCampaign: cleanCampaignValue(params.get("utm_campaign"), 120)
    };

    try {
      if (Object.values(campaign).some(Boolean)) {
        const fresh = { referrerHost: externalReferrerHost(), ...campaign, savedAt: Date.now() };
        localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(fresh));
        return fresh;
      }

      const saved = JSON.parse(localStorage.getItem(ATTRIBUTION_KEY) || "null");
      if (saved && Date.now() - Number(saved.savedAt || 0) < ATTRIBUTION_TTL) return saved;

      const fresh = {
        referrerHost: externalReferrerHost(),
        utmSource: null, utmMedium: null, utmCampaign: null,
        savedAt: Date.now()
      };
      localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(fresh));
      return fresh;
    } catch (_) {
      return {
        referrerHost: externalReferrerHost(),
        utmSource: campaign.utmSource,
        utmMedium: campaign.utmMedium,
        utmCampaign: campaign.utmCampaign
      };
    }
  }

  function ensureFooterLegalLinks(footer, isKorean) {
    if (!footer || footer.querySelector(".footer-legal-links")) return;
    const footerBottom = footer.querySelector(".footer-bottom");
    if (!footerBottom) return;

    const nav = document.createElement("nav");
    nav.className = "footer-legal-links";
    nav.setAttribute("aria-label", isKorean ? "정책 안내" : "Legal information");

    const terms = document.createElement("a");
    terms.href = isKorean ? "/terms/" : "/en/terms/";
    terms.textContent = isKorean ? "이용약관" : "Terms of Use";

    const privacy = document.createElement("a");
    privacy.href = isKorean ? "/privacy/" : "/en/privacy/";
    privacy.textContent = isKorean ? "개인정보처리방침" : "Privacy Policy";

    nav.append(terms, privacy);
    footerBottom.appendChild(nav);
  }

  function buildWidget() {
    const footer = document.querySelector(".site-footer");
    if (!footer) return null;
    const isKorean = (document.documentElement.lang || "ko").toLowerCase().startsWith("ko");
    ensureFooterLegalLinks(footer, isKorean);
    if (document.getElementById(ROOT_ID)) return null;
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
    totalLabel.textContent = isKorean ? "최근 12개월 방문자" : "VISITORS · LAST 12 MONTHS";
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
    note.textContent = isKorean ? "브라우저 기준 · KST" : "Browser-based count · KST";

    section.append(heading, stats, note);
    const footerBottom = footer.querySelector(".footer-bottom");
    footer.insertBefore(section, footerBottom || null);
    return { section, totalValue, todayValue };
  }

  function render(widget, data) {
    const total = Number(data && data.totalVisitors);
    const today = Number(data && data.todayVisitors);
    if (!Number.isFinite(total) || !Number.isFinite(today)) return false;
    const lang = (document.documentElement.lang || "ko").toLowerCase();
    const formatter = new Intl.NumberFormat(lang.startsWith("ko") ? "ko-KR" : "en-US");
    widget.totalValue.textContent = formatter.format(total);
    widget.todayValue.textContent = formatter.format(today);
    widget.section.hidden = false;
    return true;
  }

  async function requestJson(url, options) {
    const response = await fetch(url, { mode: "cors", credentials: "omit", cache: "no-store", ...options });
    if (!response.ok) throw new Error("Visitor counter request failed: " + response.status);
    return response.json();
  }

  async function recordVisit(visitorId) {
    const attribution = getAttribution();
    return requestJson(API_BASE + "/track", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({
        visitorId,
        path: location.pathname || "/",
        referrerHost: attribution.referrerHost,
        utmSource: attribution.utmSource,
        utmMedium: attribution.utmMedium,
        utmCampaign: attribution.utmCampaign
      })
    });
  }

  async function fetchStats() {
    return requestJson(API_BASE + "/stats", { method: "GET", headers: { "Accept": "application/json" } });
  }

  async function init() {
    const widget = trackOnly ? null : buildWidget();
    if (!widget && !trackOnly) return;
    try {
      const visitorId = readOrCreateVisitorId();
      await recordVisit(visitorId);
      if (trackOnly) return;
      const stats = await fetchStats();
      if (!render(widget, stats)) throw new Error("Invalid visitor counter statistics payload.");
    } catch (error) {
      console.warn("SSS Robotics visitor counter is temporarily unavailable.", error);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
