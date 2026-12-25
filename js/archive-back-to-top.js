/* SSS Robotics archive back-to-top — extracted from the existing assistant. */
(function () {
  "use strict";
  // Reading pages need navigation, not the floating inquiry assistant.
  // Match canonical Korean/English article routes, but never archive indexes.
  const archiveArticleRoute = /^\/(?:en\/)?archive\/(?!index\.html(?:\/|$))[^/]+(?:\/index\.html|\/)?$/;
  if (archiveArticleRoute.test(window.location.pathname)) {
    const mountBackToTop = () => {
      const id = "sss-archive-back-to-top";
      if (!document.body || document.getElementById(id)) return;
      const label = /^en/i.test(document.documentElement.lang) ? "Back to top" : "맨 위로 이동";
      const style = document.createElement("style");
      style.id = id + "-style";
      style.textContent = `
        #sss-archive-back-to-top {
          position:fixed; right:calc(24px + env(safe-area-inset-right, 0px));
          bottom:calc(24px + env(safe-area-inset-bottom, 0px));
          z-index:100; width:48px; height:48px; box-sizing:border-box;
          display:grid; place-items:center; padding:0;
          border:1px solid #52673c; border-radius:14px;
          background:#141b14; color:#b4ed48;
          box-shadow:0 6px 20px rgba(0,0,0,.28); cursor:pointer;
          opacity:0; visibility:hidden; pointer-events:none;
          transform:translateY(8px); transition:opacity .18s ease,transform .18s ease,visibility .18s,background .18s,border-color .18s;
          -webkit-tap-highlight-color:transparent; touch-action:manipulation;
        }
        #sss-archive-back-to-top.is-visible {opacity:1;visibility:visible;pointer-events:auto;transform:none}
        #sss-archive-back-to-top svg {display:block;width:22px;height:22px;pointer-events:none}
        /* Keep navigation outside the independently scrolling TOC. */
        body.post-page .article-aside.sss-top-reserved {
          box-sizing:border-box;
          max-height:var(--sss-toc-max-height,calc(100vh - 198px)) !important;
          overflow-y:auto !important; overscroll-behavior-y:contain;
        }
        #sss-archive-back-to-top.is-aside {
          position:fixed; right:var(--sss-top-right,24px);
          bottom:calc(24px + env(safe-area-inset-bottom,0px));
          margin:0; z-index:100;
        }
        @media(hover:hover) {
          #sss-archive-back-to-top:hover {background:#202b19;border-color:#a3e635;transform:translateY(-2px)}
        }
        #sss-archive-back-to-top:active {transform:scale(.95)}
        #sss-archive-back-to-top:focus-visible {outline:2px solid #a3e635;outline-offset:4px}
        @media(max-width:680px) {
          #sss-archive-back-to-top {right:calc(14px + env(safe-area-inset-right, 0px));bottom:calc(14px + env(safe-area-inset-bottom, 0px));width:44px;height:44px;border-radius:12px}
        }
        /* 처음에는 목차만 오른쪽 끝에 있다가, 맨 위로 버튼이 나타나면 옆으로 비켜난다. */
        body #sss-toc-trigger {right:calc(24px + env(safe-area-inset-right, 0px));transition:right .18s ease,background .18s,border-color .18s}
        body.sss-top-visible #sss-toc-trigger {right:calc(84px + env(safe-area-inset-right, 0px))}
        @media(max-width:680px) {
          body #sss-toc-trigger {right:calc(14px + env(safe-area-inset-right, 0px))}
          body.sss-top-visible #sss-toc-trigger {right:calc(66px + env(safe-area-inset-right, 0px))}
        }
        @media(prefers-reduced-motion:reduce) {
          #sss-archive-back-to-top, body #sss-toc-trigger {transition:none}
        }
      `;
      const button = document.createElement("button");
      button.id = id;
      button.type = "button";
      button.setAttribute("aria-label", label);
      button.title = label;
      button.tabIndex = -1;
      button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>';
      document.head.appendChild(style);
      document.body.appendChild(button);
      let reservedAside = null;
      const syncPlacement = () => {
        const aside = document.querySelector(".article-aside");
        const archiveLink = aside && Array.from(aside.querySelectorAll("a[href]")).find(link => {
          const url = new URL(link.href, window.location.href);
          return url.origin === window.location.origin && /^\/(?:en\/)?archive\/(?:index\.html)?$/.test(url.pathname);
        });
        const desktop = window.matchMedia("(min-width: 901px)").matches;
        const docked = !!(desktop && archiveLink && aside.getClientRects().length && window.getComputedStyle(aside).visibility !== "hidden");
        if (reservedAside && (!docked || reservedAside !== aside)) {
          reservedAside.classList.remove("sss-top-reserved");
          reservedAside.style.removeProperty("--sss-toc-max-height");
          reservedAside = null;
        }
        if (button.parentNode !== document.body) document.body.appendChild(button);
        if (docked) {
          const stickyTop = parseFloat(window.getComputedStyle(aside).top);
          const top = Math.max(0, Number.isFinite(stickyTop) ? stickyTop : 110);
          aside.style.setProperty("--sss-toc-max-height", Math.max(80, window.innerHeight - top - 88) + "px");
          aside.classList.add("sss-top-reserved");
          reservedAside = aside;
          const rect = aside.getBoundingClientRect();
          button.style.setProperty("--sss-top-right", Math.max(12, document.documentElement.clientWidth - rect.right) + "px");
        } else {
          button.style.removeProperty("--sss-top-right");
        }
        button.classList.toggle("is-aside", docked);
      };
      let pending = false, lastVisible = null;
      const sync = () => {
        pending = false;
        const visible = window.scrollY > Math.min(400, window.innerHeight * 0.65);
        if (visible === lastVisible) return;
        lastVisible = visible;
        button.classList.toggle("is-visible", visible);
        document.body.classList.toggle("sss-top-visible", visible);
        button.tabIndex = visible ? 0 : -1;
      };
      const schedule = () => {
        if (!pending) {
          pending = true;
          window.requestAnimationFrame(sync);
        }
      };
      button.addEventListener("click", event => {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({top:0,left:0,behavior:reduced ? "instant" : "smooth"});
        if (event.detail === 0) {
          const heading = document.querySelector("main h1, article h1, .article-title, h1");
          if (heading) {
            if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
            heading.focus({preventScroll:true});
          }
        }
      });
      window.addEventListener("scroll", schedule, {passive:true});
      const refresh = () => { syncPlacement(); schedule(); };
      window.addEventListener("resize", refresh, {passive:true});
      window.addEventListener("pageshow", refresh);
      document.addEventListener("sss:archive-toc-ready", refresh);
      syncPlacement();
      sync();
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", mountBackToTop, {once:true});
    } else {
      mountBackToTop();
    }
    return;
  }

})();

/* Wide research-note content (code, terminal commands, comparison tables): visible scroll affordance,
   including in-app browsers (KakaoTalk, Naver, Instagram) that hide native scrollbars. */
(function () {
  "use strict";
  /* SSS horizontal-scroll affordance (shared by the official site archive and the Academy).
     Wide content (code, terminal commands, tables, charts) gets a synced custom indicator, edge fades,
     left/right buttons and a KO/EN hint — only when it actually overflows. No dependencies. */
  function sssHScroll(options) {
    "use strict";
    const { root = document, selector, theme = "dark" } = options;
    if (!selector || typeof ResizeObserver !== "function") return null;
    const doc = document, registry = new Set(), states = new WeakMap();
    const reduce = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
    const TEXT = {
      ko: { hint: "좌우로 밀어서 전체 내용 보기", left: "왼쪽으로 이동", right: "오른쪽으로 이동", region: "가로로 스크롤할 수 있는 내용" },
      en: { hint: "Swipe horizontally to view more", left: "Scroll left", right: "Scroll right", region: "Horizontally scrollable content" }
    };
    const langOf = (el) => (/^en/i.test(el.closest("[lang]")?.getAttribute("lang") || doc.documentElement.lang) ? "en" : "ko");

    if (!doc.getElementById("sss-hs-style")) {
      const style = doc.createElement("style");
      style.id = "sss-hs-style";
      style.textContent = [
        ".sss-hs{position:relative;isolation:isolate;max-width:100%;min-width:0;--hs-accent:#a3e635;--hs-track:rgba(163,230,53,.18);--hs-btn-bg:rgba(10,18,12,.88);--hs-btn-fg:#e9f7dc;--hs-btn-line:rgba(163,230,53,.55);--hs-hint-bg:rgba(10,18,12,.9);--hs-hint-fg:#dff5c8}",
        "html[data-theme=light] .sss-hs,.sss-hs[data-hs-theme=light]{--hs-accent:#3f6212;--hs-track:rgba(63,98,18,.18);--hs-btn-bg:rgba(255,255,255,.94);--hs-btn-fg:#1d2b12;--hs-btn-line:rgba(63,98,18,.5);--hs-hint-bg:rgba(255,255,255,.95);--hs-hint-fg:#253a12}",
        ".sss-hs>.sss-hs-viewport{position:relative;z-index:1!important;scroll-behavior:auto!important;scrollbar-width:none;-ms-overflow-style:none;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}",
        ".sss-hs>.sss-hs-viewport::-webkit-scrollbar{display:none;height:0}",
        ".sss-hs>.sss-hs-viewport:focus-visible{outline:2px solid var(--hs-accent);outline-offset:-2px}",
        ".sss-hs.is-overflow[data-hs-pad]>.sss-hs-viewport{padding-bottom:calc(var(--hs-pad-bottom,0px) + 14px)!important}",
        ".sss-hs-ui{display:none}.sss-hs.is-overflow>.sss-hs-ui{display:block}",
        ".sss-hs-fade{position:absolute;top:0;bottom:0;width:36px;pointer-events:none;opacity:0;transition:opacity .2s ease;z-index:2!important}",
        ".sss-hs-fade.is-left{left:0;border-radius:inherit;background:linear-gradient(90deg,var(--hs-fade,rgba(5,8,6,.92)),transparent)}",
        ".sss-hs-fade.is-right{right:0;background:linear-gradient(270deg,var(--hs-fade,rgba(5,8,6,.92)),transparent)}",
        ".sss-hs.can-left .sss-hs-fade.is-left,.sss-hs.can-right .sss-hs-fade.is-right{opacity:1}",
        ".sss-hs-btn{position:absolute;top:calc(min(50%,140px) - 7px);z-index:3;display:grid;place-items:center;width:36px;height:36px;min-width:36px;min-height:36px;margin:-18px 0 0;transform:none!important;box-shadow:none;padding:0;border:1px solid var(--hs-btn-line);border-radius:50%;background:var(--hs-btn-bg);color:var(--hs-btn-fg);font:600 18px/1 system-ui,sans-serif;cursor:pointer;opacity:0;visibility:hidden;transition:opacity .2s ease,visibility .2s;touch-action:manipulation;-webkit-tap-highlight-color:transparent;z-index:3!important}",
        ".sss-hs-btn::before{content:'';position:absolute;inset:-4px}",
        ".sss-hs-btn.is-left{left:6px}.sss-hs-btn.is-right{right:6px}",
        ".sss-hs.can-left .sss-hs-btn.is-left,.sss-hs.can-right .sss-hs-btn.is-right{opacity:1;visibility:visible}",
        ".sss-hs-btn:focus-visible{outline:2px solid var(--hs-accent);outline-offset:2px}",
        ".sss-hs-track{position:absolute;left:50px;right:50px;bottom:4px;height:4px;z-index:3;border-radius:4px;background:var(--hs-track);cursor:pointer;touch-action:none}",
        ".sss-hs-track::before{content:'';position:absolute;left:0;right:0;top:-8px;bottom:-6px}",
        ".sss-hs-thumb{position:absolute;left:0;top:0;bottom:0;min-width:24px;border-radius:4px;background:var(--hs-accent);will-change:transform}",
        ".sss-hs-hint{position:absolute;top:8px;right:8px;z-index:3;margin:0;padding:4px 9px;border:1px solid var(--hs-btn-line);border-radius:999px;background:var(--hs-hint-bg);color:var(--hs-hint-fg);font:600 11.5px/1.4 system-ui,-apple-system,'Segoe UI',sans-serif;letter-spacing:0;white-space:nowrap;pointer-events:none;transition:opacity .3s ease}",
        ".sss-hs.was-scrolled .sss-hs-hint{opacity:0}",
        "@media (prefers-reduced-motion:reduce){.sss-hs-fade,.sss-hs-btn,.sss-hs-hint{transition:none}}",
        "@media print{.sss-hs-ui{display:none!important}}"
      ].join("\n");
      doc.head.appendChild(style);
    }

    const opaqueBackground = (el) => {
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const c = getComputedStyle(n).backgroundColor;
        const m = c && c.match(/rgba?\(([^)]+)\)/);
        if (m) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); if (p.length < 4 || p[3] > 0.5) return "rgba(" + p[0] + "," + p[1] + "," + p[2] + ",.94)"; }
      }
      return theme === "light" ? "rgba(255,255,255,.94)" : "rgba(5,8,6,.92)";
    };
    const isScroller = (el) => /^(auto|scroll)$/.test(getComputedStyle(el).overflowX);

    let frameQueued = false;
    const dirty = new Set();
    const schedule = (wrap) => { dirty.add(wrap); if (!frameQueued) { frameQueued = true; requestAnimationFrame(flush); } };
    function flush() { frameQueued = false; for (const w of dirty) update(w); dirty.clear(); }

    function update(wrap) {
      const s = states.get(wrap); if (!s) return;
      if (!wrap.isConnected) { release(wrap); return; }
      const vp = s.vp, lang = langOf(wrap);
      if (lang !== s.lang) { s.lang = lang; const t = TEXT[lang]; s.hint.textContent = t.hint; s.prev.setAttribute("aria-label", t.left); s.next.setAttribute("aria-label", t.right); if (s.labelled) vp.setAttribute("aria-label", t.region); }
      const max = vp.scrollWidth - vp.clientWidth, over = max > 2;
      if (over !== s.over) {
        s.over = over;
        wrap.classList.toggle("is-overflow", over);
        if (over) { s.fadeColor = s.fadeColor || opaqueBackground(vp); wrap.style.setProperty("--hs-fade", s.fadeColor); if (!vp.hasAttribute("tabindex")) { vp.tabIndex = 0; s.addedTab = true; } }
        else if (s.addedTab) { vp.removeAttribute("tabindex"); s.addedTab = false; }
        s.hint.setAttribute("aria-hidden", String(!over));
      }
      if (!over) { wrap.classList.remove("can-left", "can-right"); return; }
      const x = Math.min(Math.max(vp.scrollLeft, 0), max);
      wrap.classList.toggle("can-left", x > 1);
      wrap.classList.toggle("can-right", x < max - 1);
      if (x > 1) wrap.classList.add("was-scrolled");
      const tw = s.track.clientWidth, thumbW = Math.max(24, Math.round(tw * vp.clientWidth / vp.scrollWidth));
      s.thumb.style.width = thumbW + "px";
      s.thumb.style.transform = "translateX(" + Math.round((tw - thumbW) * (x / max)) + "px)";
      s.prev.disabled = x <= 1; s.next.disabled = x >= max - 1;
    }

    function release(wrap) {
      const s = states.get(wrap); if (!s) return;
      s.ro.disconnect(); registry.delete(wrap); states.delete(wrap);
    }

    function enhance(el) {
      if (el.closest(".sss-hs") || el.closest("[data-hs-skip]")) return;
      const own = isScroller(el);
      const wrap = doc.createElement("div"); wrap.className = "sss-hs"; if (theme === "light") wrap.dataset.hsTheme = "light";
      let vp = el;
      const cs = getComputedStyle(el);
      wrap.style.margin = cs.marginTop + " " + cs.marginRight + " " + cs.marginBottom + " " + cs.marginLeft;
      if (cs.borderRadius && cs.borderRadius !== "0px") wrap.style.borderRadius = cs.borderRadius;
      el.parentNode.insertBefore(wrap, el);
      if (own) { wrap.appendChild(el); el.style.margin = "0"; }
      else { vp = doc.createElement("div"); vp.style.overflowX = "auto"; vp.style.maxWidth = "100%"; vp.appendChild(el); el.style.margin = "0"; wrap.appendChild(vp); }
      vp.classList.add("sss-hs-viewport");
      /* Room for the indicator: reuse existing bottom padding (code blocks) so nothing moves; add it only when missing. */
      const pb = parseFloat(getComputedStyle(vp).paddingBottom) || 0;
      if (pb < 12) { vp.style.setProperty("--hs-pad-bottom", pb + "px"); wrap.dataset.hsPad = "1"; }
      const ui = doc.createElement("div"); ui.className = "sss-hs-ui";
      const mk = (tag, cls, txt) => { const n = doc.createElement(tag); n.className = cls; if (txt) n.textContent = txt; return n; };
      const fl = mk("span", "sss-hs-fade is-left"), fr = mk("span", "sss-hs-fade is-right");
      fl.setAttribute("aria-hidden", "true"); fr.setAttribute("aria-hidden", "true");
      const prev = mk("button", "sss-hs-btn is-left", "\u2039"), next = mk("button", "sss-hs-btn is-right", "\u203A");
      prev.type = next.type = "button";
      const track = mk("div", "sss-hs-track"), thumb = mk("div", "sss-hs-thumb");
      track.setAttribute("aria-hidden", "true"); track.appendChild(thumb);
      const hint = mk("p", "sss-hs-hint");
      ui.append(fl, fr, prev, next, track, hint);
      wrap.appendChild(ui);
      const labelled = !vp.hasAttribute("aria-label") && !vp.hasAttribute("aria-labelledby");
      if (labelled && vp !== el) vp.setAttribute("role", "region");
      const s = { vp, el, ui, prev, next, track, thumb, hint, over: null, lang: null, labelled: labelled && vp !== el, ro: null, addedTab: false, fadeColor: null };
      states.set(wrap, s); registry.add(wrap);
      /* Own short animation for the arrows (native smooth scrolling cannot be reliably interrupted in every engine);
         direct positioning (track, drag, keys) always cancels it. */
      let anim = 0;
      const jump = (x) => { if (anim) { cancelAnimationFrame(anim); anim = 0; } vp.scrollLeft = x; };
      const step = (dir) => {
        const from = vp.scrollLeft, max = vp.scrollWidth - vp.clientWidth;
        const to = Math.min(max, Math.max(0, from + dir * Math.max(80, vp.clientWidth * 0.8)));
        if (reduce.matches) { jump(to); return; }
        if (anim) cancelAnimationFrame(anim);
        const t0 = performance.now(), dur = 240;
        const tick = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); vp.scrollLeft = from + (to - from) * e; anim = k < 1 ? requestAnimationFrame(tick) : 0; };
        anim = requestAnimationFrame(tick);
      };
      prev.addEventListener("click", () => step(-1));
      next.addEventListener("click", () => step(1));
      vp.addEventListener("scroll", () => schedule(wrap), { passive: true });
      vp.addEventListener("keydown", (e) => {
        if (e.target !== vp || !s.over || e.altKey || e.ctrlKey || e.metaKey) return;
        const k = e.key, max = vp.scrollWidth - vp.clientWidth;
        if (k === "ArrowLeft" || k === "ArrowRight") { e.preventDefault(); jump(vp.scrollLeft + (k === "ArrowLeft" ? -1 : 1) * 48); }
        else if (k === "Home" || k === "End") { e.preventDefault(); jump(k === "Home" ? 0 : max); }
      });
      /* Custom indicator: drag the thumb or tap the track; both drive the real scroll position.
         Pointer events first; legacy mouse events and a bare click (some engines/inputs deliver only these) as fallbacks. */
      let drag = null, lastDown = 0, lastPointer = 0;
      const begin = (x, target) => {
        lastDown = Date.now();
        const max = vp.scrollWidth - vp.clientWidth, tw = track.clientWidth, thW = thumb.offsetWidth;
        if (target !== thumb) { const r = track.getBoundingClientRect(); jump(max * Math.min(1, Math.max(0, (x - r.left - thW / 2) / Math.max(1, tw - thW)))); }
        drag = { id: null, x, start: vp.scrollLeft, k: max / Math.max(1, tw - thW) };
      };
      const moveTo = (x) => { if (drag) jump(drag.start + (x - drag.x) * drag.k); };
      track.addEventListener("pointerdown", (e) => {
        if (e.button !== undefined && e.button > 0) return;
        lastPointer = Date.now(); e.preventDefault(); begin(e.clientX, e.target); drag.id = e.pointerId;
        try { track.setPointerCapture(e.pointerId); } catch {}
      });
      track.addEventListener("pointermove", (e) => { if (drag && drag.id === e.pointerId) moveTo(e.clientX); });
      const end = (e) => { if (drag && drag.id === e.pointerId) drag = null; };
      track.addEventListener("pointerup", end); track.addEventListener("pointercancel", end);
      track.addEventListener("mousedown", (e) => {
        if (e.button > 0 || Date.now() - lastPointer < 400) return; // already handled as a pointer event
        e.preventDefault(); begin(e.clientX, e.target);
        const mm = (ev) => moveTo(ev.clientX), mu = () => { drag = null; doc.removeEventListener("mousemove", mm); doc.removeEventListener("mouseup", mu); };
        doc.addEventListener("mousemove", mm); doc.addEventListener("mouseup", mu);
      });
      track.addEventListener("click", (e) => { if (Date.now() - lastDown < 800) return; begin(e.clientX, e.target); drag = null; });
      s.ro = new ResizeObserver(() => schedule(wrap));
      s.ro.observe(vp); if (el !== vp) s.ro.observe(el);
      /* Content can reflow inside an unchanged box (table layout, web-font swap): watch the inner block too. */
      if (vp.firstElementChild && vp.firstElementChild !== el) s.ro.observe(vp.firstElementChild);
      update(wrap);
    }

    function scan(scope) {
      const base = scope && scope.querySelectorAll ? scope : root;
      if (base.matches && base.matches(selector)) enhance(base);
      base.querySelectorAll(selector).forEach(enhance);
    }
    scan(root);
    const recheck = () => registry.forEach(schedule);
    window.addEventListener("load", recheck, { once: true });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(recheck, () => {});
    /* Single-page views re-render content: enhance new nodes, release removed ones (no observer leaks). */
    let pending = false;
    const mo = new MutationObserver((records) => {
      let removed = false;
      for (const r of records) if (r.removedNodes.length) removed = true;
      if (removed) for (const w of [...registry]) if (!w.isConnected) release(w);
      if (pending) return; pending = true;
      requestAnimationFrame(() => { pending = false; scan(root); });
    });
    mo.observe(root === document ? doc.body : root, { childList: true, subtree: true });
    const langMo = new MutationObserver(() => registry.forEach((w) => { const s = states.get(w); if (s) { s.fadeColor = null; s.over = null; } schedule(w); }));
    langMo.observe(doc.documentElement, { attributes: true, attributeFilter: ["lang", "data-theme"] });
    return { refresh: () => registry.forEach(schedule), size: () => registry.size, stop: () => { mo.disconnect(); langMo.disconnect(); [...registry].forEach(release); } };
  }
  const start = () => {
    const root = document.querySelector("main") || document.body;
    if (root) sssHScroll({ root, selector: ".markdown-body pre, .en-markdown pre, .markdown-body table, .en-markdown table, .table-wrap" });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true }); else start();
})();
