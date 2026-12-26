/* Animate only the visual presentation; leave the live totals and their producers intact. */
(() => {
  "use strict";
  const selector = "#home-project-count, #home-gallery-photo-count, #post-count, .ab-counts i[data-count], .sss-home-counts strong, .ph-stats dd";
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
  const observer = new IntersectionObserver(records => {
    for (const record of records) {
      const state = entries.get(record.target);
      if (!state) continue;
      state.visible = record.isIntersecting && record.intersectionRatio > 0;
      if (state.visible) start(state);
      else if (state.running) finish(state, false);
    }
  }, { threshold: 0.15 });

  function finish(state, glow) {
    cancelAnimationFrame(state.frame);
    state.node.removeAttribute(attr);
    state.changes.disconnect();
    observer.unobserve(state.node);
    entries.delete(state.node);
    if (glow && !motion.matches && state.node.animate) {
      state.node.animate([
        { textShadow: "0 0 10px rgba(164,228,76,.7)" },
        { textShadow: "none" }
      ], { duration: 420, easing: "ease-out" });
    }
    if (!entries.size) {
      observer.disconnect();
      motion.removeEventListener?.("change", onMotion);
    }
  }

  function start(state) {
    if (state.running || !state.visible || motion.matches) return;
    const target = read(state.node);
    if (target === null) return; // Ignore unloaded placeholders and error states.
    if (target === 0) return finish(state, false);
    state.running = true;
    state.target = target;
    state.node.setAttribute(attr, format.format(0));
    const beginning = performance.now();
    const tick = now => {
      const progress = Math.min(1, Math.max(0, (now - beginning) / 900));
      if (progress >= 1 || document.hidden) return finish(state, progress >= 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = format.format(Math.floor(state.target * eased));
      if (state.node.getAttribute(attr) !== current) state.node.setAttribute(attr, current);
      state.frame = requestAnimationFrame(tick);
    };
    state.frame = requestAnimationFrame(tick);
  }

  function onMotion(event) {
    if (event.matches) for (const state of entries.values()) finish(state, false);
  }
  motion.addEventListener?.("change", onMotion);

  // A header total may wrap its number in <strong>. Animate one leaf only.
  const nodes = new Set(Array.from(document.querySelectorAll(selector), node =>
    node.matches('.ph-stats dd') ? (node.querySelector('strong') || node) : node));
  for (const node of nodes) {
    const state = { node, visible: false, running: false, frame: 0, target: 0 };
    state.changes = new MutationObserver(() => {
      if (state.running) {
        const target = read(node);
        if (target === null || target === 0) finish(state, false);
        else state.target = target;
      } else start(state);
    });
    state.changes.observe(node, { childList: true, characterData: true, subtree: true });
    entries.set(node, state);
    observer.observe(node);
  }
  if (!entries.size) {
    observer.disconnect();
    motion.removeEventListener?.("change", onMotion);
  }
})();
