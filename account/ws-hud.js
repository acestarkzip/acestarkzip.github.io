/* Member dashboard panels: chamfered steel frames in the same family as the homepage vault cards.
   Each panel gets one absolutely positioned SVG, redrawn whenever the panel changes size. */
(() => {
  "use strict";
  const PANELS = [
    [".ws-idcard", { c: 22, glow: true, lights: true, hatch: true }],
    [".ws-stats", { c: 14, tick: true }],
    [".ws-admin", { c: 14, amber: true, tick: true }],
    [".ws-recent", { c: 16, tick: true, hatch: true }],
    [".ws-links", { c: 16, tick: true }],
    ["#memberStatusCard", { c: 14, tick: true }],
    [".ws-links > a", { c: 9 }]
  ];
  const NS = "http://www.w3.org/2000/svg";
  let uid = 0;
  const pts = (list) => list.map((p) => (+p[0]).toFixed(1) + "," + (+p[1]).toFixed(1)).join(" ");
  const oct = (w, h, c, d) => {
    const k = c + d * 0.4142;
    return pts([[k, d], [w - k, d], [w - d, k], [w - d, h - k], [w - k, h - d], [k, h - d], [d, h - k], [d, k]]);
  };

  function draw(el, o) {
    let svg = el.querySelector(":scope > .ws-hud-frame");
    if (!svg) {
      svg = document.createElementNS(NS, "svg");
      svg.setAttribute("class", "ws-hud-frame");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      svg.dataset.uid = String(++uid);
      el.prepend(svg);
      el.classList.add("ws-hud");
    }
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (w < 40 || h < 30) return;
    const amber = o.amber || el.closest(".ws-idcard[data-level=admin]") === el;
    const key = w + "x" + h + (amber ? "a" : "");
    if (svg.dataset.size === key) return;
    svg.dataset.size = key;
    const id = svg.dataset.uid, c = o.c;
    const A = amber ? "#f0c26a" : "#b8f25c";
    let art = "";
    if (o.glow) {
      const l = w * 0.36, r = w * 0.64;
      art += '<polygon points="' + pts([[l, 0], [r, 0], [r - 4, 4], [l + 4, 4]]) + '" fill="#2a312c"/>';
      art += '<line x1="' + (l + 14) + '" y1="2" x2="' + (r - 14) + '" y2="2" stroke="' + A + '" stroke-width="2.4" stroke-linecap="round" filter="url(#hg' + id + ')"/>';
      art += '<line x1="' + (w * 0.44) + '" y1="' + (h - 1.6) + '" x2="' + (w * 0.56) + '" y2="' + (h - 1.6) + '" stroke="' + A + '" stroke-width="2.4" stroke-linecap="round" filter="url(#hg' + id + ')"/>';
    }
    if (o.lights) {
      art += '<line x1="0.6" y1="' + (h * 0.3) + '" x2="0.6" y2="' + (h * 0.52) + '" stroke="' + A + '" stroke-width="2.2" stroke-linecap="round" filter="url(#hg' + id + ')"/>';
      art += '<line x1="' + (w - 0.6) + '" y1="' + (h * 0.34) + '" x2="' + (w - 0.6) + '" y2="' + (h * 0.56) + '" stroke="' + A + '" stroke-width="2.2" stroke-linecap="round" filter="url(#hg' + id + ')"/>';
    }
    if (o.tick) {
      // short glowing tick along the top edge, right after the top-left chamfer
      art += '<line x1="' + (c + 6) + '" y1="0.8" x2="' + (c + 46) + '" y2="0.8" stroke="' + A + '" stroke-width="2" stroke-linecap="round" filter="url(#hg' + id + ')"/>';
    }
    if (o.hatch) {
      for (let i = 0; i < 4; i++) {
        const x = w - c - 52 + i * 9;
        art += '<polygon points="' + pts([[x, h - 4], [x + 4.5, h - 4], [x + 10, h - 11], [x + 5.5, h - 11]]) + '" fill="' + (amber ? "#6b5a34" : "#3d4a3f") + '"/>';
      }
    }
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    svg.setAttribute("width", w);
    svg.setAttribute("height", h);
    svg.innerHTML =
      '<defs>' +
        '<linearGradient id="hr' + id + '" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="' + (amber ? "#b39a62" : "#8e998f") + '"/><stop offset=".45" stop-color="' + (amber ? "#5a4c2c" : "#3b443d") + '"/><stop offset="1" stop-color="' + (amber ? "#8a7647" : "#6c776e") + '"/></linearGradient>' +
        '<linearGradient id="hb' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + (amber ? "#1d190f" : "#121a14") + '"/><stop offset="1" stop-color="' + (amber ? "#14120c" : "#0c120e") + '"/></linearGradient>' +
        '<radialGradient id="hl' + id + '" cx=".15" cy="0" r=".9"><stop offset="0" stop-color="' + (amber ? "#4a3a15" : "#2c4a17") + '" stop-opacity=".45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>' +
        '<filter id="hg' + id + '" filterUnits="userSpaceOnUse" x="-20" y="-20" width="' + (w + 40) + '" height="' + (h + 40) + '"><feGaussianBlur stdDeviation="2.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '</defs>' +
      '<polygon points="' + oct(w, h, c, 0) + '" fill="url(#hr' + id + ')"/>' +
      '<polygon points="' + oct(w, h, c, 1.3) + '" fill="url(#hb' + id + ')"/>' +
      '<polygon points="' + oct(w, h, c, 1.3) + '" fill="url(#hl' + id + ')"/>' +
      '<polygon points="' + oct(w, h, c, 4.5) + '" fill="none" stroke="' + (amber ? "#3a3220" : "#1f2922") + '" stroke-width="1"/>' +
      art;
  }

  const watched = new WeakSet();
  const ro = "ResizeObserver" in window ? new ResizeObserver((entries) => entries.forEach((e) => {
    const o = e.target.__hud;
    if (o) draw(e.target, o);
  })) : null;
  function scan() {
    for (const [sel, o] of PANELS) {
      document.querySelectorAll(".workspace-signed-in " + sel).forEach((el) => {
        if (el.hidden || el.offsetParent === null) return;
        el.__hud = o;
        if (!watched.has(el)) { watched.add(el); if (ro) ro.observe(el); }
        draw(el, o);
      });
    }
  }
  // The dashboard renders after the session check; rescan when the panel content changes.
  // draw() skips unchanged sizes, so the observer does not loop on its own SVG updates.
  function start() {
    const root = document.getElementById("memberPanel");
    if (!root) return;
    scan();
    new MutationObserver(() => requestAnimationFrame(scan)).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "data-level"] });
    window.addEventListener("hashchange", () => requestAnimationFrame(scan));
    window.addEventListener("load", scan);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
