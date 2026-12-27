/* 목차와 맨 위로 버튼 (데스크톱·모바일·태블릿).
   전체보기 목록은 카드 제목으로, 앨범·영상·백구 상세페이지는 사진([data-toc])과 구역 제목으로 목차를 만든다. */
(() => {
  "use strict";
  const grid = document.getElementById("gallery-grid") || document.getElementById("project-items-grid");
  const parts = grid ? [] : [...document.querySelectorAll("main [data-toc],main :is(section,nav)[aria-labelledby]")];
  if ((!grid && !parts.length) || document.getElementById("ln-top")) return;
  const TITLE = ".gx-card-title,.pc-card-title";
  const en = /^en/i.test(document.documentElement.lang);
  const t = en
    ? {toc:"Contents",title:grid ? "Jump to a record" : "On this page",close:"Close contents",top:"Back to top",current:"Now viewing"}
    : {toc:"목차",title:grid ? "기록 바로가기" : "이 페이지 목차",close:"목차 닫기",top:"맨 위로 이동",current:"현재 위치"};
  const root = document.documentElement, header = document.querySelector(".site-header");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const make = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  const button = (id, label, icon) => {
    const b = make("button", "ln-button");
    b.type = "button"; b.id = id; b.setAttribute("aria-label", label);
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + icon + '"/></svg>';
    return b;
  };
  const behavior = () => reduced.matches ? "instant" : "smooth";

  const top = button("ln-top", t.top, "M12 19V5m-6 6 6-6 6 6");
  top.tabIndex = -1;
  top.addEventListener("click", () => window.scrollTo({top:0, behavior:behavior()}));
  document.body.append(top);

  let trigger = null, dialog = null, list = null, status = null, count = null, entries = [], viewEntries = [], total = 0, active = -1;
  if (typeof HTMLDialogElement !== "undefined" && HTMLDialogElement.prototype.showModal) {
    trigger = button("ln-trigger", t.toc, "M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1");
    trigger.hidden = true;
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-controls", "ln-dialog");
    trigger.setAttribute("aria-expanded", "false");
    count = make("span", "ln-count"); count.setAttribute("aria-hidden", "true");
    trigger.append(make("span", "", t.toc), count);
    dialog = make("dialog"); dialog.id = "ln-dialog"; dialog.setAttribute("aria-labelledby", "ln-title");
    const head = make("div", "ln-head"), info = make("div"), title = make("h2", "", t.title);
    title.id = "ln-title"; status = make("p", "ln-status"); info.append(title, status);
    const close = make("button", "ln-close", "×"); close.type = "button"; close.setAttribute("aria-label", t.close);
    head.append(info, close);
    list = make("ol", "ln-list");
    dialog.append(head, list);
    document.body.append(trigger, dialog);
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener("close", () => { root.classList.remove("ln-open"); trigger.setAttribute("aria-expanded", "false"); });
    trigger.addEventListener("click", () => {
      if (dialog.open) return;
      root.classList.add("ln-open");
      dialog.showModal();
      trigger.setAttribute("aria-expanded", "true");
      const now = entries[active]?.item;
      if (now) { now.scrollIntoView({block:"center"}); now.focus({preventScroll:true}); }
    });
  }

  const pinned = () => header && /sticky|fixed/.test(getComputedStyle(header).position);
  const offset = () => (pinned() ? header.getBoundingClientRect().height : 0) + 14;
  const go = (card) => {
    dialog.close();
    root.classList.remove("ln-open");
    window.scrollTo({top:Math.max(0, card.getBoundingClientRect().top + window.scrollY - offset()), behavior:behavior()});
    const heading = !grid && headingOf(card);
    if (heading) heading.tabIndex = -1;
    const target = heading || (card.matches("button,a") ? card : card.querySelector("a,button,video"));
    target?.focus({preventScroll:true});
  };

  const headingOf = (part) => document.getElementById(part.getAttribute("aria-labelledby") || "");
  const row = (number, label, note) => {
    const item = make("button", "ln-item"); item.type = "button";
    const text = make("span", "ln-text"), no = make("span", "ln-no", String(number).padStart(2, "0"));
    no.setAttribute("aria-hidden", "true");
    text.append(make("strong", "", label));
    if (note) text.append(make("small", "", note));
    item.append(no, text);
    return item;
  };
  const buildPage = () => {
    if (!trigger) return;
    entries = viewEntries = parts.map((card, i) => {
      const label = card.dataset.toc || headingOf(card)?.textContent.trim() || "", item = row(i + 1, label, card.dataset.tocNote);
      item.addEventListener("click", () => go(card));
      return {card, item, number:i + 1, index:i, label};
    });
    total = entries.length;
    list.replaceChildren(...entries.map((e) => { const li = make("li"); li.append(e.item); return li; }));
    trigger.hidden = total < 2;
  };

  const build = () => {
    if (!trigger) return;
    const cards = [...grid.children].filter((c) => c.querySelector(TITLE));
    const declaredTotal = Number(grid.dataset.tocTotal);
    const numbers = cards.map(card => Number(card.dataset.tocNumber));
    const ranked = Number.isSafeInteger(declaredTotal) && declaredTotal >= cards.length
      && numbers.every(n => Number.isSafeInteger(n) && n > 0 && n <= declaredTotal)
      && new Set(numbers).size === numbers.length;
    // Show newest records first, but keep cumulative numbers assigned oldest-first.
    // Older cached renderers fall back to date order and descending display numbers.
    const dateKey = card => card.querySelector("time[datetime]")?.dateTime || "9999-12-31";
    const ordered = [...cards].sort((a,b) => ranked
      ? Number(b.dataset.tocNumber) - Number(a.dataset.tocNumber)
      : dateKey(b).localeCompare(dateKey(a)));
    total = ranked ? declaredTotal : ordered.length;
    entries = ordered.map((card, i) => {
      const number = ranked ? Number(card.dataset.tocNumber) : ordered.length - i;
      const label = card.querySelector(TITLE).textContent.trim(), item = row(number, label, card.querySelector("time")?.textContent.trim());
      item.addEventListener("click", () => go(card));
      return {card, item, number, index:i, label};
    });
    const byCard = new Map(entries.map(entry => [entry.card,entry]));
    viewEntries = cards.map(card => byCard.get(card));
    list.replaceChildren(...entries.map((e) => { const li = make("li"); li.append(e.item); return li; }));
    trigger.hidden = grid.hidden || entries.length < 3;
    if (trigger.hidden && dialog.open) dialog.close();
    active = -1;
    sync();
  };

  let pending = false, shown = false;
  const sync = () => {
    pending = false;
    const show = window.scrollY > Math.min(400, window.innerHeight * .65);
    if (show !== shown) { shown = show; top.classList.toggle("is-visible", show); top.tabIndex = show ? 0 : -1; }
    if (!entries.length) return;
    const line = offset() + 40;
    // The actual cards still follow the user's selected visual sorting, not the TOC chronology.
    let next = viewEntries[0].index;
    if (window.scrollY > 0) {
      let rowTop = -Infinity;
      viewEntries.forEach(e => {
        const top = e.card.getBoundingClientRect().top;
        // A desktop row can have several cards at the same height; use its first card.
        if (top <= line && top > rowTop + 2) { rowTop = top; next = e.index; }
      });
    }
    if (window.scrollY > 0 && Math.ceil(window.scrollY + window.innerHeight) >= root.scrollHeight - 2) next = viewEntries[viewEntries.length - 1].index;
    if (next === active) return;
    entries[active]?.item.removeAttribute("aria-current");
    active = next;
    entries[active].item.setAttribute("aria-current", "location");
    count.textContent = entries[active].number + "/" + total;
    status.textContent = t.current + ": " + entries[active].label;
  };
  const schedule = () => { if (!pending) { pending = true; requestAnimationFrame(sync); } };
  /* 검색·필터·정렬로 카드가 바뀌면 목차도 다시 만든다. */
  let queued = false;
  if (grid) new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; build(); }); } })
    .observe(grid, {childList:true, attributes:true, attributeFilter:["hidden","data-toc-total"]});
  window.addEventListener("scroll", schedule, {passive:true});
  window.addEventListener("resize", schedule, {passive:true});
  if (grid) build(); else buildPage();
  sync();
})();
