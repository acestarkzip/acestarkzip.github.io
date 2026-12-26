/* Animate only the visual presentation; leave the live totals and their producers intact. */
(() => {
  "use strict";
  const selector = "#home-project-count, #home-gallery-photo-count, #post-count, .sss-en-archive-heading .post-counter strong, .ab-counts i[data-count], .ph-stats dd";
  if (!("IntersectionObserver" in window) || !("MutationObserver" in window) ||
      !window.matchMedia || !CSS.supports("content", 'attr(data-sss-count-frame) / ""') ||
      !CSS.supports("-webkit-text-fill-color", "transparent")) return;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches) return;

  const locale = document.documentElement.lang || "ko-KR";
  const format = new Intl.NumberFormat(locale);
  const attr = "data-sss-count-frame";
  const flashAttr = "data-sss-count-flash";
  const entries = new Map();
  let arrival = null; // Counters waiting for a header-menu scroll to land on their section.
  const read = node => {
    const value = node.textContent.trim();
    if (!/^\d+(?:,\d{3})*$/.test(value)) return null;
    const n = Number(value.replace(/,/g, ""));
    return Number.isSafeInteger(n) ? n : null;
  };
  /* Single digits keep their original 0.9s curve. Larger totals get twice as long,
     slow down over the last few numbers, then hold on "target - 1" before the glow.
     A single digit beside a larger total takes the longer pace so the row glows together. */
  const HOLD = 567; // How long a "4" rests on 3 in the single-digit curve.
  const SHORT = 900, LONG = 1800;
  function durationFor(node, target) {
    if (target >= 10) return LONG;
    const row = node.closest(".ph-stats, .ab-counts");
    const peers = row ? Array.from(row.querySelectorAll("dd, i[data-count]")) : [];
    return peers.some(peer => read(peer) >= 10) ? LONG : SHORT;
  }
  function valueAt(target, elapsed, duration) {
    if (duration === SHORT) return Math.floor(target * (1 - Math.pow(1 - elapsed / duration, 3)));
    const run = Math.max(0, (duration - elapsed - HOLD) / (duration - HOLD));
    return Math.max(0, target - Math.ceil(Math.pow(target, run) - 1e-6));
  }
  const observer = new IntersectionObserver(records => {
    for (const record of records) {
      const state = entries.get(record.target);
      if (!state) continue;
      state.visible = record.isIntersecting && record.intersectionRatio > 0;
      if (state.visible) start(state);
      else if (state.running) finish(state, false);
    }
  }, { threshold: 0.15 });

  /* One bright flash: near-white digits and a wide halo, fading back to the resting color.
     --sss-count-flash drives the text fill (see the CSS) because the home page sets its
     counter color with !important and text-fill-color itself cannot be animated. */
  const flashes = new WeakMap();
  function flash(node) {
    const halo = "0 0 6px rgba(240,255,214,.95), 0 0 20px rgba(164,228,76,.95), 0 0 44px rgba(164,228,76,.75)";
    const none = "0 0 0 rgba(240,255,214,0), 0 0 0 rgba(164,228,76,0), 0 0 0 rgba(164,228,76,0)";
    const rest = getComputedStyle(node).color;
    node.setAttribute(flashAttr, "");
    const animation = node.animate([
      { "--sss-count-flash": "#f7ffe8", textShadow: halo },
      { "--sss-count-flash": "#f7ffe8", textShadow: halo, offset: .14 },
      { "--sss-count-flash": rest, textShadow: none }
    ], { duration: 1000, easing: "ease-out" });
    flashes.set(node, animation);
    if (animation) animation.onfinish = () => node.removeAttribute(flashAttr);
  }

  function finish(state, glow) {
    cancelAnimationFrame(state.frame);
    state.node.removeAttribute(attr);
    state.changes.disconnect();
    observer.unobserve(state.node);
    entries.delete(state.node);
    if (glow && !motion.matches && state.node.animate) {
      flash(state.node);
    }
  }

  function start(state) {
    if (arrival?.nodes.has(state.node)) return;
    if (state.running || !state.visible || motion.matches) return;
    const target = read(state.node);
    if (target === null) return; // Ignore unloaded placeholders and error states.
    if (target === 0) return finish(state, false);
    state.running = true;
    state.target = target;
    state.duration = durationFor(state.node, target);
    flashes.get(state.node)?.cancel();
    state.node.removeAttribute(flashAttr);
    state.node.setAttribute(attr, format.format(0));
    const beginning = performance.now();
    const tick = now => {
      const elapsed = Math.max(0, now - beginning);
      const done = elapsed >= state.duration;
      if (done || document.hidden) return finish(state, done);
      const current = format.format(valueAt(state.target, elapsed, state.duration));
      if (state.node.getAttribute(attr) !== current) state.node.setAttribute(attr, current);
      state.frame = requestAnimationFrame(tick);
    };
    state.frame = requestAnimationFrame(tick);
  }

  function onMotion(event) {
    if (event.matches) arrival?.cancel();
    if (event.matches) for (const state of entries.values()) finish(state, false);
  }
  motion.addEventListener?.("change", onMotion);

  // A header total may wrap its number in <strong>. Animate one leaf only.
  const nodes = new Set();
  function collect() {
    for (const match of document.querySelectorAll(selector)) {
      const node = match.matches('.ph-stats dd') ? (match.querySelector('strong') || match) : match;
      if (!nodes.has(node)) { nodes.add(node); watch(node); }
    }
  }
  function watch(node) {
    const state = { node, visible: false, running: false, frame: 0, target: 0, duration: SHORT };
    state.changes = new MutationObserver(() => {
      if (state.running) {
        const target = read(node);
        if (target === null || target === 0) finish(state, false);
        else {
          state.target = target;
          state.duration = Math.max(state.duration, durationFor(node, target));
        }
      } else start(state);
    });
    state.changes.observe(node, { childList: true, characterData: true, subtree: true });
    entries.set(node, state);
    observer.observe(node);
  }

  /* Header menu: once the scroll has settled on the chosen section, count up again there.
     Counters of that section hold still on the way so they play once, on arrival. */
  function replayOnArrival(hash) {
    arrival?.cancel();
    collect();
    let section = null;
    try { section = document.getElementById(decodeURIComponent(hash.slice(1))); } catch (_) {}
    // #archive is an empty anchor placed right before its section.
    if (section && !section.childElementCount) section = section.nextElementSibling;
    const found = section ? Array.from(nodes).filter(node => section.contains(node)) : [];
    if (!found.length) return;
    const inputs = ["wheel", "touchstart", "keydown"];
    const began = performance.now();
    let frame = 0, lastY = window.scrollY, movedAt = began;
    const release = () => {
      cancelAnimationFrame(frame);
      inputs.forEach(type => removeEventListener(type, cancel, true));
      arrival = null;
    };
    // The visitor took over: let first-time counters run as usual, without a replay.
    const cancel = () => {
      release();
      for (const node of found) if (entries.has(node)) start(entries.get(node));
    };
    const check = now => {
      if (Math.abs(window.scrollY - lastY) >= 1) { lastY = window.scrollY; movedAt = now; }
      if (now - began < 400 || now - movedAt < 150) { frame = requestAnimationFrame(check); return; }
      release();
      for (const node of found) {
        const state = entries.get(node);
        if (state) finish(state, false);
        watch(node);
      }
    };
    arrival = { nodes: new Set(found), cancel };
    inputs.forEach(type => addEventListener(type, cancel, { passive: true, capture: true }));
    frame = requestAnimationFrame(check);
  }
  document.addEventListener("click", event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.(".site-header .primary-nav a[href*='#']");
    if (link && link.hash && link.pathname === location.pathname && !motion.matches) replayOnArrival(link.hash);
  }, true);

  if (location.hash) replayOnArrival(location.hash); // Arriving from another page's menu.
  collect();
  // The English archive total is built by a later deferred script.
  document.addEventListener("DOMContentLoaded", collect, { once: true });
})();
