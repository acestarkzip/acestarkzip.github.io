/* Homepage "vault" cards: chamfered steel frame, SSS Robotics header, data-index bar.
   Runs after member-auth-ui.js has built the carousels (.sss-native-loop .sss-design-card)
   and restyles each card in place. The whole card stays one link; text stays in the DOM. */
(() => {
  "use strict";
  const SECTIONS = "#domains,#projects,#blog,#library";
  const NS = "http://www.w3.org/2000/svg";
  let uid = 0;
  const seen = new WeakSet();

  const ICON = {
    calendar: '<rect x="3.5" y="5" width="17" height="15" rx="1.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M7 13h2M11 13h2M15 13h2M7 16.5h2M11 16.5h2"/>',
    layers: '<path d="m12 3 9 4.5-9 4.5-9-4.5z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="1.5"/><path d="M9 2.5v3.5M15 2.5v3.5M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5"/>',
    book: '<path d="M3 5.5c2.6-1.2 5.6-1.2 9 1 3.4-2.2 6.4-2.2 9-1V19c-2.6-1.2-5.6-1.2-9 1-3.4-2.2-6.4-2.2-9-1z"/><path d="M12 6.5V20"/>',
    doc: '<path d="M6 2.8h8l4.5 4.5v13.9H6z"/><path d="M14 2.8v4.5h4.5M9 12h6.5M9 15.5h6.5"/>'
  };
  const icon = (name) => {
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("aria-hidden", "true");
    s.setAttribute("class", "vc-icon");
    s.innerHTML = ICON[name];
    return s;
  };
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  // ---------- frame geometry ----------
  const pts = (list) => list.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
  // Chamfered rectangle inset by d; k keeps the 45° edges parallel to the outer shape.
  function shape(w, h, c, d) {
    const k = c + d * 0.4142;
    return pts([[k, d], [w - k, d], [w - d, k], [w - d, h - k], [w - k, h - d], [k, h - d], [d, h - k], [d, k]]);
  }
  function drawFrame(card) {
    const svg = card.querySelector(":scope > .vc-frame");
    if (!svg) return;
    const w = Math.round(card.offsetWidth), h = Math.round(card.offsetHeight);
    if (w < 40 || h < 40) return;
    if (svg.dataset.size === w + "x" + h) return;
    svg.dataset.size = w + "x" + h;
    const id = svg.dataset.uid;
    const c = w < 300 ? 20 : 28;          // corner chamfer
    const tabL = w * 0.29, tabR = w * 0.71, bL = w * 0.36, bR = w * 0.64;
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    svg.setAttribute("width", w);
    svg.setAttribute("height", h);
    const hatch = [];
    for (let i = 0; i < 5; i++) {
      const x = c + 6 + i * 9;
      hatch.push('<polygon points="' + pts([[x, h - 4.5], [x + 5, h - 4.5], [x + 10, h - 10.5], [x + 5, h - 10.5]]) + '" fill="#59635c"/>');
    }
    svg.innerHTML =
      '<defs>' +
        '<linearGradient id="vcm' + id + '" x1="0" y1="0" x2="0.35" y2="1">' +
          '<stop offset="0" stop-color="#8b958e"/><stop offset=".18" stop-color="#4b544e"/><stop offset=".5" stop-color="#2b312d"/><stop offset=".82" stop-color="#4a534c"/><stop offset="1" stop-color="#7d877f"/>' +
        '</linearGradient>' +
        '<linearGradient id="vcb' + id + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#151c17"/><stop offset=".55" stop-color="#0d120e"/><stop offset="1" stop-color="#101611"/>' +
        '</linearGradient>' +
        '<radialGradient id="vcr' + id + '" cx=".5" cy="0" r=".75">' +
          '<stop offset="0" stop-color="#2c4a17" stop-opacity=".55"/><stop offset="1" stop-color="#2c4a17" stop-opacity="0"/>' +
        '</radialGradient>' +
        '<filter id="vcg' + id + '" filterUnits="userSpaceOnUse" x="-30" y="-30" width="' + (w + 60) + '" height="' + (h + 60) + '"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
        '<filter id="vcs' + id + '" filterUnits="userSpaceOnUse" x="-30" y="-30" width="' + (w + 60) + '" height="' + (h + 70) + '"><feDropShadow dx="0" dy="8" stdDeviation="9" flood-color="#000" flood-opacity=".55"/></filter>' +
      '</defs>' +
      // steel band, dark plate, inner bevel lines
      '<polygon points="' + shape(w, h, c, 0) + '" fill="url(#vcm' + id + ')" filter="url(#vcs' + id + ')"/>' +
      '<polygon points="' + shape(w, h, c, 0.6) + '" fill="none" stroke="#a7b1a9" stroke-opacity=".55" stroke-width="1"/>' +
      '<polygon points="' + shape(w, h, c, 6.5) + '" fill="#070a08"/>' +
      '<polygon points="' + shape(w, h, c, 7.5) + '" fill="url(#vcb' + id + ')"/>' +
      '<polygon points="' + shape(w, h, c, 7.5) + '" fill="url(#vcr' + id + ')"/>' +
      '<polygon points="' + shape(w, h, c, 11) + '" fill="none" stroke="#3f4943" stroke-width="1"/>' +
      // top tab with glowing bar
      '<polygon points="' + pts([[tabL, 7], [tabL + 12, -3], [tabR - 12, -3], [tabR, 7]]) + '" fill="url(#vcm' + id + ')"/>' +
      '<polygon points="' + pts([[tabL + 3, 6.5], [tabL + 13, -1.5], [tabR - 13, -1.5], [tabR - 3, 6.5]]) + '" fill="none" stroke="#a7b1a9" stroke-opacity=".45" stroke-width=".8"/>' +
      '<line x1="' + (tabL + 22) + '" y1="1.6" x2="' + (tabR - 22) + '" y2="1.6" stroke="#b5f25a" stroke-width="3" stroke-linecap="round" filter="url(#vcg' + id + ')"/>' +
      '<line x1="' + (tabL + 30) + '" y1="11" x2="' + (tabR - 30) + '" y2="11" stroke="#a4e44c" stroke-opacity=".35" stroke-width="1"/>' +
      // bottom tab with glowing bar
      '<polygon points="' + pts([[bL, h - 7], [bL + 10, h + 2.5], [bR - 10, h + 2.5], [bR, h - 7]]) + '" fill="url(#vcm' + id + ')"/>' +
      '<line x1="' + (bL + 18) + '" y1="' + (h - 0.8) + '" x2="' + (bR - 18) + '" y2="' + (h - 0.8) + '" stroke="#b5f25a" stroke-width="3" stroke-linecap="round" filter="url(#vcg' + id + ')"/>' +
      // side glow bars
      '<line x1="-0.5" y1="' + (h * 0.36) + '" x2="-0.5" y2="' + (h * 0.52) + '" stroke="#b5f25a" stroke-width="3" stroke-linecap="round" filter="url(#vcg' + id + ')"/>' +
      '<line x1="' + (w + 0.5) + '" y1="' + (h * 0.42) + '" x2="' + (w + 0.5) + '" y2="' + (h * 0.58) + '" stroke="#b5f25a" stroke-width="3" stroke-linecap="round" filter="url(#vcg' + id + ')"/>' +
      '<line x1="3.2" y1="' + (h * 0.36 - 18) + '" x2="3.2" y2="' + (h * 0.52 + 18) + '" stroke="#0a0d0b" stroke-width="1.2"/>' +
      '<line x1="' + (w - 3.2) + '" y1="' + (h * 0.42 - 18) + '" x2="' + (w - 3.2) + '" y2="' + (h * 0.58 + 18) + '" stroke="#0a0d0b" stroke-width="1.2"/>' +
      // bottom-left hatch
      hatch.join("");
  }

  // ---------- content ----------
  function typeOf(section) {
    return section.id === "domains" ? "DOMAIN" : section.id === "projects" ? "PROJECT" : "ARCHIVE";
  }
  function transform(card) {
    if (card.dataset.vc) return;
    const section = card.closest("section");
    if (!section) return;
    const type = typeOf(section);
    const en = document.documentElement.lang === "en" || section.id === "library";
    const visual = card.querySelector(".sss-design-visual");
    const title = card.querySelector(".sss-design-title");
    const desc = card.querySelector(".sss-design-description");
    if (!visual || !title) return;
    const category = (card.querySelector(".sss-design-category")?.textContent || "").trim();
    const status = (card.querySelector(".sss-design-status")?.textContent || "").trim();
    const chips = Array.from(card.querySelectorAll(".sss-design-chip")).map((x) => x.textContent.trim()).filter(Boolean);

    // Index, display title and meta row per section.
    let index = "", meta1 = null, meta2 = null;
    const num = (category.match(/^\s*(\d+)/) || [])[1];
    const label = category.replace(/^\s*\d+\s*\/\s*/, "").trim();
    if (type === "ARCHIVE") {
      const m = title.textContent.match(/^\s*((?:DLI|ISAAC SIM|OPENUSD|ROS ?2)[^|]*?#\s*\d+)\s*\|\s*(.+)$/i);
      if (m) { index = m[1].replace(/\s+/g, " ").toUpperCase(); title.textContent = m[2].trim(); }
      else index = "ARCHIVE";
      meta1 = ["calendar", status || ""];
      meta2 = ["layers", category || "ROBOTICS"];
    } else if (type === "PROJECT") {
      index = "PROJECT #" + String(num || "1").padStart(2, "0");
      meta1 = ["layers", label || "ROBOTICS"];
      meta2 = ["chip", status || "ROBOTICS"];
    } else {
      index = "DOMAIN #" + String(num || "1").padStart(2, "0");
      meta1 = ["layers", label || "ROBOTICS"];
      meta2 = ["chip", en ? "RESEARCH AREA" : "연구 분야"];
    }
    const buttons = type === "ARCHIVE"
      ? [["book", "GUIDE"], ["doc", "DLI"]]
      : [["book", chips[0] || "GUIDE"], ["doc", chips[1] || chips[0] || "DLI"]];

    // Build
    const head = el("div", "vc-head");
    head.append(el("span", "vc-brand", "SSS Robotics"), el("span", "vc-hatch"), el("span", "vc-type", type));
    const photo = el("div", "vc-photo");
    photo.append(visual);
    const idx = el("div", "vc-index");
    const val = el("span", "vc-index-value");
    val.append(el("b", "", index));
    const bars = el("span", "vc-index-bars");
    for (let i = 0; i < 4; i++) bars.append(el("i"));
    idx.append(el("span", "vc-index-label", "DATA INDEX"), val, bars);
    title.classList.add("vc-title");
    const body = el("div", "vc-body");
    body.append(title);
    if (desc) { desc.classList.add("vc-desc"); body.append(desc); }
    const metaRow = el("div", "vc-meta");
    for (const [ic, text] of [meta1, meta2]) {
      if (!text) continue;
      const item = el("span", "vc-meta-item");
      item.append(icon(ic), el("span", "", text));
      metaRow.append(item);
    }
    const actions = el("div", "vc-actions");
    for (const [ic, text] of buttons) {
      const b = el("span", "vc-btn");
      b.append(icon(ic), el("span", "", text));
      actions.append(b);
    }
    const frame = document.createElementNS(NS, "svg");
    frame.setAttribute("class", "vc-frame");
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("focusable", "false");
    frame.dataset.uid = String(++uid);

    card.replaceChildren(frame, head, photo, idx, body, metaRow, actions);
    card.classList.add("vc-card");
    card.dataset.vc = "1";
  }

  // Cloned loop copies share the original's markup; give each its own SVG ids and size.
  const resize = "ResizeObserver" in window ? new ResizeObserver((entries) => entries.forEach((e) => drawFrame(e.target))) : null;
  function attach(card) {
    if (seen.has(card)) return;
    seen.add(card);
    const svg = card.querySelector(":scope > .vc-frame");
    if (svg) { svg.dataset.uid = String(++uid); delete svg.dataset.size; }
    if (resize) resize.observe(card); else drawFrame(card);
    drawFrame(card);
  }
  function run() {
    document.querySelectorAll(SECTIONS.split(",").map((s) => s + " .sss-native-loop .sss-design-card").join(",")).forEach((card) => {
      transform(card);
      if (card.dataset.vc) attach(card);
    });
  }

  function start() {
    run();
    document.querySelectorAll(SECTIONS.split(",").map((s) => s + " .sss-native-loop").join(",")).forEach((track) => {
      new MutationObserver(() => run()).observe(track, { childList: true });
    });
    document.querySelectorAll(".sss-unified-footer").forEach((f) => f.classList.add("vc-footer"));
    window.addEventListener("load", () => document.querySelectorAll(".vc-card").forEach(drawFrame));
  }
  // member-auth-ui.js builds the carousels on DOMContentLoaded; wait one frame after it.
  const ready = () => requestAnimationFrame(() => requestAnimationFrame(start));
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready); else ready();
})();
