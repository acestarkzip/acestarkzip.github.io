/* Animate only the visual presentation; leave the live totals and their producers intact. */
(() => {
  "use strict";
  const selector = "#home-project-count, #home-gallery-photo-count, #post-count, .ab-counts i[data-count], .ph-stats dd";
  if (!("IntersectionObserver" in window) || !("MutationObserver" in window) ||
      !window.matchMedia || !CSS.supports("content", 'attr(data-sss-count-frame) / ""') ||
      !CSS.supports("-webkit-text-fill-color", "transparent")) return;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches) return;

  const locale = document.documentElement.lang || "ko-KR";
  const format = new Intl.NumberFormat(locale);
  const attr = "data-sss-count-frame";
  const entries = new Map();
  const read = node => {
    const value = node.textContent.trim();
    if (!/^\d+(?:,\d{3})*$/.test(value)) return null;
    const n = Number(value.replace(/,/g, ""));
    return Number.isSafeInteger(n) ? n : null;
  };
  // Count while the number is in the middle half of the screen, where a reader can see it move.
  // Leaving the screen re-arms it, so scrolling back up or down plays it again.
  // Totals inside one .ab-counts block share an anchor: they start together once the whole block is in view.
  const EDGE = 0.25;
  const view = new IntersectionObserver(records => {
    for (const record of records) for (const state of statesAt(record.target)) {
      if (record.isIntersecting) {
        state.pinned = nearPageEdge(record.boundingClientRect);
        start(state);
      } else {
        stop(state, false);
        state.pinned = state.centered = state.done = false;
      }
    }
  });
  const band = new IntersectionObserver(records => {
    for (const record of records) for (const state of statesAt(record.target)) {
      state.centered = record.isIntersecting && record.intersectionRatio >= 0.5;
      start(state);
    }
  }, { rootMargin: `-${EDGE * 100}% 0px`, threshold: 0.5 });
  const group = new IntersectionObserver(records => {
    for (const record of records) {
      const tall = record.rootBounds && record.boundingClientRect.height > record.rootBounds.height * 0.95;
      for (const state of statesAt(record.target)) {
        state.centered = record.isIntersecting && record.intersectionRatio >= (tall ? 0.5 : 0.95);
        start(state);
      }
    }
  }, { rootMargin: "-12% 0px -4% 0px", threshold: [0.5, 0.95] });
  const statesAt = anchor => [...entries.values()].filter(state => state.anchor === anchor);

  // Numbers at the very top or bottom of a page can never scroll into the middle; count them on sight.
  function nearPageEdge(rect) {
    const height = window.innerHeight, middle = rect.top + rect.height / 2 + window.scrollY;
    return middle < height * EDGE || document.documentElement.scrollHeight - middle < height * EDGE;
  }

  function stop(state, glow) {
    if (!state.running) return;
    cancelAnimationFrame(state.frame);
    state.running = false;
    state.done = true;
    state.node.removeAttribute(attr);
    if (glow && !motion.matches && state.node.animate) {
      state.node.animate([
        { textShadow: "0 0 10px rgba(164,228,76,.7)" },
        { textShadow: "none" }
      ], { duration: 420, easing: "ease-out" });
    }
  }

  function start(state) {
    if (state.running || state.done || !(state.centered || state.pinned) || motion.matches) return;
    const target = read(state.node);
    if (!target) return; // Ignore zero, unloaded placeholders and error states.
    state.running = true;
    state.target = target;
    state.node.setAttribute(attr, format.format(0));
    const beginning = performance.now();
    const tick = now => {
      const progress = Math.min(1, Math.max(0, (now - beginning) / 900));
      if (progress >= 1 || document.hidden) return stop(state, progress >= 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = format.format(Math.floor(state.target * eased));
      if (state.node.getAttribute(attr) !== current) state.node.setAttribute(attr, current);
      state.frame = requestAnimationFrame(tick);
    };
    state.frame = requestAnimationFrame(tick);
  }

  motion.addEventListener?.("change", event => {
    if (event.matches) for (const state of entries.values()) stop(state, false);
  });

  // A header total may wrap its number in <strong>. Animate one leaf only.
  const nodes = new Set(Array.from(document.querySelectorAll(selector), node =>
    node.matches('.ph-stats dd') ? (node.querySelector('strong') || node) : node));
  for (const node of nodes) {
    const block = node.closest(".ab-counts");
    const state = { node, anchor: block || node, centered: false, pinned: false, done: false, running: false, frame: 0, target: 0 };
    new MutationObserver(() => {
      if (!state.running) return start(state);
      const target = read(node);
      if (target) state.target = target;
      else stop(state, false);
    }).observe(node, { childList: true, characterData: true, subtree: true });
    entries.set(node, state);
    view.observe(state.anchor);
    (block ? group : band).observe(state.anchor);
  }
})();
