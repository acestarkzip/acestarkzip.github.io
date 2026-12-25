/* About page navigation: section-aware TOC, responsive dialog and back to top. */
(() => {
  "use strict";
  const body = document.body;
  if (!body?.classList.contains("about-page")) return;
  const aside = document.querySelector(".ab-toc-aside");
  const desktopNav = aside?.querySelector(".ab-toc-links");
  if (!desktopNav || document.getElementById("ab-back-to-top")) return;
  const english = /^en/i.test(document.documentElement.lang);
  const text = english ? {toc:"Contents",title:"On this page",close:"Close contents",top:"Back to top",current:"Current section"} : {toc:"목차",title:"이 페이지의 목차",close:"목차 닫기",top:"맨 위로 이동",current:"현재 위치"};
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = matchMedia("(max-width:1439px)");
  const links = Array.from(desktopNav.querySelectorAll('a[href^="#"]'));
  const entries = links.map(link => ({link, heading:document.getElementById(link.hash.slice(1)), label:link.textContent.trim()})).filter(e => e.heading);
  if (entries.length < 2) return;
  const make = (tag, cls, value) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (value) el.textContent = value;
    return el;
  };
  const button = (id, label, svg) => {
    const el = make("button","ab-nav-button");
    el.type = "button"; el.id = id; el.title = label;
    el.setAttribute("aria-label",label); el.innerHTML = svg;
    return el;
  };
  const top = button("ab-back-to-top",text.top,'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>');
  top.tabIndex = -1;
  body.append(top);
  let trigger = null, dialog = null, panelLinks = [], status = null, count = null;
  if (typeof HTMLDialogElement !== "undefined" && typeof HTMLDialogElement.prototype.showModal === "function") {
    trigger = button("ab-toc-trigger",text.toc,'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1"/></svg>');
    trigger.setAttribute("aria-haspopup","dialog");
    trigger.setAttribute("aria-controls","ab-toc-dialog");
    trigger.setAttribute("aria-expanded","false");
    count = make("span","ab-toc-count","1/"+entries.length); count.setAttribute("aria-hidden","true");
    trigger.append(make("span","",text.toc),count);
    dialog = make("dialog");
    dialog.id = "ab-toc-dialog"; dialog.setAttribute("aria-labelledby","ab-toc-dialog-title");
    const handle = make("div","ab-toc-handle"); handle.setAttribute("aria-hidden","true");
    const head = make("div","ab-toc-dialog-head");
    const info = make("div");
    const title = make("h2","",text.title); title.id = "ab-toc-dialog-title";
    status = make("p","ab-toc-status");
    info.append(title,status);
    const close = make("button","ab-toc-close","×"); close.type = "button"; close.setAttribute("aria-label",text.close);
    head.append(info,close);
    const nav = desktopNav.cloneNode(true);
    panelLinks = Array.from(nav.querySelectorAll("a"));
    dialog.append(handle,head,nav);
    body.append(trigger,dialog);
    body.classList.add("ab-navigation-enhanced");
    trigger.addEventListener("click",() => {
      if (dialog.open) return;
      dialog.showModal();
      document.documentElement.classList.add("ab-toc-modal-open");
      trigger.setAttribute("aria-expanded","true");
      const activeLink = panelLinks.find(a => a.classList.contains("active"));
      if (activeLink) activeLink.focus({preventScroll:true});
    });
    close.addEventListener("click",() => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener("close",() => {
      document.documentElement.classList.remove("ab-toc-modal-open");
      trigger.setAttribute("aria-expanded","false");
    });
  }
  const root = document.documentElement, header = document.querySelector(".site-header");
  root.classList.add("ab-navigation-ready");
  let active = -1, visible = false, offset = 112, pending = false;
  const select = (link, on) => {
    if (!link) return;
    link.classList.toggle("active",on);
    if (on) link.setAttribute("aria-current","location"); else link.removeAttribute("aria-current");
  };
  const sync = () => {
    pending = false;
    let next = 0;
    for (let i = 0; i < entries.length; i++) if (entries[i].heading.getBoundingClientRect().top <= offset + 24) next = i;
    if (window.scrollY > 0 && Math.ceil(window.scrollY + window.innerHeight) >= root.scrollHeight - 2) {
      // Short final sections may share the last scroll position. Honor an
      // explicitly chosen, still-visible section rather than always jumping to 6/6.
      const requested = entries.findIndex(entry => "#" + entry.heading.id === location.hash);
      const rect = requested >= 0 ? entries[requested].heading.getBoundingClientRect() : null;
      next = rect && rect.top >= offset - 32 && rect.top < window.innerHeight - 44 ? requested : entries.length - 1;
    }
    if (active !== next) {
      active = next;
      entries.forEach((entry,i) => {select(entry.link,i === active);select(panelLinks[i],i === active);});
      if (count) count.textContent = (active + 1) + "/" + entries.length;
      if (status) status.textContent = text.current + ": " + entries[active].label;
    }
    const nextVisible = window.scrollY > Math.min(400,window.innerHeight * .65);
    if (visible !== nextVisible) {
      visible = nextVisible;
      top.classList.toggle("is-visible",visible);
      top.tabIndex = visible ? 0 : -1;
    }
  };
  const schedule = () => {if (!pending) {pending = true;requestAnimationFrame(sync);}};
  const refresh = () => {
    offset = Math.max(72,(header?.getBoundingClientRect().height || 88) + 22);
    root.style.setProperty("--ab-nav-offset",offset+"px");
    if (!narrow.matches && dialog?.open) dialog.close();
    schedule();
  };
  const navigate = (event, entry) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (dialog?.open) {
      dialog.close();
      root.classList.remove("ab-toc-modal-open");
    }
    const hash = "#" + entry.heading.id;
    if (location.hash !== hash) history.pushState(history.state,"",hash);
    entry.heading.setAttribute("tabindex","-1");
    entry.heading.focus({preventScroll:true});
    entry.heading.scrollIntoView({block:"start",behavior:reduced.matches?"instant":"smooth"});
    schedule();
  };
  entries.forEach((entry,i) => {
    entry.link.addEventListener("click",event => navigate(event,entry));
    panelLinks[i]?.addEventListener("click",event => navigate(event,entry));
  });
  top.addEventListener("click",event => {
    if (entries.some(e => "#"+e.heading.id === location.hash)) history.replaceState(history.state,"",location.pathname+location.search);
    window.scrollTo({top:0,left:0,behavior:reduced.matches?"instant":"smooth"});
    if (event.detail === 0) {
      entries[0].heading.setAttribute("tabindex","-1");
      entries[0].heading.focus({preventScroll:true});
    }
  });
  window.addEventListener("scroll",schedule,{passive:true});
  window.addEventListener("resize",refresh,{passive:true});
  window.addEventListener("pageshow",refresh);
  window.addEventListener("hashchange",schedule);
  if (typeof ResizeObserver === "function" && header) new ResizeObserver(refresh).observe(header);
  refresh(); sync();
})();
