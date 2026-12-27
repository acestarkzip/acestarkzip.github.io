(() => {
  "use strict";
  // Observe the individual animated elements, not their often very tall sections.
  // The approved animation keyframes and visible-state styles remain unchanged.
  if (!("IntersectionObserver" in window)) return;
  const selector = [
    ".archive-cta", ".sss-method-step", ".sss-contact-submit",
    ".sss-academy-launch-link", ".sss-academy-launch-cta",
    ".about-page .ab-buttons a", ".project-section-footer .text-link",
    ".visual-glow", ".orbit-outer", ".orbit-middle"
  ].join(",");
  const visible = new Map();
  let pageActive = true;
  let scrolling = false, scrollTimer = 0;
  const touchMotion = window.matchMedia?.("(max-width: 900px) and (pointer: coarse)");
  // Keep the two featured neon CTAs moving during scroll while they are visible.
  const liveNeonSelector = "#about .sss-community-cta.archive-cta, #community .sss-community-cta.archive-cta";
  const update = element => {
    const pauseForScroll = scrolling && !element.matches(liveNeonSelector);
    element.toggleAttribute("data-sss-perf-paused", !pageActive || document.hidden || pauseForScroll || !visible.get(element));
  };
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!visible.has(entry.target)) continue;
      visible.set(entry.target, entry.isIntersecting && entry.intersectionRatio > 0);
      update(entry.target);
    }
  }, { threshold: [0, 0.001] });
  const observe = element => {
    if (visible.has(element)) return;
    visible.set(element, false);
    update(element);
    observer.observe(element);
  };
  const scan = root => {
    if (root.nodeType === 1 && root.matches(selector)) observe(root);
    root.querySelectorAll?.(selector).forEach(observe);
  };
  scan(document);
  // Neon tube CTAs: switch on once most of the button is visible, and reset
  // after it has fully left the screen so the next visit lights it again.
  const neonTargets = document.querySelectorAll(liveNeonSelector);
  if (neonTargets.length) {
    const neonObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.intersectionRatio >= 0.6) entry.target.dataset.neon = "on";
        else if (!entry.isIntersecting) entry.target.dataset.neon = "off";
      }
    }, { threshold: [0, 0.6] });
    neonTargets.forEach(element => {
      element.dataset.neon = "off";
      neonObserver.observe(element);
    });
  }
  // Runtime-rendered CTA controls inherit the same policy; ignore text-only mutations.
  if ("MutationObserver" in window) {
    new MutationObserver(records => {
      let removed = false;
      for (const record of records) {
        for (const node of record.addedNodes) if (node.nodeType === 1) scan(node);
        for (const node of record.removedNodes) if (node.nodeType === 1) removed = true;
      }
      if (removed) for (const element of visible.keys()) {
        if (!element.isConnected) {
          observer.unobserve(element);
          visible.delete(element);
          element.removeAttribute("data-sss-perf-paused");
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
  }
  const sync = () => visible.forEach((_, element) => update(element));
  // On narrow touch screens, defer decorative paint while a scroll gesture is
  // active, except for the visible featured neon CTAs. Only the first and
  // final events update the observed elements.
  const finishScroll = () => {
    clearTimeout(scrollTimer);
    scrollTimer = 0;
    if (!scrolling) return;
    scrolling = false;
    sync();
  };
  window.addEventListener("scroll", () => {
    if (!touchMotion?.matches || document.hidden || !pageActive) return;
    if (!scrolling) { scrolling = true; sync(); }
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(finishScroll, 160);
  }, { passive: true });
  touchMotion?.addEventListener?.("change", finishScroll);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) finishScroll();
    sync();
  });
  window.addEventListener("pagehide", () => { pageActive = false; finishScroll(); sync(); });
  window.addEventListener("pageshow", () => { pageActive = true; sync(); });
})();
