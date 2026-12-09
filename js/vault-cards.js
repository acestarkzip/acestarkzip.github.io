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
  const pts = (list) => list.map((p) => (+p[0]).toFixed(1) + "," + (+p[1]).toFixed(1)).join(" ");
  const oct = (x, y, w, h, c) => pts([[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]]);
  // Offset of a child element inside the card (children are positioned relative to the card).
  // Position of a descendant relative to the card's border box (cards are never scaled).
  const box = (card, sel) => {
    const n = card.querySelector(sel);
    if (!n) return null;
    const a = card.getBoundingClientRect(), b = n.getBoundingClientRect();
    return { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height };
  };

  function drawFrame(card) {
    const svg = card.querySelector(":scope > .vc-frame");
    if (!svg) return;
    const w = Math.round(card.offsetWidth), h = Math.round(card.offsetHeight);
    if (w < 60 || h < 60) return;
    const photo = box(card, ".vc-photo"), head = box(card, ".vc-head"), type = box(card, ".vc-type");
    const key = [w, h, photo && photo.y, photo && photo.h, type && type.x].join("x");
    if (svg.dataset.size === key) return;
    svg.dataset.size = key;
    const id = svg.dataset.uid;
    const c = Math.min(30, w * 0.075);          // outer chamfer
    const bt = 13, bs = 9, bb = 21;             // band: top, sides, bottom
    const gL = w * 0.36, gR = w * 0.68;         // top groove
    const qL = w * 0.31, qR = w * 0.69;         // bottom groove
    const s1 = h * 0.25, s2 = h * 0.36, r1 = h * 0.27, r2 = h * 0.39; // side slots
    const d = 3.5;                               // groove depth

    const outer = pts([
      [c, 0], [gL, 0], [gL + d, d], [gR - d, d], [gR, 0], [w - c, 0],
      [w, c], [w, r1], [w - d, r1 + d], [w - d, r2 - d], [w, r2], [w, h - c],
      [w - c, h], [qR, h], [qR - d, h - d], [qL + d, h - d], [qL, h], [c, h],
      [0, h - c], [0, s2], [d, s2 - d], [d, s1 + d], [0, s1], [0, c]
    ]);
    const ic = c - 4;
    const inner = pts([[bs + ic, bt], [w - bs - ic, bt], [w - bs, bt + ic], [w - bs, h - bb - ic], [w - bs - ic, h - bb], [bs + ic, h - bb], [bs, h - bb - ic], [bs, bt + ic]]);
    const rail = pts([[bs + ic + 2.5, bt + 3], [w - bs - ic - 2.5, bt + 3], [w - bs - 3, bt + ic + 2.5], [w - bs - 3, h - bb - ic - 2.5], [w - bs - ic - 2.5, h - bb - 3], [bs + ic + 2.5, h - bb - 3], [bs + 3, h - bb - ic - 2.5], [bs + 3, bt + ic + 2.5]]);

    const glow = 'filter="url(#vcg' + id + ')"';
    const G = "#b8f25c";
    let art = "";
    // grooves: dark channel + glowing bar
    art += '<polygon points="' + pts([[gL + d + 1, d + 1.2], [gR - d - 1, d + 1.2], [gR - d - 5, bt - 3], [gL + d + 5, bt - 3]]) + '" fill="#232925"/>';
    art += '<line x1="' + (gL + 18) + '" y1="' + (d + 3.6) + '" x2="' + (gR - 18) + '" y2="' + (d + 3.6) + '" stroke="' + G + '" stroke-width="2.6" stroke-linecap="round" ' + glow + '/>';
    art += '<line x1="' + (gL + w * 0.07) + '" y1="' + (d + 3.6) + '" x2="' + (gR - w * 0.07) + '" y2="' + (d + 3.6) + '" stroke="#efffd0" stroke-width="1.1" stroke-linecap="round" opacity=".85"/>';
    art += '<polygon points="' + pts([[qL + d + 5, h - bb + 4], [qR - d - 5, h - bb + 4], [qR - d - 1, h - d - 1.2], [qL + d + 1, h - d - 1.2]]) + '" fill="#232925"/>';
    const bx1 = w * 0.43, bx2 = w * 0.57, by = h - d - 5.5;
    art += '<polygon points="' + pts([[bx1, by - 2.2], [bx2, by - 2.2], [bx2 + 4, by + 2.2], [bx1 - 4, by + 2.2]]) + '" fill="' + G + '" ' + glow + '/>';
    // side slots with lights
    art += '<rect x="' + (d + 0.8) + '" y="' + (s1 + d + 2) + '" width="' + (bs - d - 2.2) + '" height="' + (s2 - s1 - 2 * d - 4) + '" fill="#232925"/>';
    art += '<line x1="' + (d + 3.2) + '" y1="' + (s1 + d + 7) + '" x2="' + (d + 3.2) + '" y2="' + (s2 - d - 7) + '" stroke="' + G + '" stroke-width="2.4" stroke-linecap="round" ' + glow + '/>';
    art += '<rect x="' + (w - bs + 1.4) + '" y="' + (r1 + d + 2) + '" width="' + (bs - d - 2.2) + '" height="' + (r2 - r1 - 2 * d - 4) + '" fill="#232925"/>';
    art += '<line x1="' + (w - d - 3.2) + '" y1="' + (r1 + d + 7) + '" x2="' + (w - d - 3.2) + '" y2="' + (r2 - d - 7) + '" stroke="' + G + '" stroke-width="2.4" stroke-linecap="round" ' + glow + '/>';
    // bottom-left plate hatch
    for (let i = 0; i < 5; i++) {
      const x = c + 4 + i * 10;
      art += '<polygon points="' + pts([[x, h - 5], [x + 5.5, h - 5], [x + 13, h - bb + 6], [x + 7.5, h - bb + 6]]) + '" fill="#141916"/>';
    }
    // photo frame + header underline that steps up from it
    if (photo) {
      const pad = 6, px = photo.x - pad, py = photo.y - pad, pw = photo.w + pad * 2, ph = photo.h + pad * 2, pc = 15;
      art += '<polygon points="' + oct(px, py, pw, ph, pc) + '" fill="none" stroke="#7f8a81" stroke-width="1.1" opacity=".9"/>';
      art += '<polygon points="' + oct(px + 2.5, py + 2.5, pw - 5, ph - 5, pc - 1.5) + '" fill="none" stroke="#2c342f" stroke-width="1"/>';
      if (head && type) {
        const brand = box(card, ".vc-brand");
        const uy = type.y + type.h + 6;                       // underline just under the type label
        const xr = type.x + type.w + 2;
        const rise = Math.max(8, py - uy);
        let top = Math.round(w * 0.63);                      // where the diagonal meets the underline
        if (brand) top = Math.max(top, brand.x + brand.w + 44 + rise);
        top = Math.min(top, type.x - 18);
        const xj = top - rise;                               // where it leaves the photo frame
        art += '<polyline points="' + pts([[xj, py], [top, uy], [xr, uy]]) + '" fill="none" stroke="#9fdc45" stroke-width="1.8" stroke-linejoin="round"/>';
        for (let i = 0; i < 3; i++) {
          const hx = top - 16 - i * 10, t = uy - 13, bt2 = uy + 3;
          art += '<polygon points="' + pts([[hx + 8, t], [hx + 13, t], [hx + 5, bt2], [hx, bt2]]) + '" fill="#97d940" opacity="' + (0.95 - i * 0.16) + '"/>';
        }
      }
    }

    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    svg.setAttribute("width", w);
    svg.setAttribute("height", h);
    svg.innerHTML =
      '<defs>' +
        '<linearGradient id="vcm' + id + '" x1="0" y1="0" x2="0.25" y2="1">' +
          '<stop offset="0" stop-color="#7a847c"/><stop offset=".08" stop-color="#535c55"/><stop offset=".5" stop-color="#3a423c"/><stop offset=".92" stop-color="#4f5851"/><stop offset="1" stop-color="#6c766e"/>' +
        '</linearGradient>' +
        '<linearGradient id="vcb' + id + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#101712"/><stop offset=".6" stop-color="#0b110d"/><stop offset="1" stop-color="#0e1510"/>' +
        '</linearGradient>' +
        '<radialGradient id="vcr' + id + '" cx=".5" cy="0" r=".7"><stop offset="0" stop-color="#2f4d18" stop-opacity=".35"/><stop offset="1" stop-color="#2f4d18" stop-opacity="0"/></radialGradient>' +
        '<filter id="vcg' + id + '" filterUnits="userSpaceOnUse" x="-30" y="-30" width="' + (w + 60) + '" height="' + (h + 60) + '"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
        '<filter id="vcs' + id + '" filterUnits="userSpaceOnUse" x="-30" y="-30" width="' + (w + 60) + '" height="' + (h + 70) + '"><feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000" flood-opacity=".6"/></filter>' +
      '</defs>' +
      '<polygon points="' + outer + '" fill="url(#vcm' + id + ')" filter="url(#vcs' + id + ')"/>' +
      '<polygon points="' + outer + '" fill="none" stroke="#b7c0b8" stroke-opacity=".75" stroke-width="1.1"/>' +
      '<polygon points="' + inner + '" fill="#050806"/>' +
      '<polygon points="' + inner + '" fill="url(#vcb' + id + ')" transform="translate(0 0)"/>' +
      '<polygon points="' + inner + '" fill="url(#vcr' + id + ')"/>' +
      '<polygon points="' + inner + '" fill="none" stroke="#a9b2aa" stroke-opacity=".7" stroke-width="1.1"/>' +
      '<polygon points="' + rail + '" fill="none" stroke="#28302b" stroke-width="1"/>' +
      art;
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
      const inner = el("span", "vc-btn-in");
      inner.append(icon(ic), el("span", "", text));
      b.append(inner);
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
