/* Animate only the visual presentation; leave the live totals and their producers intact. */
(() => {
  "use strict";
  const selector = "#home-project-count, #home-gallery-photo-count, #post-count, .sss-en-archive-heading .post-counter strong, .ab-counts [data-count], .ph-stats dd";
  // Side notes next to a home total, e.g. "사진 264 · 영상 26". Their numbers count along with it.
  const notes = "#home-project-mix, #home-gallery-media-mix, #home-archive-mix";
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
    const row = node.closest(".ph-stats, .ab-counts, .post-counter");
    const peers = row ? Array.from(row.querySelectorAll("dd, [data-count], strong, .sss-count-part")) : [];
    return peers.some(peer => read(peer) >= 10) ? LONG : SHORT;
  }
  function valueAt(target, elapsed, duration) {
    if (duration === SHORT) return Math.floor(target * (1 - Math.pow(1 - elapsed / duration, 3)));
    const run = Math.max(0, (duration - elapsed - HOLD) / (duration - HOLD));
    return Math.max(0, target - Math.ceil(Math.pow(target, run) - 1e-6));
  }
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
        clearFlash(state.node);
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

  /* One bright flash: near-white digits and a wide halo, fading back to the resting color.
     --sss-count-flash drives the text fill (see the CSS) because the home page sets its
     counter color with !important and text-fill-color itself cannot be animated. */
  const flashes = new WeakMap();
  function clearFlash(node) {
    flashes.get(node)?.cancel();
    flashes.delete(node);
    node.removeAttribute(flashAttr);
  }
  function flash(node) {
    const style = getComputedStyle(node), rest = style.color;
    // Small side numbers get a tighter halo so they stay readable while they flash.
    const scale = Math.min(1, Math.max(.4, parseFloat(style.fontSize) / 40 || 1));
    const blur = size => `0 0 ${(size * scale).toFixed(1)}px`;
    const halo = `${blur(6)} rgba(240,255,214,.95), ${blur(20)} rgba(164,228,76,.95), ${blur(44)} rgba(164,228,76,.75)`;
    const none = "0 0 0 rgba(240,255,214,0), 0 0 0 rgba(164,228,76,0), 0 0 0 rgba(164,228,76,0)";
    node.setAttribute(flashAttr, "");
    const animation = node.animate([
      { "--sss-count-flash": "#f7ffe8", textShadow: halo },
      { "--sss-count-flash": "#f7ffe8", textShadow: halo, offset: .14 },
      { "--sss-count-flash": rest, textShadow: none }
    ], { duration: 1000, easing: "ease-out" });
    flashes.set(node, animation);
    if (animation) animation.onfinish = () => {
      if (flashes.get(node) === animation) clearFlash(node);
    };
  }

  function stop(state, glow) {
    if (!state.running) return;
    cancelAnimationFrame(state.frame);
    state.running = false;
    state.done = true;
    state.node.removeAttribute(attr);
    if (glow && !motion.matches && state.node.animate) flash(state.node);
  }

  function start(state) {
    if (arrival?.nodes.has(state.node)) return;
    if (state.running || state.done || !(state.centered || state.pinned) || motion.matches || document.hidden) return;
    const target = read(state.node);
    if (!target) return; // Ignore zero, unloaded placeholders and error states.
    state.running = true;
    state.target = target;
    state.duration = durationFor(state.node, target);
    clearFlash(state.node);
    state.node.setAttribute(attr, format.format(0));
    // A number that joins its total halfway keeps the same clock, so both flash together.
    const lead = entries.get(state.anchor);
    const beginning = state.beginning = lead && lead !== state && lead.running ? lead.beginning : performance.now();
    if (lead?.running) state.duration = Math.max(state.duration, lead.duration);
    const tick = now => {
      const elapsed = Math.max(0, now - beginning);
      const done = elapsed >= state.duration;
      if (done || document.hidden) return stop(state, done);
      const current = format.format(valueAt(state.target, elapsed, state.duration));
      if (state.node.getAttribute(attr) !== current) state.node.setAttribute(attr, current);
      state.frame = requestAnimationFrame(tick);
    };
    state.frame = requestAnimationFrame(tick);
  }

  const stopDecoration = () => {
    arrival?.cancel();
    for (const state of entries.values()) {
      stop(state, false);
      clearFlash(state.node);
    }
  };
  motion.addEventListener?.("change", event => {
    if (event.matches) stopDecoration();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopDecoration();
  });
  window.addEventListener("pagehide", stopDecoration);

  // A header total may wrap its number in <strong>. Animate one leaf only.
  function collect() {
    for (const match of document.querySelectorAll(selector)) {
      const node = match.matches('.ph-stats dd') ? (match.querySelector('strong') || match) : match;
      if (!entries.has(node)) watch(node);
    }
    for (const note of document.querySelectorAll(notes)) {
      const total = note.closest(".post-counter")?.querySelector("strong");
      if (!total || !entries.has(total) || watched.has(note)) continue;
      watched.add(note);
      split(note, total);
      // The live totals rewrite the whole note as text, so wrap its numbers again.
      new MutationObserver(() => split(note, total)).observe(note, { childList: true, characterData: true, subtree: true });
    }
  }
  const watched = new WeakSet();
  function split(note, total) {
    for (const node of entries.keys()) if (node !== total && !node.isConnected) entries.delete(node);
    const texts = Array.from(note.childNodes).filter(child => child.nodeType === 3 && /\d/.test(child.data));
    for (const text of texts) {
      const pieces = text.data.split(/(\d+(?:,\d{3})*)/).filter(Boolean).map(piece => {
        if (!/^\d/.test(piece)) return document.createTextNode(piece);
        // <data> carries no styles, unlike the span rules of the counter.
        const part = document.createElement("data");
        part.className = "sss-count-part";
        part.value = piece.replace(/,/g, "");
        part.textContent = piece;
        return part;
      });
      text.replaceWith(...pieces);
      for (const part of pieces) if (part.nodeType === 1) watch(part, total);
    }
  }
  function watch(node, total = null) {
    const block = node.closest(".ab-counts");
    const state = { node, anchor: block || total || node, centered: false, pinned: false, done: false, running: false, frame: 0, target: 0, duration: SHORT };
    new MutationObserver(() => {
      if (!state.running) return start(state);
      const target = read(node);
      if (target) {
        state.target = target;
        state.duration = Math.max(state.duration, durationFor(node, target));
      } else stop(state, false);
    }).observe(node, { childList: true, characterData: true, subtree: true });
    entries.set(node, state);
    if (total) { // The total is already observed: follow it from wherever it is now.
      const { centered, pinned, done } = entries.get(total);
      Object.assign(state, { centered, pinned, done });
      return start(state);
    }
    view.observe(state.anchor);
    (block ? group : band).observe(state.anchor);
  }

  /* Header menu and assistant menu: once the scroll has settled on the chosen section, count up again there.
     Counters of that section hold still on the way so they play once, on arrival. */
  function replayOnArrival(hash) {
    arrival?.cancel();
    collect();
    let section = null;
    try { section = document.getElementById(decodeURIComponent(hash.slice(1))); } catch (_) {}
    // #archive is an empty anchor placed right before its section.
    if (section && !section.childElementCount) section = section.nextElementSibling;
    const found = section ? Array.from(entries.keys()).filter(node => section.contains(node)) : [];
    if (!found.length) return;
    const inputs = ["wheel", "touchstart", "keydown"];
    const began = performance.now();
    const startY = window.scrollY;
    let frame = 0, lastY = startY, movedAt = began;
    const release = () => {
      cancelAnimationFrame(frame);
      inputs.forEach(type => removeEventListener(type, cancel, true));
      document.removeEventListener("scrollend", landed);
      arrival = null;
    };
    // The visitor took over: let first-time counters run as usual, without a replay.
    const cancel = () => {
      release();
      for (const node of found) start(entries.get(node));
    };
    const check = now => {
      if (Math.abs(window.scrollY - lastY) >= 1) { lastY = window.scrollY; movedAt = now; }
      if (now - began < 400 || now - movedAt < 150) { frame = requestAnimationFrame(check); return; }
      // On a slow load the jump may come later: wait until the section is really on screen.
      if (!onScreen()) {
        if (now - began > 5000) return cancel();
        frame = requestAnimationFrame(check);
        return;
      }
      play();
    };
    const onScreen = () => {
      const box = section.getBoundingClientRect();
      return box.top <= window.innerHeight / 2 && box.bottom > 0;
    };
    // Browsers that report the end of a scroll start the count at that very moment; others use the pause above.
    const landed = () => { if (window.scrollY !== startY && onScreen()) play(); };
    const play = () => {
      release();
      for (const node of found) {
        const state = entries.get(node), rect = node.getBoundingClientRect();
        stop(state, false);
        state.done = false;
        // Landing puts the heading near the top, outside the middle band: count it anyway.
        if (rect.bottom > 0 && rect.top < window.innerHeight) state.pinned = true;
        start(state);
      }
    };
    document.addEventListener("scrollend", landed);
    arrival = { nodes: new Set(found), cancel };
    inputs.forEach(type => addEventListener(type, cancel, { passive: true, capture: true }));
    frame = requestAnimationFrame(check);
  }
  document.addEventListener("click", event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.(".site-header .primary-nav a[href*='#']");
    if (link && link.hash && link.pathname === location.pathname && !motion.matches) replayOnArrival(link.hash);
  }, true);

  // The assistant scrolls by script after its panel has closed, so it announces the section itself.
  document.addEventListener("sss:section-scroll", event => {
    if (event.detail && !motion.matches) replayOnArrival("#" + event.detail);
  });

  collect();
  // Later deferred scripts build the English archive total, so finish the setup after them.
  document.addEventListener("DOMContentLoaded", () => {
    collect();
    if (location.hash) replayOnArrival(location.hash); // Arriving from another page's menu.
  }, { once: true });
})();
