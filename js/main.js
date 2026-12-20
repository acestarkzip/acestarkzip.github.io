(() => {
  "use strict";

  // Public GitHub repository that stores the automatically exported Notion TIL files.
  const REPOSITORY = {
    owner: "acestarkzip",
    name: "acestarkzip.github.io",
    branch: "main",
    directory: "TIL"
  };
  const CACHE_DURATION = 30 * 1000;
  const MAX_HOME_POSTS = 5;
  const IS_ARCHIVE_PAGE = document.body.classList.contains("archive-page");
  const CACHE_KEY = `acestarkzip-blog-posts-v13-dli20-canonical-index-${IS_ARCHIVE_PAGE ? "archive" : "home"}`;

  const list = document.getElementById("post-list");
  const count = document.getElementById("post-count");
  const year = document.getElementById("current-year");
  const progress = document.querySelector(".top-progress");
  const menuButton = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".primary-nav");
  const sortButtons = Array.from(document.querySelectorAll(".sort-button"));
  const searchInput = document.getElementById("post-search");
  const tagFilterList = document.getElementById("tag-filters");
  const tagReset = document.getElementById("tag-reset");
  let selectedTags = new Set();
  let searchQuery = "";
  let searchRenderTimer = 0;
  const searchablePostText = new WeakMap();
  let loadedPosts = [];
  let loadedTotalCount = 0;
  let postsReady = false;
  let currentSort = "newest";
  let archivePage = 1;
  const archivePageSize = 10;
  let archiveSignature = "";
  let homeArchiveActivated = IS_ARCHIVE_PAGE;
  let homeArchiveObserver = null;
  let postsLoadStarted = false;
  // blog.html is generated with all current post anchors. Preserve that server-rendered
  // list until the visitor actually changes search, tag, or sort state.
  let staticArchiveIntact = IS_ARCHIVE_PAGE && Boolean(list && list.querySelector("a.post-item"));

  if (staticArchiveIntact && count) {
    count.textContent = String(list.querySelectorAll("a.post-item").length);
  }

  if (year) year.textContent = String(new Date().getFullYear());

  // Small-screen navigation. Keep accessible labels in the current page language.
  if (menuButton && nav) {
    const isEnglish = document.documentElement.lang.toLowerCase().startsWith("en");
    const menuLabels = isEnglish
      ? { open: "Open menu", close: "Close menu" }
      : { open: "메뉴 열기", close: "메뉴 닫기" };

    menuButton.addEventListener("click", () => {
      const expanded = menuButton.getAttribute("aria-expanded") === "true";
      menuButton.setAttribute("aria-expanded", String(!expanded));
      menuButton.setAttribute("aria-label", expanded ? menuLabels.open : menuLabels.close);
      nav.classList.toggle("is-open", !expanded);
    });
    nav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", (event) => {
        if (event.defaultPrevented || link.closest(".sss-language-pair") || link.classList.contains("language-switch")) return;
        nav.classList.remove("is-open");
        menuButton.setAttribute("aria-expanded", "false");
        menuButton.setAttribute("aria-label", menuLabels.open);
      });
    });
  }

  // Make the gallery-to-archive trip use the same smooth section motion as the reverse trip.
  if (document.body.classList.contains("gallery-page")) {
    document.addEventListener("click", event => {
      const link = event.target.closest?.("a[href]");
      if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const destination = new URL(link.href, location.href);
      const isEnglish = document.documentElement.lang.toLowerCase().startsWith("en");
      const targetPath = isEnglish ? "/en/" : "/";
      const targetHash = isEnglish ? "#library" : "#blog";
      if (destination.origin !== location.origin || destination.pathname !== targetPath || destination.hash !== targetHash) return;
      event.preventDefault();
      try {
        sessionStorage.setItem("sss-gallery-archive-transition-v1", JSON.stringify({ path: targetPath, hash: targetHash, time: Date.now() }));
      } catch (_) {}
      location.assign(targetPath + destination.search);
    });
  }

  // Shared reading-frame scheduler: at most one pending frame per document.
  const readingTasks = new Set();
  let readingFrame = 0;
  const scheduleReadingFrame = () => {
    if (readingFrame) return;
    readingFrame = requestAnimationFrame(() => {
      readingFrame = 0;
      readingTasks.forEach(task => task());
    });
  };
  const registerReadingTask = task => {
    if (!readingTasks.size) {
      window.addEventListener("scroll", scheduleReadingFrame, {passive:true});
      window.addEventListener("resize", scheduleReadingFrame, {passive:true});
      window.addEventListener("pageshow", scheduleReadingFrame);
    }
    readingTasks.add(task);
  };
  // Preserve the existing progress bar design; avoid repeating identical writes.
  if (progress) {
    const isReadingPage = document.body.classList.contains("post-page");
    const isHomePage = ["/", "/index.html", "/en/", "/en/index.html"].includes(location.pathname);
    const useTransformProgress = isReadingPage || isHomePage;
    let previous = -1;
    if (useTransformProgress) {
      progress.style.width = "100%";
      progress.style.transformOrigin = "left center";
      progress.style.transform = "scaleX(0)";
    }
    const updateProgress = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      if (ratio === previous) return;
      previous = ratio;
      if (useTransformProgress) progress.style.transform = "scaleX(" + ratio + ")";
      else progress.style.width = (ratio * 100) + "%";
    };
    registerReadingTask(updateProgress);
    updateProgress();
  }


  // Archive reading standard: preserve the original Notion article DOM and existing
  // heading anchors; add an accessible reading index to older Korean articles.
  // Hand-authored research notes already have their own approved TOC.
  function enhanceArchiveReading() {
    if (!document.body.classList.contains("post-page") ||
        document.body.classList.contains("research-note") ||
        !document.documentElement.lang.toLowerCase().startsWith("ko") ||
        !/^\/archive\/[^/]+\/(?:index\.html)?$/.test(location.pathname)) return;
    const article = document.querySelector(".article-layout > .markdown-body");
    const aside = document.querySelector(".article-layout > .article-aside");
    if (!article || !aside || article.querySelector(".archive-reading-heading")) return;
    const headings = Array.from(article.querySelectorAll("h1,h2,h3")).filter(h =>
      h.textContent.trim() && !h.closest("details, pre, table, .notion-callout, .notion-spacer"));
    if (headings.length < 2) return;
    const make = (tag, className, value) => {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (value) el.textContent = value;
      return el;
    };
    let seq = 0;
    const entries = [];
    const seen = new Set();
    headings.forEach(h => {
      if (!h.id) {
        let id;
        do { id = "archive-section-" + (++seq); } while (document.getElementById(id));
        h.id = id;
      }
      if (seen.has(h.id) || document.getElementById(h.id) !== h) return;
      seen.add(h.id);
      entries.push({heading:h, label:h.textContent.trim().replace(/\s+/g," "), depth:Number(h.tagName.slice(1))});
    });
    if (entries.length < 2) return;
    const minDepth = Math.min(...entries.map(e => e.depth));
    const makeNav = (label) => {
      const nav = make("nav","archive-toc-links");
      nav.setAttribute("aria-label",label);
      entries.forEach(entry => {
        const link = make("a","",entry.label);
        link.href = "#" + encodeURIComponent(entry.heading.id);
        if (entry.depth > minDepth) link.dataset.depth = "1";
        nav.append(link);
      });
      return nav;
    };
    const desktopNav = makeNav("이 글의 목차");
    const mobileNav = makeNav("모바일 목차");
    const mobile = make("details","archive-mobile-toc");
    mobile.append(make("summary","","이 글의 목차"),mobileNav);
    const readingLabel = make("div","archive-reading-heading","본문");
    article.prepend(mobile,readingLabel);
    // Preserve the original archive note and links beneath the new TOC.
    const original = Array.from(aside.childNodes);
    const divider = make("div","aside-rule");
    aside.replaceChildren(make("span","archive-toc-title","ON THIS PAGE"),desktopNav,divider,...original);
    document.body.classList.add("archive-reading-standard");
    const links = Array.from(desktopNav.querySelectorAll("a"));
    const update = () => {
      const header = document.querySelector(".site-header");
      const offset = header && getComputedStyle(header).position === "sticky" ? header.offsetHeight + 40 : 40;
      let active = -1;
      entries.forEach((entry,i) => { if (entry.heading.getBoundingClientRect().top < offset) active = i; });
      links.forEach((link,i) => {
        link.classList.toggle("active",i === active);
        if (i === active) link.setAttribute("aria-current","location");
        else link.removeAttribute("aria-current");
      });
    };
    // Keep legacy behavior if dialog support or initialization is unavailable.
    // The responsive controller owns both TOCs once it mounts successfully.
    registerReadingTask(() => {
      if (!document.body.classList.contains("sss-responsive-toc")) update();
    });
    mobileNav.addEventListener("click",event => {
      if (event.target.closest("a")) mobile.open = false;
    });
    update();
  }
  enhanceArchiveReading();

  // Responsive archive navigation. Keep existing headings, source links and
  // no-script fallbacks; use one independent modal on narrower viewports.
  function mountResponsiveArchiveToc() {
    if (!document.body.classList.contains("post-page") ||
        !/^\/(?:en\/)?archive\/(?!index\.html(?:\/|$))[^/]+(?:\/index\.html|\/)?$/.test(location.pathname) ||
        document.getElementById("sss-toc-trigger")) return;
    const article = document.querySelector(".article-layout > .markdown-body");
    const aside = document.querySelector(".article-layout > .article-aside");
    if (!article || !aside || typeof HTMLDialogElement === "undefined" ||
        typeof HTMLDialogElement.prototype.showModal !== "function") return;
    const english = /^en/i.test(document.documentElement.lang);
    const t = english
      ? {toc:"Contents", title:"On this page", close:"Close contents", archive:"View archive", current:"Current section"}
      : {toc:"목차", title:"이 글의 목차", close:"목차 닫기", archive:"아카이브 전체보기", current:"현재 읽는 위치"};
    const narrow = matchMedia("(max-width: 1439px)");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const make = (tag, cls, value) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (value) el.textContent = value;
      return el;
    };
    const entries = [];
    const seen = new Set();
    const source = aside.querySelector(".rn-toc nav, .archive-toc-links, nav");
    if (source) {
      source.querySelectorAll('a[href^="#"]').forEach(link => {
        let id;
        try { id = decodeURIComponent(link.hash.slice(1)); } catch (_) { return; }
        const heading = document.getElementById(id);
        if (!heading || !article.contains(heading) || seen.has(heading)) return;
        seen.add(heading);
        entries.push({heading, label:link.textContent.trim().replace(/\s+/g," "), depth:link.dataset.depth === "1" ? 1 : 0});
      });
    }
    if (entries.length < 2) {
      entries.length = 0;
      seen.clear();
      let seq = 0;
      const headings = Array.from(article.querySelectorAll("h2,h3")).filter(h =>
        h.textContent.trim() && !h.closest("details,pre,table,.notion-callout"));
      headings.forEach(heading => {
        if (!heading.id) {
          let id;
          do { id = "sss-reading-section-" + (++seq); } while (document.getElementById(id));
          heading.id = id;
        }
        if (seen.has(heading.id) || document.getElementById(heading.id) !== heading) return;
        seen.add(heading.id);
        entries.push({heading, label:heading.textContent.trim().replace(/\s+/g," "), depth:heading.tagName === "H3" ? 1 : 0});
      });
    }
    if (entries.length < 2) return;
    const makeNav = () => {
      const nav = make("nav","sss-toc-links");
      nav.setAttribute("aria-label",t.title);
      entries.forEach(entry => {
        const a = make("a","",entry.label);
        a.href = "#" + encodeURIComponent(entry.heading.id);
        if (entry.depth) a.dataset.depth = "1";
        nav.append(a);
      });
      return nav;
    };
    // English articles previously had an archive-information aside without a TOC.
    if (!source) {
      const heading = make("span","aside-label",t.title);
      aside.prepend(heading,makeNav(),make("div","aside-rule"));
    }
    const style = make("style");
    style.id = "sss-responsive-toc-style";
    style.textContent = [
      "body.sss-responsive-toc .article-layout{grid-template-columns:minmax(0,1fr) minmax(260px,290px);gap:clamp(28px,4vw,64px);align-items:start}",
      "body.sss-responsive-toc .article-aside{min-width:0;scrollbar-width:thin;scrollbar-color:#52673c transparent}",
      "body.sss-responsive-toc .article-aside nav a{word-break:keep-all;overflow-wrap:anywhere}",
      ".sss-toc-links{display:grid;gap:4px}.sss-toc-links a{display:block;padding:10px 12px;border-radius:8px;color:#c3cfc0;text-decoration:none;font-size:14px;line-height:1.5;word-break:keep-all;overflow-wrap:anywhere}",
      ".sss-toc-links a[data-depth='1']{padding-left:24px}.sss-toc-links a.active,.sss-toc-links a:hover{color:#b4ed48;background:#26391a}.sss-toc-links a:focus-visible,#sss-toc-trigger:focus-visible,#sss-toc-dialog button:focus-visible,#sss-toc-dialog footer a:focus-visible{outline:2px solid #a3e635;outline-offset:2px}",
      "#sss-toc-trigger{display:none;position:fixed;right:calc(84px + env(safe-area-inset-right,0px));bottom:calc(24px + env(safe-area-inset-bottom,0px));z-index:100;height:48px;align-items:center;gap:9px;padding:0 15px;border:1px solid #52673c;border-radius:14px;background:#141b14;color:#b4ed48;font:600 14px/1.2 system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 20px #0005;touch-action:manipulation}",
      "#sss-toc-trigger svg{width:20px;height:20px;flex:none}#sss-toc-trigger span:last-child{font-size:12px;font-weight:500;font-variant-numeric:tabular-nums;color:#b5c3ae}#sss-toc-trigger:hover{background:#202b19;border-color:#a3e635}",
      "#sss-toc-dialog{position:fixed;inset:auto 0 0;margin:0 auto;width:min(720px,100%);max-width:100%;max-height:min(78vh,760px);max-height:min(78dvh,760px);padding:0;border:1px solid #52673c;border-bottom:0;border-radius:22px 22px 0 0;background:#131b14;color:#e0e8db;box-shadow:0 -18px 64px #0008;box-sizing:border-box;overflow:hidden}",
      "#sss-toc-dialog[open]{display:flex;flex-direction:column;animation:sss-toc-in .28s cubic-bezier(.2,.8,.2,1) both}#sss-toc-dialog.sss-toc-closing{animation:sss-toc-out .22s ease-in both}#sss-toc-dialog::backdrop{background:rgba(3,7,4,.64);backdrop-filter:blur(3px)}",
      "@keyframes sss-toc-in{from{transform:translateY(100%);opacity:.8}to{transform:translateY(0);opacity:1}}@keyframes sss-toc-out{to{transform:translateY(100%);opacity:.8}}",
      "#sss-toc-dialog .sss-toc-handle{display:grid;place-items:center;min-height:28px;touch-action:none;cursor:grab}#sss-toc-dialog .sss-toc-handle:after{content:'';width:36px;height:4px;background:#63745d;border-radius:4px}",
      "#sss-toc-dialog header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 20px 15px;border-bottom:1px solid #34452e}#sss-toc-dialog h2{font:700 19px/1.3 system-ui,sans-serif;margin:0;color:#eef2ec}#sss-toc-dialog .sss-toc-status{font-size:12px;color:#a3e635;margin:5px 0 0}#sss-toc-dialog button{min-width:44px;min-height:44px;border:1px solid #40543a;border-radius:10px;background:#1b2518;color:#cbd9c5;font-size:24px;cursor:pointer}",
      "#sss-toc-dialog nav{padding:10px 16px;overflow-y:auto;overscroll-behavior:contain;min-height:0;scrollbar-width:thin;scrollbar-color:#52673c transparent}",
      "#sss-toc-dialog footer{padding:14px 20px calc(14px + env(safe-area-inset-bottom,0px));border-top:1px solid #34452e}#sss-toc-dialog footer a{display:block;color:#a3e635;font-size:13px;font-weight:600;text-decoration:none}",
      "html.sss-toc-modal-open{overflow:hidden}html:has(body.sss-responsive-toc){scroll-padding-top:0!important}body.sss-responsive-toc .markdown-body [id]{scroll-margin-top:var(--sss-reading-offset,120px)}",
      "@media(max-width:1439px){body.sss-responsive-toc .article-layout{display:block}body.sss-responsive-toc .article-layout>.article-aside{display:none!important}body.sss-responsive-toc .markdown-body .rn-mobile-toc,body.sss-responsive-toc .archive-mobile-toc{display:none!important}#sss-toc-trigger{display:inline-flex}body.sss-responsive-toc #sss-archive-back-to-top.is-aside{right:calc(24px + env(safe-area-inset-right,0px))}body.sss-responsive-toc .site-footer{padding-bottom:88px}}",
      "@media(max-width:680px){body.sss-responsive-toc #sss-archive-back-to-top.is-aside{right:calc(14px + env(safe-area-inset-right,0px))}#sss-toc-trigger{right:calc(66px + env(safe-area-inset-right,0px));bottom:calc(14px + env(safe-area-inset-bottom,0px));height:44px;border-radius:12px}#sss-toc-dialog header{padding-inline:16px}#sss-toc-dialog nav{padding-inline:8px}}",
      "@media(prefers-reduced-motion:reduce){#sss-toc-dialog[open],#sss-toc-dialog.sss-toc-closing{animation:none!important}}"
    ].join("\n");
    const trigger = make("button");
    trigger.id = "sss-toc-trigger";
    trigger.type = "button";
    trigger.setAttribute("aria-haspopup","dialog");
    trigger.setAttribute("aria-controls","sss-toc-dialog");
    trigger.setAttribute("aria-expanded","false");
    trigger.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1"/></svg>';
    const count = make("span","","0/"+entries.length);
    trigger.append(make("span","",t.toc),count);
    const dialog = make("dialog");
    dialog.id = "sss-toc-dialog";
    dialog.setAttribute("aria-labelledby","sss-toc-title");
    const handle = make("div","sss-toc-handle");
    handle.setAttribute("aria-hidden","true");
    const header = make("header");
    const info = make("div");
    const title = make("h2","",t.title);
    title.id = "sss-toc-title";
    const status = make("p","sss-toc-status");
    info.append(title,status);
    const close = make("button","","×");
    close.type = "button";
    close.setAttribute("aria-label",t.close);
    header.append(info,close);
    const nav = makeNav();
    const links = Array.from(nav.querySelectorAll("a"));
    const footer = make("footer");
    const archive = make("a","",t.archive+" ↗");
    archive.href = english ? "/en/archive/" : "/archive/";
    footer.append(archive);
    dialog.append(handle,header,nav,footer);
    document.head.append(style);
    document.body.append(trigger,dialog);
    document.body.classList.add("sss-responsive-toc");
    let active = -1, timer = 0, destination = null, dragStart = null;
    let lastOffset = -1, panelActive = -2, desktopActive = -2;
    let currentCount = -2;
    const siteHeader = document.querySelector(".site-header");
    const desktopNav = source || aside.querySelector(".sss-toc-links");
    const desktopByHeading = new Map();
    if (desktopNav) desktopNav.querySelectorAll('a[href^="#"]').forEach(link => {
      try { desktopByHeading.set(decodeURIComponent(link.hash.slice(1)),link); } catch (_) {}
    });
    const desktopLinks = entries.map(entry => desktopByHeading.get(entry.heading.id));
    const setActiveLink = (link, selected) => {
      if (!link) return;
      link.classList.toggle("active",selected);
      if (selected) link.setAttribute("aria-current","location");
      else link.removeAttribute("aria-current");
    };
    // Reset the legacy highlight once, then touch only the old and new links.
    desktopLinks.forEach(link => setActiveLink(link,false));
    const paintPanel = () => {
      if (panelActive === active) return;
      setActiveLink(links[panelActive],false);
      setActiveLink(links[active],true);
      panelActive = active;
      status.textContent = (active+1)+" / "+entries.length+(active>=0 ? " · "+t.current : "");
    };
    const update = () => {
      const offset = siteHeader && /sticky|fixed/.test(getComputedStyle(siteHeader).position) ? siteHeader.offsetHeight + 24 : 24;
      let next = -1;
      // Read geometry before writing styles. A single pass is robust to images,
      // font swaps, expanded details, and non-monotonic heading positions.
      entries.forEach((entry,i) => { if (entry.heading.getBoundingClientRect().top <= offset+3) next = i; });
      if (lastOffset !== offset) {
        document.body.style.setProperty("--sss-reading-offset",offset+"px");
        lastOffset = offset;
      }
      active = next;
      if (narrow.matches) {
        if (currentCount !== active) {
          count.textContent = (active+1)+"/"+entries.length;
          currentCount = active;
        }
        if (dialog.open) paintPanel();
      } else if (desktopActive !== active) {
        setActiveLink(desktopLinks[desktopActive],false);
        setActiveLink(desktopLinks[active],true);
        desktopActive = active;
      }
    };
    const schedule = scheduleReadingFrame;
    const finish = () => {
      clearTimeout(timer);
      timer = 0;
      dialog.classList.remove("sss-toc-closing");
      if (dialog.open) dialog.close();
    };
    const dismiss = (target = null, immediate = false) => {
      if (!dialog.open) return;
      destination = target;
      if (immediate || reduced.matches) { finish(); return; }
      if (!timer) {
        dialog.classList.add("sss-toc-closing");
        timer = setTimeout(finish,230);
      }
    };
    dialog.addEventListener("close",() => {
      clearTimeout(timer);
      timer = 0;
      dialog.classList.remove("sss-toc-closing");
      document.documentElement.classList.remove("sss-toc-modal-open");
      trigger.setAttribute("aria-expanded","false");
      const target = destination;
      destination = null;
      if (target) {
        const hash = "#"+encodeURIComponent(target.id);
        if (location.hash !== hash) history.pushState(null,"",hash);
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex","-1");
        target.focus({preventScroll:true});
        target.scrollIntoView({block:"start",behavior:reduced.matches?"instant":"smooth"});
      } else if (narrow.matches) trigger.focus({preventScroll:true});
      schedule();
    });
    trigger.addEventListener("click",() => {
      if (!narrow.matches || dialog.open) return;
      update();
      dialog.showModal();
      paintPanel();
      trigger.setAttribute("aria-expanded","true");
      document.documentElement.classList.add("sss-toc-modal-open");
      if (active>=0) nav.scrollTop = Math.max(0,links[active].offsetTop-nav.offsetTop-nav.clientHeight/3);
      close.focus({preventScroll:true});
    });
    close.addEventListener("click",() => dismiss());
    dialog.addEventListener("cancel",event => {event.preventDefault();dismiss();});
    dialog.addEventListener("click",event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientY < rect.top || event.clientX < rect.left || event.clientX > rect.right) dismiss();
    });
    nav.addEventListener("click",event => {
      const a = event.target.closest("a");
      const i = links.indexOf(a);
      if (i < 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      dismiss(entries[i].heading);
    });
    handle.addEventListener("pointerdown",event => {
      dragStart = event.clientY;
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointerup",event => {
      if (dragStart!==null && event.clientY-dragStart>55) dismiss();
      dragStart = null;
    });
    handle.addEventListener("pointercancel",() => {dragStart=null;});
    registerReadingTask(update);
    narrow.addEventListener("change",() => {if (!narrow.matches) dismiss(null,true);schedule();});
    // Refresh after delayed content changes without a scroll.
    article.addEventListener("load",schedule,true);
    article.addEventListener("toggle",schedule,true);
    if (typeof ResizeObserver === "function") {
      const observer = new ResizeObserver(schedule);
      observer.observe(article);
      if (siteHeader) observer.observe(siteHeader);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
    update();
    document.dispatchEvent(new Event("sss:archive-toc-ready"));
  }
  mountResponsiveArchiveToc();

  if (!list) return;

  // The English archive has its own curated English article set. Reuse the
  // shared archive controls without loading the Korean Notion export index.
  if (IS_ARCHIVE_PAGE && document.documentElement.lang.toLowerCase().startsWith("en")) {
    const englishItems = Array.from(list.querySelectorAll("a.post-item"));
    const selectedEnglishTopics = new Set();
    let englishQuery = "";
    let englishSort = "newest";

    const topicColors = {
      "Isaac Sim": "#76b900",
      "OpenUSD": "#5b9d56",
      "ROS 2": "#416e9d",
      "Physical AI": "#76518f",
      "URDF": "#a96732",
      "Inverse Kinematics": "#9a812d",
      "Scene Composition": "#686868"
    };
    const topicOrder = [
      "Isaac Sim", "OpenUSD", "ROS 2", "Physical AI",
      "URDF", "Inverse Kinematics", "Scene Composition"
    ];
    const englishTopics = topicOrder.filter((topic) =>
      englishItems.some((item) => (item.dataset.topics || "").split("|").includes(topic))
    );

    function updateEnglishArchive() {
      const normalizedQuery = englishQuery.trim().toLocaleLowerCase();
      const filtered = englishItems.filter((item) => {
        const topics = (item.dataset.topics || "").split("|").filter(Boolean);
        const matchesTopics = selectedEnglishTopics.size === 0
          || topics.some((topic) => selectedEnglishTopics.has(topic));
        const searchable = [item.textContent, item.getAttribute("aria-label") || ""]
          .join(" ").toLocaleLowerCase();
        return matchesTopics && (!normalizedQuery || searchable.includes(normalizedQuery));
      });

      filtered.sort((first, second) => {
        const firstDate = first.dataset.date || "";
        const secondDate = second.dataset.date || "";
        return englishSort === "oldest"
          ? firstDate.localeCompare(secondDate)
          : secondDate.localeCompare(firstDate);
      });

      list.replaceChildren();
      if (filtered.length) {
        filtered.forEach((item) => list.append(item));
      } else {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = "No articles match your search or selected topics.";
        list.append(empty);
      }

      list.setAttribute("aria-busy", "false");
      if (count) count.textContent = String(filtered.length);
      if (tagReset) tagReset.disabled = selectedEnglishTopics.size === 0 && !normalizedQuery;
    }

    function renderEnglishTopicFilters() {
      if (!tagFilterList) return;
      tagFilterList.replaceChildren();

      const addFilter = (label, active, onSelect) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `tag-filter${active ? " is-active" : ""}`;
        button.textContent = label;
        button.setAttribute("aria-pressed", String(active));
        if (topicColors[label]) button.style.setProperty("--tag-color", topicColors[label]);
        button.addEventListener("click", onSelect);
        tagFilterList.append(button);
      };

      addFilter("ALL", selectedEnglishTopics.size === 0, () => {
        selectedEnglishTopics.clear();
        renderEnglishTopicFilters();
        updateEnglishArchive();
      });

      englishTopics.forEach((topic) => {
        addFilter(topic, selectedEnglishTopics.has(topic), () => {
          if (selectedEnglishTopics.has(topic)) selectedEnglishTopics.delete(topic);
          else selectedEnglishTopics.add(topic);
          renderEnglishTopicFilters();
          updateEnglishArchive();
        });
      });
    }

    if (searchInput) {
      searchInput.addEventListener("input", () => {
        englishQuery = searchInput.value || "";
        updateEnglishArchive();
      });
    }

    if (tagReset) {
      tagReset.addEventListener("click", () => {
        selectedEnglishTopics.clear();
        englishQuery = "";
        if (searchInput) searchInput.value = "";
        renderEnglishTopicFilters();
        updateEnglishArchive();
      });
    }

    sortButtons.forEach((button) => {
      button.addEventListener("click", () => {
        englishSort = button.dataset.sort === "oldest" ? "oldest" : "newest";
        sortButtons.forEach((candidate) => {
          const active = candidate.dataset.sort === englishSort;
          candidate.classList.toggle("is-active", active);
          candidate.setAttribute("aria-pressed", String(active));
        });
        updateEnglishArchive();
      });
    });

    renderEnglishTopicFilters();
    updateEnglishArchive();
    return;
  }

  const apiUrl = `https://api.github.com/repos/${REPOSITORY.owner}/${REPOSITORY.name}/git/trees/${REPOSITORY.branch}?recursive=1`;
  const indexUrl = `https://raw.githubusercontent.com/${REPOSITORY.owner}/${REPOSITORY.name}/${REPOSITORY.branch}/${REPOSITORY.directory}/blog-index.json`;

  function getPostDate(filename) {
    const match = filename.match(/^(\d{4}-\d{2}-\d{2})[_\s-]/);
    return match ? match[1] : null;
  }

  function getPostTitle(filename) {
    return filename
      .replace(/\.md$/i, "")
      .replace(/^\d{4}-\d{2}-\d{2}[_\s-]/, "")
      .replace(/_/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Untitled note";
  }

  function getCategory(title) {
    const value = title.toLowerCase();
    if (value.includes("openusd") || value.includes("usd")) return "OPENUSD";
    if (value.includes("isaac") || value.includes("robot") || value.includes("ros")) return "ROBOTICS";
    if (value.includes("python") || value.includes("pandas") || value.includes("numpy")) return "PYTHON";
    if (value.includes("machine learning") || value.includes("ensemble") || value.includes("boosting")) return "MACHINE LEARNING";
    if (value.includes("github") || value.includes("git")) return "DEVELOPMENT";
    if (value.includes("linux") || value.includes("server") || value.includes("infra")) return "INFRASTRUCTURE";
    return "TECHNICAL NOTE";
  }

  function toPost(item) {
    const filename = item.path.split("/").pop();
    const date = getPostDate(filename);
    if (!date) return null;
    const title = getPostTitle(filename);
    return {
      path: item.path,
      date,
      title,
      category: getCategory(title)
    };
  }

  function formatDate(dateString) {
    const [yearValue, monthValue, dayValue] = dateString.split("-");
    return `${yearValue}.${monthValue}.${dayValue}`;
  }

  // Read the "간단메모" saved in the Markdown metadata by update_readme.py.
  // Supports both the current blockquote-list format and the earlier plain format.
  function extractPostMemo(markdown) {
    const lines = String(markdown || "").split(/\r?\n/);

    for (const line of lines.slice(0, 20)) {
      const match = line.match(/^\s*>\s*(?:-\s*)?\*{0,2}간단메모\s*:\*{0,2}\s*(.*?)\s*$/);
      if (match) return match[1].trim();
    }

    return "";
  }

  async function loadPostMemo(post) {
    const rawUrl = `https://raw.githubusercontent.com/${REPOSITORY.owner}/${REPOSITORY.name}/${REPOSITORY.branch}/${post.path
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;

    try {
      const response = await fetch(rawUrl, { cache: "no-store" });
      if (!response.ok) return { ...post, memo: "" };

      const markdown = await response.text();
      return { ...post, memo: extractPostMemo(markdown) };
    } catch (error) {
      // A memo fetch failure must not prevent the post list from appearing.
      console.warn("Could not load post memo:", post.path, error);
      return { ...post, memo: "" };
    }
  }

  async function loadMemosWithConcurrency(posts, concurrency = 8) {
    const results = new Array(posts.length);
    let nextIndex = 0;

    async function worker() {
      while (nextIndex < posts.length) {
        const currentIndex = nextIndex++;
        results[currentIndex] = await loadPostMemo(posts[currentIndex]);
      }
    }

    const workerCount = Math.min(Math.max(1, concurrency), posts.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
    return results;
  }

  const NOTION_TAG_COLORS = {
    default: "#686868", gray: "#686868", brown: "#8b654b", orange: "#a96732",
    yellow: "#9a812d", green: "#477b55", blue: "#416e9d", purple: "#76518f",
    pink: "#995d7b", red: "#9b4d4d"
  };

  function tagColor(color) {
    return NOTION_TAG_COLORS[String(color || "default").toLowerCase()] || NOTION_TAG_COLORS.default;
  }

  function collectTags(posts) {
    const tags = new Map();
    posts.forEach((post) => (post.tags || []).forEach((tag) => {
      const key = tag.name.toLocaleLowerCase();
      if (!tags.has(key)) tags.set(key, tag);
    }));
    return Array.from(tags.values()).sort((a, b) => a.name.localeCompare(b.name, "ko"));
  }

  function activateHomeArchive() {
    if (homeArchiveActivated || IS_ARCHIVE_PAGE) return;
    homeArchiveActivated = true;
    if (homeArchiveObserver) {
      homeArchiveObserver.disconnect();
      homeArchiveObserver = null;
    }
    if (postsReady) {
      renderTagFilters();
      renderSortedPosts();
    } else if (!postsLoadStarted) {
      postsLoadStarted = true;
      loadPosts();
    }
  }

  function renderTagFilters() {
    if (!tagFilterList) return;
    tagFilterList.replaceChildren();
    const allButton = document.createElement("button");
    allButton.type = "button";
    allButton.className = `tag-filter${selectedTags.size === 0 ? " is-active" : ""}`;
    allButton.textContent = "ALL";
    allButton.setAttribute("aria-pressed", String(selectedTags.size === 0));
    allButton.addEventListener("click", () => { selectedTags.clear(); renderTagFilters(); renderSortedPosts(); });
    tagFilterList.append(allButton);

    collectTags(loadedPosts).forEach((tag) => {
      const button = document.createElement("button");
      const active = selectedTags.has(tag.name);
      button.type = "button";
      button.className = `tag-filter${active ? " is-active" : ""}`;
      button.textContent = tag.name;
      button.style.setProperty("--tag-color", tagColor(tag.color));
      button.setAttribute("aria-pressed", String(active));
      button.addEventListener("click", () => {
        if (selectedTags.has(tag.name)) selectedTags.delete(tag.name); else selectedTags.add(tag.name);
        renderTagFilters(); renderSortedPosts();
      });
      tagFilterList.append(button);
    });
    if (tagReset) tagReset.disabled = selectedTags.size === 0 && !searchQuery;
  }

  function getFilteredPosts() {
    const query = searchQuery.trim().toLocaleLowerCase();
    return loadedPosts.filter((post) => {
      const tags = post.tags || [];
      const matchesTags = selectedTags.size === 0 || tags.some((tag) => selectedTags.has(tag.name));
      if (!matchesTags || !query) return matchesTags;
      let searchable = searchablePostText.get(post);
      if (searchable === undefined) {
        searchable = [post.title, post.memo, ...tags.map((tag) => tag.name)].join(" ").toLocaleLowerCase();
        searchablePostText.set(post, searchable);
      }
      return searchable.includes(query);
    });
  }

  function createTagChip(tag) {
    const chip = document.createElement("span");
    chip.className = "post-tag-chip";
    chip.textContent = tag.name;
    chip.style.setProperty("--tag-color", IS_ARCHIVE_PAGE ? ({"가이드":"#5b9d56","리서치":"#416e9d","인사이트":"#76518f","프로젝트":"#a96732","DLI":"#76b900","OpenUSD":"#5b9d56","ROS":"#416e9d","Linux":"#9a812d","Python":"#416e9d","C++":"#76518f","DL":"#a96732","ML":"#5b9d56","LLM":"#76518f"}[tag.name] || tagColor(tag.color)) : tagColor(tag.color));
    return chip;
  }

  function createPostElement(post) {
    const link = document.createElement("a");
    link.className = "post-item";
    const hasReadableSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.seoSlug || "");
    link.href = hasReadableSlug
      ? `/archive/${post.seoSlug}/`
      : post.notionPageId
        ? `/archive/${post.notionPageId.replace(/-/g, "").toLowerCase()}/`
        : `/archive/?file=${encodeURIComponent(post.path)}`;
    link.setAttribute("aria-label", `${post.title}, ${formatDate(post.date)}${post.memo ? `, 요약: ${post.memo}` : ""} 기술 문서 열기`);

    const number = document.createElement("span");
    number.className = "post-number";
    number.textContent = String(post.number);

    const date = document.createElement("time");
    date.className = "post-date";
    date.dateTime = post.date;
    date.textContent = formatDate(post.date);

    const main = document.createElement("span");
    main.className = "post-main";

    const category = document.createElement("span");
    category.className = "post-category";
    category.textContent = post.category;

    const title = document.createElement("span");
    title.className = "post-title";
    title.textContent = post.title;

    const tags = document.createElement("span");
    tags.className = "post-tags";
    (post.tags || []).forEach((tag) => tags.append(createTagChip(tag)));
    if (!post.tags || post.tags.length === 0) tags.setAttribute("aria-hidden", "true");

    const memo = document.createElement("span");
    memo.className = "post-memo";
    memo.textContent = post.memo || "";
    if (!post.memo) memo.setAttribute("aria-hidden", "true");

    const arrow = document.createElement("span");
    arrow.className = "post-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "↗";

    main.append(category, title);
    link.append(number, date, main, tags, memo, arrow);
    return link;
  }

  function renderPosts(posts, totalCount = posts.length, afterInteraction = false) {
    // Preserve authoritative updates, but let the native homepage track finish a gesture first.
    if (!IS_ARCHIVE_PAGE && !afterInteraction && list.classList.contains("sss-native-loop")) {
      const allowed = list.dispatchEvent(new CustomEvent("sss:before-home-archive-render", {
        cancelable: true, detail: { apply: () => renderPosts(posts, totalCount, true) }
      }));
      if (!allowed) return;
    }
    if (count) count.textContent = String(totalCount);

    // The default archive order is already present in crawlable HTML. Reusing it
    // avoids rebuilding 46 rows during the initial mobile render and LCP window.
    if (
      staticArchiveIntact &&
      !IS_ARCHIVE_PAGE &&
      currentSort === "newest" &&
      selectedTags.size === 0 &&
      !searchQuery
    ) {
      list.setAttribute("aria-busy", "false");
      return;
    }

    staticArchiveIntact = false;
    list.replaceChildren();

    if (posts.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "현재 공개된 기술 문서가 없습니다. 새 기술 문서가 등록되면 이곳에 표시됩니다.";
      list.append(empty);
      list.setAttribute("aria-busy", "false");
      return;
    }

    const fragment = document.createDocumentFragment();
    posts.forEach((post) => fragment.append(createPostElement(post)));
    list.append(fragment);
    list.setAttribute("aria-busy", "false");
  }

  function renderSortedPosts() {
    if (searchRenderTimer) { clearTimeout(searchRenderTimer); searchRenderTimer = 0; }
    // Keep the loading or error state visible until a post response is ready.
    if (!postsReady) return;
    const filtered = getFilteredPosts();
    const ordered = currentSort === "oldest" ? [...filtered].reverse() : filtered;
    const signature=JSON.stringify([currentSort,searchQuery,[...selectedTags]]);
    if(signature!==archiveSignature){archivePage=1;archiveSignature=signature;}
    const pages=Math.max(1,Math.ceil(ordered.length/archivePageSize));
    archivePage=Math.min(archivePage,pages);
    const visible = IS_ARCHIVE_PAGE ? ordered.slice((archivePage-1)*archivePageSize,archivePage*archivePageSize) : ordered.slice(0, MAX_HOME_POSTS);
    renderPosts(visible, filtered.length);
    if(IS_ARCHIVE_PAGE){
      let pager=document.getElementById("archive-pagination");
      if(!pager){pager=document.createElement("nav");pager.id="archive-pagination";pager.setAttribute("aria-label","게시글 페이지");list.after(pager);}
      pager.replaceChildren();pager.hidden=pages<=1;
      const add=(label,page,disabled=false)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.disabled=disabled;if(page===archivePage&&label===String(page))b.setAttribute("aria-current","page");b.onclick=()=>{archivePage=page;renderSortedPosts();list.scrollIntoView({block:"start",behavior:"instant"});};pager.append(b);};
      add("‹",archivePage-1,archivePage===1);
      for(let n=Math.max(1,archivePage-2);n<=Math.min(pages,Math.max(5,archivePage+2));n++)add(String(n),n);
      add("›",archivePage+1,archivePage===pages);
    }
    if (tagReset) tagReset.disabled = selectedTags.size === 0 && !searchQuery;
  }

  function setSortOrder(order) {
    currentSort = order === "oldest" ? "oldest" : "newest";

    sortButtons.forEach((button) => {
      const isActive = button.dataset.sort === currentSort;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });

    renderSortedPosts();
  }

  if (searchInput) {
    searchInput.addEventListener("focus", activateHomeArchive, { once: true });
    searchInput.addEventListener("input", () => {
      activateHomeArchive();
      searchQuery = searchInput.value || "";
      if (IS_ARCHIVE_PAGE) {
        clearTimeout(searchRenderTimer);
        searchRenderTimer = setTimeout(renderSortedPosts, 100);
      } else renderSortedPosts();
    });
  }
  if (tagReset) tagReset.addEventListener("click", () => {
    activateHomeArchive();
    selectedTags.clear(); searchQuery = ""; if (searchInput) searchInput.value = "";
    renderTagFilters(); renderSortedPosts();
  });

  // Sorting only changes display order; each post keeps its chronological number.
  sortButtons.forEach((button) => {
    button.addEventListener("click", () => setSortOrder(button.dataset.sort));
  });

  if (!IS_ARCHIVE_PAGE && tagFilterList) {
    const blogSection = document.getElementById("blog");
    if ("IntersectionObserver" in window && blogSection) {
      homeArchiveObserver = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) activateHomeArchive();
      }, { rootMargin: "480px 0px" });
      homeArchiveObserver.observe(blogSection);
    } else {
      window.setTimeout(activateHomeArchive, 2600);
    }
  }

  function showError(message) {
    // Keep build-time links visible when the canonical index request fails.
    // The archive and homepage already contain crawlable static article anchors.
    if (list.querySelector(".home-static-fallback") || (staticArchiveIntact && list.querySelector("a.post-item"))) {
      if (count && staticArchiveIntact) {
        count.textContent = String(list.querySelectorAll("a.post-item").length);
      }
      list.setAttribute("aria-busy", "false");
      return;
    }
    list.replaceChildren();
    const error = document.createElement("div");
    error.className = "error-state";
    const title = document.createElement("strong");
    title.textContent = "게시글 목록을 불러오지 못했습니다.";
    const detail = document.createElement("span");
    detail.textContent = message;
    const repoLink = document.createElement("a");
    repoLink.className = "text-link";
    repoLink.href = `https://github.com/${REPOSITORY.owner}/${REPOSITORY.name}/tree/${REPOSITORY.branch}/${REPOSITORY.directory}`;
    repoLink.target = "_blank";
    repoLink.rel = "noopener noreferrer";
    repoLink.textContent = "GITHUB 기술 저장소 보기 ↗";
    error.append(title, detail, repoLink);
    list.append(error);
    list.setAttribute("aria-busy", "false");
    count.textContent = "—";
  }

  function normalizeIndexedPost(item) {
    if (!item || typeof item !== "object") return null;
    const path = String(item.path || "");
    const date = String(item.date || "");
    if (!path.startsWith(`${REPOSITORY.directory}/`) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const title = String(item.title || "").trim() || getPostTitle(path.split("/").pop());
    return {
      path,
      date,
      title,
      memo: String(item.memo || "").trim(),
      tags: Array.isArray(item.tags) ? item.tags.map((tag) => ({ name: String(tag && tag.name || "").trim(), color: String(tag && tag.color || "default") })).filter((tag) => tag.name) : [],
      category: getCategory(title),
      notionPageId: String(item.notion_page_id || ""),
      seoSlug: String(item.seo_slug || "")
    };
  }

  async function loadCanonicalIndex() {
    // The deploy workflow builds this file from a complete Notion database snapshot.
    // Only currently active Notion page IDs are included; matching Markdown paths remain stored in GitHub.
    const response = await fetch(`${indexUrl}?v=${Date.now()}`, {
      headers: { Accept: "application/json" },
      cache: "no-store"
    });
    if (!response.ok) throw new Error(`blog-index.json 응답 오류 (${response.status})`);
    const data = await response.json();
    if (!data || !Array.isArray(data.posts)) throw new Error("blog-index.json 형식이 올바르지 않습니다.");
    if (data.source_of_truth !== "notion_database") {
      throw new Error("기술 아카이브 색인 데이터가 올바르지 않습니다. 잠시 후 다시 시도해 주세요.");
    }

    // An empty authoritative index is intentional: it means there are currently
    // no dated Notion pages with matching Markdown. Never resurrect deleted posts
    // by falling back to every historical Markdown file in the GitHub tree.
    const posts = data.posts.map(normalizeIndexedPost).filter(Boolean);
    posts.sort((a, b) => b.date.localeCompare(a.date) || a.path.localeCompare(b.path));
    posts.forEach((post, index) => {
      post.number = posts.length - index;
    });
    return {
      posts,
      totalCount: Number.isFinite(data.total_count) ? data.total_count : posts.length
    };
  }

  async function loadLegacyTree() {
    // Backward compatibility while the first canonical index is being deployed.
    const response = await fetch(apiUrl, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store"
    });
    if (!response.ok) {
      if (response.status === 403 || response.status === 429) {
        throw new Error("GitHub API 요청 한도에 도달했을 수 있습니다. 잠시 후 다시 방문해 주세요.");
      }
      throw new Error(`GitHub 응답 오류 (${response.status})`);
    }

    const data = await response.json();
    if (!Array.isArray(data.tree)) throw new Error("저장소 파일 목록을 확인할 수 없습니다.");
    if (data.truncated) throw new Error("GitHub가 파일 목록을 일부만 반환했습니다. TIL 폴더에서 확인해 주세요.");

    const posts = data.tree
      .filter((item) => item.type === "blob")
      .filter((item) => item.path.startsWith(`${REPOSITORY.directory}/`))
      .filter((item) => /\.md$/i.test(item.path))
      .map(toPost)
      .filter(Boolean)
      .sort((a, b) => b.date.localeCompare(a.date) || b.path.localeCompare(a.path));

    posts.forEach((post, index) => {
      post.number = posts.length - index;
    });
    const visiblePosts = IS_ARCHIVE_PAGE ? posts : posts.slice(0, MAX_HOME_POSTS);
    const postsWithMemo = await loadMemosWithConcurrency(visiblePosts, 8);
    return { posts: postsWithMemo, totalCount: posts.length };
  }

  async function loadPosts() {
    // A new cache key invalidates previous filename/Markdown-derived caches;
    // the short TTL limits the delay after a Notion deletion is deployed.
    try {
      const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
      if (cached && Date.now() - cached.savedAt < CACHE_DURATION && Array.isArray(cached.posts)) {
        loadedPosts = cached.posts;
        loadedTotalCount = Number.isFinite(cached.totalCount) ? cached.totalCount : cached.posts.length;
        postsReady = true;
        if (IS_ARCHIVE_PAGE || homeArchiveActivated) {
          renderTagFilters();
          renderSortedPosts();
        }
        return;
      }
    } catch (_) {
      // Continue with a fresh request if storage is unavailable or malformed.
    }

    try {
      // The Notion-authoritative index is the only source for the public blog list.
      // Do not fall back to scanning all Markdown files: that would re-show deleted pages.
      const result = await loadCanonicalIndex();
      const visiblePosts = IS_ARCHIVE_PAGE ? result.posts : result.posts.slice(0, MAX_HOME_POSTS);
      loadedPosts = result.posts;
      loadedTotalCount = result.totalCount;
      postsReady = true;
      if (IS_ARCHIVE_PAGE || homeArchiveActivated) renderTagFilters();

      try {
        sessionStorage.setItem(
          CACHE_KEY,
          JSON.stringify({ savedAt: Date.now(), posts: loadedPosts, totalCount: loadedTotalCount })
        );
      } catch (_) {
        // Storage may be disabled; the page still works without caching.
      }
      if (IS_ARCHIVE_PAGE || homeArchiveActivated) renderSortedPosts();
    } catch (error) {
      console.error("Blog post loading failed:", error);
      showError(error instanceof Error ? error.message : "네트워크 연결을 확인해 주세요.");
    }
  }

  // The homepage already contains five static, crawlable post links.
  // Fetch the full Notion index only when users approach or interact with the archive.
  if (IS_ARCHIVE_PAGE) {
    postsLoadStarted = true;
    loadPosts();
  }

})();
