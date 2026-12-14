/* SSS Robotics archive-only navigation. Extracted from the existing assistant's article route. */
(function () {
  "use strict";
  if (!/^\/(?:en\/)?archive\/(?!index\.html(?:\/|$))[^/]+(?:\/index\.html|\/)?$/.test(window.location.pathname)) return;
  if (window.__SSS_ROBOTICS_ASSISTANT_LOADED__) return;
  window.__SSS_ROBOTICS_ASSISTANT_LOADED__ = true;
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
          background:#141b14; color:#a3e635;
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
        @media(prefers-reduced-motion:reduce) {
          #sss-archive-back-to-top {transition:none}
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
      let pending = false, previousVisible = null;
      const sync = () => {
        pending = false;
        const visible = window.scrollY > Math.min(400, window.innerHeight * 0.65);
        if (visible === previousVisible) return;
        previousVisible = visible;
        button.classList.toggle("is-visible", visible);
        button.tabIndex = visible ? 0 : -1;
      };
      const schedule = () => {
        if (!pending && !document.hidden) {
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
      document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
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
