/* SSS Robotics — Research Gallery v2 (public).
   Data: GET /api/gallery/albums (published only); /data/gallery.json is the 404 preview fallback.
   Deep links: ?album=<id>&media=<index in the album's full media list> (used by homepage cards). */
(() => {
  "use strict";
  const doc = document, root = doc.documentElement;
  const en = root.lang.startsWith("en"), tr = (ko, enText) => (en ? enText : ko);
  const $ = (s) => doc.querySelector(s);
  const grid = $("#gallery-grid"), status = $("#gallery-status"), dialog = $("#gallery-dialog"), stage = $("#gallery-media");
  if (!grid || !dialog || !stage) return;
  // Preserve the canonical crawlable links when replacing static HTML with live cards.
  const albumPages = new Map([...grid.querySelectorAll("a.gx-static-card[data-album-id]")].map(link => [link.dataset.albumId, link.getAttribute("href")]));
  const albumArticles = new Map([...grid.querySelectorAll("a.gx-static-card[data-article]")].map(link => [link.dataset.albumId, link.dataset.article]));
  /* Browsers refuse Fullscreen on a <dialog> ("Dialog elements are invalid"), so the viewer's content lives in
     an inner frame that can go full screen while the modal dialog stays open behind it. */
  const viewerFrame = doc.createElement("div");
  viewerFrame.className = "gx-viewer-frame";
  viewerFrame.append(...dialog.childNodes);
  dialog.append(viewerFrame);

  const ui = {
    title: $("#gallery-title"), meta: $("#gallery-meta"), albumDescription: $("#gallery-album-description"), albumDescriptionWrap: $("#gallery-album-description-wrap"), caption: $("#gallery-caption"), captionLabel: $("#gallery-caption-label"), captionWrap: $("#gallery-caption-wrap"), related: $("#gallery-related"),
    position: $("#gallery-position"), prev: $("#gallery-prev"), next: $("#gallery-next"), close: $("#gallery-close"),
    zoomIn: $("#gallery-zoom-in"), zoomOut: $("#gallery-zoom-out"), full: $("#gallery-fullscreen"), thumbs: $("#gallery-thumbs"),
    search: $("#gallery-search"), sort: $("#gallery-sort"), reset: $("#gallery-reset"), state: $("#gallery-state")
  };
  const reduceMotion = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  const number = new Intl.NumberFormat(en ? "en-US" : "ko-KR");

  /* ---------- helpers ---------- */
  const localized = (v) => (typeof v === "string" ? v : v?.[en ? "en" : "ko"] || v?.ko || v?.en || "");
  const safeURL = (v) => {
    try {
      const u = new URL(v, location.origin);
      return typeof v === "string" && (u.origin === location.origin || u.protocol === "https:") && !u.username && !u.password ? u.href : null;
    } catch { return null; }
  };
  const elem = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  /* Transparent layer over photos: in-app WebViews (KakaoTalk, Naver, Instagram) decide on their native
     "save image" menu from the element under the finger, so a long press must land on this, not the <img>. */
  const shield = () => { const s = elem("span", "gx-shield"); s.setAttribute("aria-hidden", "true"); return s; };
  /* Static, trusted SVG markup only (never user data). */
  const svgCache = new Map();
  const svg = (d) => {
    let node = svgCache.get(d);
    if (!node) { const t = doc.createElement("template"); t.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>"; node = t.content.firstChild; svgCache.set(d, node); }
    return node.cloneNode(true);
  };
  const ICON = {
    empty: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17 5-4.5 3.5 3 2.5-2 4 3.5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    error: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5M12 16.2v.3"/>',
    photo: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17 5-4.5 3.5 3 2.5-2 4 3.5"/>',
    play: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>'
  };
  const CATEGORY = {
    simulation: tr("시뮬레이션", "Simulation"), robotics: tr("실물 로봇", "Robotics"),
    research: tr("연구 활동", "Research"), events: tr("현장·행사", "Events")
  };
  const TYPE_LABEL = { photo: tr("사진", "Photo"), video: tr("영상", "Video"), youtube: "YouTube" };
  const fmtDate = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") ? d.replaceAll("-", ".") : "");
  const norm = (s) => String(s || "").normalize("NFKC").toLocaleLowerCase();
  const isVideo = (m) => m.type === "video" || m.type === "youtube";
  const validItem = (m) => m && ((["photo", "video"].includes(m.type) && safeURL(m.src)) || (m.type === "youtube" && /^[A-Za-z0-9_-]{11}$/.test(m.id || "")));
  const ytThumb = (id, size) => "https://i.ytimg.com/vi/" + id + "/" + size + ".jpg";

  /* ---------- explorer state ---------- */
  const DEFAULT = { category: "all", type: "all", q: "", sort: "newest" };
  const filter = { ...DEFAULT };
  let albums = [], newest = [], oldest = [];
  const cards = new Map(); // album id -> card element (built once, reused across filters)

  const matchesType = (m) => filter.type === "all" || (filter.type === "photo" ? m.type === "photo" : filter.type === "video" ? isVideo(m) : m.type === "youtube");
  const visibleAlbums = () => {
    const q = norm(filter.q.trim());
    const ordered = filter.sort === "oldest" ? oldest : newest;
    return ordered.filter((a) => (filter.category === "all" || a.category === filter.category) && (filter.type === "all" || a.media.some(matchesType)) && (!q || a.searchText.includes(q)));
  };

  function coverOf(a) {
    const photo = a.media.find((m) => m.type === "photo"), yt = a.media.find((m) => m.type === "youtube");
    const video = a.media.find((m) => m.type === "video" && safeURL(m.poster || m.thumb));
    const videoOnly = a.media.length > 0 && a.media.every(isVideo);
    /* Video-only albums should lead with a real media still. Mixed albums retain their selected photo cover. */
    if (videoOnly) {
      return (video && safeURL(video.poster || video.thumb))
        || (yt ? ytThumb(yt.id, "hqdefault") : null)
        || safeURL(a.cover)
        || null;
    }
    return safeURL(a.cover)
      || (photo && safeURL(photo.thumb || photo.src))
      || (yt ? ytThumb(yt.id, "hqdefault") : null)
      || (video && safeURL(video.poster || video.thumb))
      || null;
  }
  function coverMediaIndex(a, media) {
    const cover = coverOf(a);
    if (!cover) return 0;
    const mediaKey = (value) => {
      const url = safeURL(value);
      if (!url) return "";
      try { const parsed = new URL(url); return parsed.origin + parsed.pathname; } catch { return ""; }
    };
    const coverKey = mediaKey(cover);
    if (coverKey) {
      const match = media.findIndex((m) => {
        const sources = m.type === "photo" ? [m.src, m.thumb] : m.type === "video" ? [m.poster, m.thumb] : [];
        return sources.some((src) => mediaKey(src) === coverKey);
      });
      if (match >= 0) return match;
    }
    const youtube = cover.match(/^https:\/\/i\.ytimg\.com\/vi\/([A-Za-z0-9_-]{11})\//);
    if (youtube) {
      const match = media.findIndex((m) => m.type === "youtube" && m.id === youtube[1]);
      if (match >= 0) return match;
    }
    return 0;
  }

  function fallbackCard(album, pending = false) {
    const hasVideo = (album?.media || []).some((m) => m.type === "video");
    const f = elem("span", "gx-card-fallback" + (hasVideo ? " is-video" : "") + (pending ? " is-pending" : ""));
    f.append(svg(hasVideo ? ICON.play : ICON.empty));
    f.append(elem("span", "gx-card-fallback-label", hasVideo ? tr("영상 앨범", "VIDEO ALBUM") : "SSS / MEDIA"));
    if (album?.date) f.append(elem("time", "gx-card-fallback-date", fmtDate(album.date)));
    const title = localized(album?.title);
    if (title) f.append(elem("strong", "gx-card-fallback-title", title));
    return f;
  }
  function fallback(mediaBox, album) {
    mediaBox.classList.remove("is-loading", "has-video-placeholder");
    mediaBox.classList.add("is-fallback");
    mediaBox.querySelector("img")?.remove();
    mediaBox.querySelector(".gx-shield")?.remove();
    mediaBox.querySelector(".gx-card-fallback")?.remove();
    mediaBox.prepend(fallbackCard(album));
  }

  function buildCard(a, i) {
    const hasPhotos = Number(a.photos) > 0, hasVideos = Number(a.videos) > 0;
    const canonical = albumPages.get(a.id);
    const card = elem(canonical ? "a" : "button", "gallery-card");
    if (canonical) card.href = canonical; else card.type = "button";
    card.dataset.albumId = a.id;
    // All albums use static, lazy-loaded covers. Never decode or play a video in the grid.
    const box = elem("span", "gx-card-media");
    const cover = coverOf(a);
    if (cover) {
      box.classList.add("is-loading");
      const img = elem("img");
      img.alt = ""; img.decoding = "async"; img.width = 800; img.height = 500;
      if (!cover.startsWith("https://i.ytimg.com/")) { img.dataset.gxProtect = "1"; img.draggable = false; }
      img.loading = i === 0 ? "eager" : "lazy";
      if (i === 0) img.fetchPriority = "high";
      img.addEventListener("load", () => { box.classList.remove("is-loading"); box.classList.add("is-ready"); }, { once: true });
      img.addEventListener("error", () => fallback(box, a), { once: true });
      box.append(img);
      img.src = cover;
      /* The static card already loaded this cover: show it at once instead of fading in again. */
      if (img.complete && img.naturalWidth) { box.classList.remove("is-loading"); box.classList.add("is-ready"); }
      if (img.dataset.gxProtect) box.append(shield());
    } else fallback(box, a);
    card.append(box);
    /* Category, date and the open icon live in the card's info area, never over the photo,
       so they cannot collide with the watermark wherever the admin places it. */
    const body = elem("span", "gx-card-body");
    const meta = elem("span", "gx-card-meta");
    meta.append(elem("span", "gx-card-cat", CATEGORY[a.category] || tr("연구", "Research")));
    if (a.date) { const t = elem("time", "gx-card-date", fmtDate(a.date)); t.dateTime = a.date; meta.append(t); }
    const open = elem("span", "gx-card-open", "↗"); open.setAttribute("aria-hidden", "true");
    meta.append(open);
    body.append(meta);
    const kindClass = hasPhotos && hasVideos ? "is-mixed" : hasVideos ? "is-video" : "is-photo";
    const kindText = hasPhotos && hasVideos ? tr("사진 + 영상", "PHOTO + VIDEO") : hasVideos ? tr("영상 앨범", "VIDEO ALBUM") : tr("사진 앨범", "PHOTO ALBUM");
    card.dataset.kind = kindClass.slice(3); // photo | video | mixed: colours in project-collection.css
    const kind = elem("span", "gx-card-kind " + kindClass);
    if (hasPhotos && hasVideos) kind.append(svg(ICON.photo), svg(ICON.play));
    else kind.append(svg(hasVideos ? ICON.play : ICON.photo));
    kind.append(elem("span", "", kindText));
    body.append(kind);
    body.append(elem("strong", "gx-card-title", localized(a.title)));
    const desc = localized(a.description);
    if (desc) body.append(elem("span", "gx-card-desc", desc));
    const counts = elem("span", "gx-card-counts");
    if (a.photos) counts.append(elem("span", "gx-badge is-photo", tr("사진 ", "") + a.photos + tr("", a.photos === 1 ? " photo" : " photos")));
    if (a.videos) counts.append(elem("span", "gx-badge is-video", tr("영상 ", "") + a.videos + tr("", a.videos === 1 ? " video" : " videos")));
    body.append(counts);
    card.append(body);
    card.addEventListener("click", (event) => {
      if (canonical && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
      if (canonical) event.preventDefault();
      openAlbum(a, card, undefined, true);
    });
    if (canonical) card.addEventListener("keydown", event => { if (event.key === " ") { event.preventDefault(); card.click(); } });
    return card;
  }

  function stateBlock(kind) {
    const s = ui.state;
    if (!s) return;
    if (!kind) { s.hidden = true; s.replaceChildren(); return; }
    const conf = {
      empty: [ICON.empty, tr("아직 공개된 연구 앨범이 없습니다", "No albums published yet"), tr("첫 연구 기록을 준비하고 있습니다. 기술 아카이브에서 진행 중인 연구를 먼저 확인해 보세요.", "The first research album is being prepared. Explore the technical archive in the meantime.")],
      none: [ICON.search, tr("조건에 맞는 앨범이 없습니다", "No matching albums"), tr("검색어를 바꾸거나 필터를 초기화해 보세요.", "Try another keyword or reset the filters.")],
      error: [ICON.error, tr("앨범을 불러오지 못했습니다", "Albums could not be loaded"), tr("네트워크 상태를 확인한 뒤 다시 시도해 주세요.", "Check your connection and try again.")]
    }[kind];
    s.className = "gx-state" + (kind === "error" ? " is-error" : "");
    const btn = elem("button", "gx-btn", kind === "error" ? tr("다시 시도", "Try again") : kind === "none" ? tr("필터 초기화", "Reset filters") : "");
    btn.type = "button";
    btn.addEventListener("click", kind === "error" ? load : resetFilters);
    const nodes = [svg(conf[0]), elem("strong", "", conf[1]), elem("p", "", conf[2])];
    if (kind === "empty") { const a = elem("a", "gx-btn", tr("기술 아카이브 보기", "View the archive")); a.href = en ? "/en/archive/" : "/archive/"; nodes.push(a); }
    else nodes.push(btn);
    s.replaceChildren(...nodes);
    s.hidden = false;
  }

  const isFiltered = () => Object.keys(DEFAULT).some((k) => filter[k] !== DEFAULT[k]);

  function render() {
    const list = visibleAlbums();
    /* Minimal DOM diff: reuse built cards, only move/remove what changed (no image reloads). */
    const wanted = list.map((a) => cards.get(a.id)), keep = new Set(wanted);
    if (!grid.firstElementChild || grid.querySelector(".gx-skeleton,.gx-static-card")) {
      grid.replaceChildren(...wanted);
    } else {
      for (const child of [...grid.children]) if (!keep.has(child)) child.remove();
      wanted.forEach((card, i) => { if (grid.children[i] !== card) grid.insertBefore(card, grid.children[i] || null); });
    }
    grid.hidden = !list.length;
    grid.removeAttribute("aria-busy");
    if (!albums.length) {
      status.textContent = tr("등록된 연구 사진과 영상이 아직 없습니다. 첫 연구 앨범을 준비 중입니다.", "No research media has been published yet.");
      stateBlock("empty");
    } else if (!list.length) {
      status.textContent = tr("조건에 맞는 앨범이 없습니다.", "No matching albums.");
      stateBlock("none");
    } else {
      status.textContent = isFiltered()
        ? tr(list.length + "개 앨범 · 전체 " + albums.length + "개", list.length + " of " + albums.length + " albums")
        : tr(list.length + "개 앨범", list.length + (list.length === 1 ? " album" : " albums"));
      stateBlock(null);
    }
    if (ui.reset) ui.reset.hidden = !isFiltered() || !albums.length;
  }

  function syncControls() {
    doc.querySelectorAll("[data-category]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.category === filter.category)));
    doc.querySelectorAll("[data-type]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.type === filter.type)));
    if (ui.search && ui.search.value !== filter.q) ui.search.value = filter.q;
    if (ui.sort) ui.sort.value = filter.sort;
  }
  function resetFilters() { Object.assign(filter, DEFAULT); syncControls(); render(); ui.search?.focus(); }

  function updateStats() {
    const totals = { albums: albums.length, photos: 0, videos: 0 };
    for (const a of albums) { totals.photos += a.photos; totals.videos += a.videos; }
    doc.querySelectorAll("[data-stat]").forEach((n) => { n.textContent = number.format(totals[n.dataset.stat] || 0); });
  }

  /* ---------- viewer ---------- */
  const MAX_ZOOM = 4;
  let active = null, source = null, index = 0, opener = null, savedScroll = 0;
  const view = { scale: 1, x: 0, y: 0 };
  let frame = 0, thumbTimer = 0, warmTimer = 0;

  const currentImg = () => (stage.classList.contains("is-photo") ? stage.querySelector("img") : null);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function paint() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const img = currentImg();
      if (img) img.style.transform = view.scale === 1 && !view.x && !view.y ? "" : "translate3d(" + view.x + "px," + view.y + "px,0) scale(" + view.scale + ")";
      stage.classList.toggle("is-zoomed", view.scale > 1);
      const photo = !!img;
      ui.zoomIn.disabled = !photo || view.scale >= MAX_ZOOM;
      ui.zoomOut.disabled = !photo || view.scale <= 1;
    });
  }
  function clampPan() {
    const img = currentImg();
    if (!img) return;
    const mx = Math.max(0, (img.offsetWidth * view.scale - stage.clientWidth) / 2);
    const my = Math.max(0, (img.offsetHeight * view.scale - stage.clientHeight) / 2);
    view.x = clamp(view.x, -mx, mx); view.y = clamp(view.y, -my, my);
  }
  /* Zoom keeping the point (px,py) — relative to the stage centre — fixed on screen. */
  function zoomTo(scale, px = 0, py = 0) {
    const s = clamp(scale, 1, MAX_ZOOM), k = s / view.scale;
    view.x = px - (px - view.x) * k; view.y = py - (py - view.y) * k; view.scale = s;
    if (s === 1) { view.x = 0; view.y = 0; } else clampPan();
    paint();
  }
  function toggleZoomAt(cx, cy) {
    const [px, py] = stagePoint(cx, cy);
    zoomTo(view.scale > 1 ? 1 : 2.5, px, py);
  }
  function resetZoom() { view.scale = 1; view.x = 0; view.y = 0; paint(); }
  const stagePoint = (cx, cy) => { const r = stage.getBoundingClientRect(); return [cx - r.left - r.width / 2, cy - r.top - r.height / 2]; };

  let vguardRO = null;
  function releaseMedia() {
    vguardRO?.disconnect(); vguardRO = null;
    stage.querySelectorAll("video").forEach((v) => { try { v.pause(); v.removeAttribute("src"); v.load(); } catch {} });
    stage.replaceChildren();
    stage.className = "gx-media";
  }

  function buildThumbs() {
    clearTimeout(thumbTimer);
    ui.thumbs.replaceChildren();
    if (active.media.length < 2) return;
    active.media.forEach((m, i) => {
      const b = elem("button", "gx-thumb");
      b.type = "button";
      b.setAttribute("aria-label", (i + 1) + " / " + active.media.length + " · " + TYPE_LABEL[m.type]);
      const src = m.type === "photo" ? safeURL(m.thumb || m.src) : m.type === "youtube" ? ytThumb(m.id, "default") : safeURL(m.poster);
      if (src) { const img = elem("img"); img.alt = ""; img.decoding = "async"; img.width = 72; img.height = 46; img.dataset.src = src; if (m.type !== "youtube") { img.dataset.gxProtect = "1"; img.draggable = false; } img.addEventListener("error", () => img.remove(), { once: true }); b.append(img); if (m.type !== "youtube") b.append(shield()); }
      if (m.type !== "photo") b.append(elem("span", "", m.type === "youtube" ? "▶ YT" : "▶"));
      b.addEventListener("click", () => go(i));
      ui.thumbs.append(b);
    });
    /* Thumbnails decode after the main item has painted, so opening the viewer stays light. */
    const strip = ui.thumbs;
    const opened=active;
    thumbTimer=setTimeout(()=>requestAnimationFrame(()=>{if(active!==opened||!dialog.open)return;strip.querySelectorAll("img[data-src]").forEach(img=>{img.src=img.dataset.src;img.removeAttribute("data-src")})}),350);
  }

  /* History: opening the viewer adds exactly one entry (pushState), so Back closes it and returns to the list,
     including deep links from homepage cards or shared URLs. Moving between photos only replaces that entry.
     The close button, Escape and the backdrop go Back through the same entry: no duplicates, no dead entries. */
  const VIEWER_KEY = "sssGalleryViewer", LIST_KEY = "sssGalleryList";
  const isViewerEntry = () => !!(history.state && history.state[VIEWER_KEY]);
  let closingFromHistory = false;
  // Same-tab homepage and project collection deep links already have a parent entry.
  // Preserve gallery-list history only when the visitor entered the gallery explorer itself.
  let projectEntry = false;
  try {
    const ref = new URL(document.referrer);
    const query = new URLSearchParams(location.search);
    const fromProject = /^\/(?:en\/)?projects\/(?:index\.html)?$/.test(ref.pathname);
    const fromHome = /^\/(?:en\/)?(?:index\.html)?$/.test(ref.pathname);
    const fromAlbumPage = /^\/(?:en\/)?gallery\/[a-z0-9-]+\/$/.test(ref.pathname);
    const fromFilm = query.get("entry") === "project-film" && fromHome;
    projectEntry = history.length > 1 && ref.origin === location.origin &&
      (fromProject || fromHome || fromFilm || fromAlbumPage) && query.has("album");
  } catch {}

  const urlWith = (fn) => { const u = new URL(location.href); fn(u.searchParams); return u.pathname + u.search + u.hash; };
  function syncURL(clear) {
    try {
      const listURL = urlWith((q) => { q.delete("album"); q.delete("media"); q.delete("entry"); });
      const listState = { ...(history.state || {}), [VIEWER_KEY]: false, [LIST_KEY]: { filter: { ...filter }, scroll: savedScroll } };
      if (clear || !active) { history.replaceState(listState, "", listURL); return; }
      const viewerURL = urlWith((q) => { q.delete("entry"); q.set("album", source.id); q.set("media", String(Math.max(0, source.media.indexOf(active.media[index])))); });
      if (isViewerEntry()) { if (viewerURL !== location.pathname + location.search + location.hash) history.replaceState(history.state, "", viewerURL); return; }
      if (projectEntry) {
        projectEntry = false;
        history.replaceState({ ...(history.state || {}), [VIEWER_KEY]: true }, "", viewerURL);
        return;
      }
      history.replaceState(listState, "", listURL);           // the list entry remembers filters and scroll
      history.pushState({ [VIEWER_KEY]: true }, "", viewerURL); // one entry for the open viewer
    } catch {}
  }

  function renderMedia() {
    if (!active) return;
    const m = active.media[index], total = active.media.length;
    clearTimeout(warmTimer);
    releaseMedia();
    view.scale = 1; view.x = 0; view.y = 0;
    ui.title.textContent = localized(active.title);
    ui.meta.textContent = [CATEGORY[active.category], fmtDate(active.date), TYPE_LABEL[m.type]].filter(Boolean).join(" · ");
    ui.albumDescription.textContent = localized(active.description);
    ui.albumDescriptionWrap.hidden = !ui.albumDescription.textContent;
    ui.caption.textContent = localized(m.caption);
    ui.captionLabel.textContent = m.type === "photo" ? tr("사진 설명", "Photo description") : tr("미디어 설명", "Media description");
    if (m.thirdParty) ui.caption.append(elem("span", "gx-rights-note", tr("외부 저작물 · 권리는 해당 저작권자에게 있습니다", "Third-party content · rights remain with the respective owner")));
    ui.captionWrap.hidden = !ui.caption.textContent && !m.thirdParty;
    ui.position.textContent = (index + 1) + " / " + total;
    ui.prev.disabled = total < 2;
    ui.next.disabled = total < 2;
    // The album's own page shows every photo at once, with captions.
    const page = albumPages.get(active.id);
    ui.whole.hidden = !page;
    if (page) { ui.whole.href = page; ui.whole.firstChild.textContent = source.photos ? tr("전체 사진 보기", "View all photos") : tr("앨범 전체 보기", "View full album"); ui.whole.firstChild.textContent += " "; }
    ui.related.hidden = true;
    const link = (!en && localized(active.archive)) || albumArticles.get(active.id) || localized(active.archive);
    try { const u = new URL(link, location.origin); if (link && u.origin === location.origin && /^\/(en\/)?archive\//.test(u.pathname)) { ui.related.href = u.href; ui.related.hidden = false; } } catch {}

    let node;
    if (m.type === "photo") {
      stage.classList.add("is-photo");
      node = elem("img");
      node.alt = localized(m.alt) || localized(active.title);
      node.decoding = "async";
      node.draggable = false;
      node.dataset.gxProtect = "1";
      node.addEventListener("error", () => { if (node.isConnected) node.replaceWith(elem("p", "gx-media-error", tr("이미지를 불러오지 못했습니다.", "The image could not be loaded."))); }, { once: true });
      node.src = safeURL(m.src);
    } else if (m.type === "video") {
      node = elem("video");
      node.controls = true; node.preload = "metadata"; node.playsInline = true;
      // Grid cards remain static; only the opened viewer starts playback, muted for browser policy.
      node.autoplay = true; node.volume = 0.1; node.muted = true;
      node.setAttribute("controlslist", "nodownload noremoteplayback");
      node.disablePictureInPicture = true; node.disableRemotePlayback = true;
      node.draggable = false; node.dataset.gxProtect = "1";
      if (safeURL(m.poster)) node.poster = safeURL(m.poster);
      node.src = safeURL(m.src);
      if (safeURL(m.captions)) { const t = elem("track"); t.kind = "captions"; t.src = safeURL(m.captions); t.srclang = en ? "en" : "ko"; t.label = tr("자막", "Captions"); node.append(t); }
    } else {
      /* Created only when this item is shown (never on page load). */
      node = elem("iframe");
      if (m.orientation === "portrait") node.classList.add("is-portrait");
      node.src = "https://www.youtube-nocookie.com/embed/" + m.id;
      node.title = localized(m.caption) || localized(active.title) || "YouTube";
      node.allowFullscreen = true;
      node.referrerPolicy = "strict-origin-when-cross-origin";
      node.setAttribute("allow", "fullscreen; encrypted-media; picture-in-picture");
    }
    stage.append(node);
    if (m.type === "photo") stage.append(shield());
    else if (m.type === "video") {
      stage.classList.add("is-video");
      guardVideo(node);
      node.play().catch(() => {});
    }
    paint();
    ui.thumbs.querySelectorAll(".gx-thumb").forEach((t, i) => {
      t.setAttribute("aria-current", String(i === index));
      if (i === index && dialog.open) t.scrollIntoView({ block: "nearest", inline: "center", behavior: reduceMotion.matches ? "auto" : "smooth" });
    });
    /* Warm the neighbouring photos only after the current item is ready, so they never compete. */
    const neighbours = total > 1
      ? [active.media[(index + 1) % total], active.media[(index + total - 1) % total]].filter((p) => p?.type === "photo")
      : [];
    const opened=active,position=index;
    const warm=()=>{if(active!==opened||index!==position||!dialog.open)return;neighbours.forEach(p=>{const pre=new Image();pre.decoding="async";pre.src=safeURL(p.src)})};
    if(neighbours.length){if(m.type==="photo"&&!node.complete)node.addEventListener("load",warm,{once:true});else warmTimer=setTimeout(warm,300);}
    syncURL(false);
  }

  function go(i) { if (active && i >= 0 && i < active.media.length && i !== index) { index = i; renderMedia(); } }
  const move = (d) => {
    if (!active || !active.media.length) return;
    const total = active.media.length;
    go((index + d + total) % total);
  };

  ui.whole = ui.related.cloneNode(true); // same look as the related-note link
  ui.whole.removeAttribute("id");
  ui.whole.hidden = true;
  const links = elem("div", "gx-links");
  ui.related.before(links);
  links.append(ui.related, ui.whole);

  function openAlbum(a, from, start, filtered) {
    const media = filtered ? a.media.filter(matchesType) : a.media;
    if (!media.length) return;
    source = a; active = { ...a, media }; index = clamp(start == null ? coverMediaIndex(a, media) : start, 0, media.length - 1);
    doc.dispatchEvent(new CustomEvent("sss:gallery-album-open", { detail: { album: a } }));
    opener = from || doc.activeElement;
    const opening = !dialog.open;
    if (opening) savedScroll = window.scrollY;
    buildThumbs();
    renderMedia();
    if (opening) {
      root.classList.add("gx-lock");
      dialog.showModal();
      ui.close.focus({ preventScroll: true });
      ui.thumbs.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
    }
  }

  function onClose() {
    if (doc.fullscreenElement && dialog.contains(doc.fullscreenElement)) doc.exitFullscreen?.().catch(() => {});
    releaseMedia();
    ui.thumbs.replaceChildren();
    const id = source?.id;
    active = null; source = null;
    root.classList.remove("gx-lock");
    if (Math.abs(window.scrollY - savedScroll) > 1) {
      /* The site sets html{scroll-behavior:smooth}; restore instantly so the page does not visibly jump. */
      const prev = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      window.scrollTo(0, savedScroll);
      root.style.scrollBehavior = prev;
    }
    if (closingFromHistory) closingFromHistory = false;          // Back/Forward already moved the entry
    else if (isViewerEntry()) history.back();                    // button / Escape / backdrop: leave via the same entry
    else syncURL(true);
    const target = opener?.isConnected ? opener : id ? grid.querySelector('[data-album-id="' + CSS.escape(id) + '"]') : null;
    target?.focus?.({ preventScroll: true });
    opener = null;
  }

  /* Pointer gestures on photos: swipe (scale 1), pan (zoomed), pinch, double-tap zoom. */
  const pointers = new Map();
  let gesture = null, lastTap = 0, tapToggled = false; // tapToggled: this double-tap already zoomed, skip its dblclick
  stage.addEventListener("pointerdown", (e) => {
    if (!currentImg() || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (!lastTap) tapToggled = false; // a new gesture begins
    if (e.pointerType === "mouse") e.preventDefault(); // stop native image drag/selection (Firefox); click & dblclick still fire
    try { stage.setPointerCapture?.(e.pointerId); } catch {} // can throw for unknown/synthetic pointers
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [p1, p2] = [...pointers.values()];
      gesture = { type: "pinch", d: Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1, s: view.scale, x: view.x, y: view.y };
    } else if (pointers.size === 1) {
      gesture = { type: view.scale > 1 ? "pan" : "swipe", sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
      if (view.scale > 1) stage.classList.add("is-panning");
    }
  });
  stage.addEventListener("pointermove", (e) => {
    if (!gesture || !pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.type === "pinch" && pointers.size >= 2) {
      const [p1, p2] = [...pointers.values()];
      const [mx, my] = stagePoint((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
      view.x = gesture.x; view.y = gesture.y; view.scale = gesture.s;
      zoomTo(gesture.s * Math.hypot(p1.x - p2.x, p1.y - p2.y) / gesture.d, mx, my);
      return;
    }
    const dx = e.clientX - gesture.sx, dy = e.clientY - gesture.sy;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) gesture.moved = true;
    if (gesture.type === "pan") { view.x = gesture.vx + dx; view.y = gesture.vy + dy; clampPan(); paint(); }
    else if (gesture.type === "swipe" && Math.abs(dx) > Math.abs(dy)) { view.x = dx * 0.35; paint(); }
  });
  const endPointer = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    stage.classList.remove("is-panning");
    if (!gesture) return;
    if (gesture.type === "pinch") {
      if (pointers.size === 1 && view.scale > 1) { const p = [...pointers.values()][0]; gesture = { type: "pan", sx: p.x, sy: p.y, vx: view.x, vy: view.y, moved: true }; }
      else if (!pointers.size) gesture = null;
      return;
    }
    const dx = e.clientX - gesture.sx, dy = e.clientY - gesture.sy, g = gesture;
    gesture = null;
    if (g.type === "swipe") {
      view.x = 0;
      if (e.type !== "pointercancel" && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) { move(dx < 0 ? 1 : -1); return; }
      paint();
    }
    if (!g.moved && e.type === "pointerup") {
      const now = Date.now();
      if (now - lastTap < 320) { lastTap = 0; tapToggled = true; toggleZoomAt(e.clientX, e.clientY); }
      else lastTap = now;
    }
  };
  stage.addEventListener("dragstart", (e) => e.preventDefault());
  stage.addEventListener("pointerup", endPointer);
  /* Native dblclick as a backup; the debounce stops engines that fire both paths from toggling twice. */
  stage.addEventListener("dblclick", (e) => {
    if (!currentImg()) return;
    e.preventDefault();
    if (tapToggled) { tapToggled = false; return; }
    toggleZoomAt(e.clientX, e.clientY);
  });
  stage.addEventListener("pointercancel", endPointer);
  stage.addEventListener("wheel", (e) => {
    if (!currentImg()) return;
    e.preventDefault();
    const [px, py] = stagePoint(e.clientX, e.clientY);
    zoomTo(view.scale * Math.exp(-clamp(e.deltaY, -120, 120) * 0.0025), px, py);
  }, { passive: false });

  /* Controls — each listener registered exactly once. */
  ui.prev.addEventListener("click", () => move(-1));
  ui.next.addEventListener("click", () => move(1));
  ui.close.addEventListener("click", () => dialog.close());
  ui.zoomIn.addEventListener("click", () => zoomTo(view.scale * 1.5));
  ui.zoomOut.addEventListener("click", () => zoomTo(view.scale / 1.5));
  dialog.addEventListener("close", onClose);
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  let volumeHudTimer = 0;
  function showVolumeHud(video) {
    let hud = stage.querySelector(".gx-vvolume-hud");
    if (!hud) {
      hud = elem("div", "gx-vvolume-hud");
      hud.setAttribute("role", "status");
      hud.setAttribute("aria-live", "polite");
      const icon = elem("span", "gx-vvolume-icon");
      const label = elem("span", "gx-vvolume-label");
      const track = elem("span", "gx-vvolume-track");
      const fill = elem("span", "gx-vvolume-fill");
      track.append(fill);
      hud.append(icon, label, track);
      stage.append(hud);
    }
    const percent = video.muted ? 0 : Math.round(video.volume * 100);
    const label = hud.querySelector(".gx-vvolume-label");
    label.textContent = tr("음량 ", "Volume ") + percent + "%";
    hud.setAttribute("aria-label", label.textContent + (video.muted ? tr(" · 음소거", " · muted") : ""));
    hud.querySelector(".gx-vvolume-icon").replaceChildren(svg(video.muted ? VICON.mute : VICON.sound));
    hud.querySelector(".gx-vvolume-fill").style.width = percent + "%";
    hud.classList.toggle("is-muted", video.muted);
    hud.classList.remove("is-visible");
    void hud.offsetWidth;
    hud.classList.add("is-visible");
    clearTimeout(volumeHudTimer);
    volumeHudTimer = setTimeout(() => hud?.classList.remove("is-visible"), 1300);
  }

  dialog.addEventListener("keydown", (e) => {
    const k = e.key, video = stage.querySelector("video");
    if (stage.classList.contains("is-video")) {
      if (k === "Escape") { e.preventDefault(); if (doc.fullscreenElement) doc.exitFullscreen().catch(() => {}); setImmersive(false); dialog.close(); return; }
      if (video) {
        if (k === " " || k === "Spacebar") {
          e.preventDefault();
          if (video.paused || video.ended) video.play().catch(() => {}); else video.pause();
          return;
        }
        /* Use the physical key code for letter shortcuts. e.key follows the active input layout,
           so the F key arrives as a Hangul character while Korean input is selected. */
        if (e.code === "KeyF" || k.toLowerCase() === "f") { e.preventDefault(); toggleFull(); return; }
        if (k === "ArrowLeft" || k === "ArrowRight") {
          e.preventDefault();
          if (Number.isFinite(video.duration)) {
            const wasPlaying = !video.paused && !video.ended;
            video.currentTime = clamp(video.currentTime + (k === "ArrowLeft" ? -5 : 5), 0, video.duration);
            /* Seeking can pause a media element in some browsers. Preserve its previous playback state. */
            if (wasPlaying) {
              const resume = () => {
                if (dialog.open && stage.querySelector("video") === video && !video.ended) video.play().catch(() => {});
              };
              if (video.seeking) video.addEventListener("seeked", resume, { once: true });
              else video.play().catch(() => {});
            }
          }
          return;
        }
        if (k === "ArrowUp" || k === "ArrowDown") {
          e.preventDefault();
          const delta = k === "ArrowUp" ? 0.05 : -0.05;
          /* A muted element may still carry 100% internally. Start sound gently when unmuting. */
          if (k === "ArrowUp" && video.muted) {
            video.volume = 0.1;
            video.muted = false;
            showVolumeHud(video);
            return;
          }
          const nextVolume = clamp(video.volume + delta, 0, 1);
          if (nextVolume <= 0) {
            video.volume = 0;
            video.muted = true;
          } else {
            video.volume = nextVolume;
            if (k === "ArrowUp") video.muted = false;
          }
          showVolumeHud(video);
          return;
        }
      }
    }
    if (e.target.closest?.("video,iframe,input,select,textarea")) return;
    if (k === "ArrowLeft" || k === "ArrowRight") { e.preventDefault(); move(k === "ArrowLeft" ? -1 : 1); }
    else if (k === "Home" || k === "End") { e.preventDefault(); go(k === "Home" ? 0 : active.media.length - 1); }
    else if ((k === "+" || k === "=") && currentImg()) { e.preventDefault(); zoomTo(view.scale * 1.5); }
    else if (k === "-" && currentImg()) { e.preventDefault(); zoomTo(view.scale / 1.5); }
    else if (k === "0" && currentImg()) { e.preventDefault(); resetZoom(); }
  });
  /* Full screen: the real Fullscreen API where the browser has it for elements (desktop, Android); iPhone Safari
     and some in-app browsers only offer it for a bare <video>, which would drop the protection shield and the
     watermark, so there the viewer fills the screen itself ("immersive" mode). Wide photos and videos also turn the
     phone's screen sideways; upright ones stay upright, where they are larger. */
  const fsEnabled = !!doc.fullscreenEnabled && typeof viewerFrame.requestFullscreen === "function";
  let rotated = false; // full screen entered by turning the phone, so turning it back leaves it
  /* Turned sideways but the browser's bars are still there: it has not allowed real full screen yet. */
  const barsLeft = () => fsEnabled && rotated && !doc.fullscreenElement;
  const isFull = () => doc.fullscreenElement === viewerFrame || (dialog.classList.contains("gx-immersive") && !barsLeft());
  function syncFull() {
    const on = isFull(), label = on ? tr("전체 화면 종료", "Exit full screen") : tr("전체 화면", "Full screen");
    for (const b of [ui.full, stage.querySelector(".gx-vfull")]) if (b) { b.setAttribute("aria-label", label); b.title = label; b.setAttribute("aria-pressed", String(on)); }
  }
  function setImmersive(on) { if (!on) rotated = false; dialog.classList.toggle("gx-immersive", on); syncFull(); }
  function isWideMedia() {
    const m = stage.querySelector("img,video,iframe");
    return !m?.classList.contains("is-portrait") && (m?.naturalWidth || m?.videoWidth || 1) >= (m?.naturalHeight || m?.videoHeight || 1);
  }
  function toggleFull() {
    if (doc.fullscreenElement) { doc.exitFullscreen().catch(() => setImmersive(false)); return; }
    if (barsLeft()) return hideBars();
    if (dialog.classList.contains("gx-immersive")) return setImmersive(false);
    if (!fsEnabled) return setImmersive(true);
    /* Real full screen hides the browser and system bars; the immersive class gives it the media-only layout. */
    viewerFrame.requestFullscreen({ navigationUI: "hide" }).then(() => {
      setImmersive(true);
      if (isWideMedia()) screen.orientation?.lock?.("landscape").catch(() => {});
    }).catch(() => setImmersive(true));
  }
  /* A phone turned sideways fills the screen with the media (same as the archive photo viewer); upright restores
     the normal view. Android also hides the address bar; browsers that refuse get the immersive layout. */
  const phone = matchMedia("(pointer:coarse)"), wide = matchMedia("(orientation:landscape) and (max-height:600px)");
  function hideBars() {
    viewerFrame.requestFullscreen({ navigationUI: "hide" }).then(() => {
      if (!dialog.open || !dialog.classList.contains("gx-immersive")) doc.exitFullscreen().catch(() => {});
    }).catch(() => {});
  }
  function followRotation(sideways, turning) {
    if (!dialog.open || !phone.matches || Math.min(screen.width, screen.height) > 600) return;
    if (!sideways) {
      if (!rotated) return;
      resetZoom();
      if (doc.fullscreenElement === viewerFrame) doc.exitFullscreen().catch(() => {});
      setImmersive(false);
    } else if (!dialog.classList.contains("gx-immersive")) {
      resetZoom();
      rotated = true;
      setImmersive(true);
      if (fsEnabled) hideBars();
    } else if (turning && barsLeft()) hideBars();
  }
  /* Without a recent touch (an album opened straight from the homepage) the address bar may only be hidden during
     the orientation event itself, and the viewport may resize before it: ask again here even if already sideways. */
  screen.orientation?.addEventListener?.("change", () => followRotation(/^landscape/.test(screen.orientation.type), true));
  wide.addEventListener("change", () => followRotation(wide.matches));
  doc.addEventListener("sss:gallery-album-open", () => queueMicrotask(() => followRotation(wide.matches)));
  /* Page opened with the phone already sideways: there is no turn, so the first touch hides the bars. */
  dialog.addEventListener("pointerup", (e) => {
    if (barsLeft() && dialog.open && phone.matches && wide.matches && !e.target.closest?.("#gallery-close,#gallery-fullscreen,.gx-vfull")) hideBars();
  }, true);
  doc.addEventListener("fullscreenchange", () => {
    if (!doc.fullscreenElement) { try { screen.orientation?.unlock?.(); } catch {} setImmersive(false); }
    syncFull();
  });
  /* Escape (and the Android back gesture, which arrives as cancel) leaves immersive mode before closing. */
  dialog.addEventListener("cancel", (e) => { if (dialog.classList.contains("gx-immersive") && !rotated) { e.preventDefault(); setImmersive(false); } });
  dialog.addEventListener("close", () => setImmersive(false));
  if (ui.full) { ui.full.hidden = false; ui.full.addEventListener("click", toggleFull); }
  window.addEventListener("resize", () => { if (view.scale > 1) { clampPan(); paint(); } }, { passive: true });

  /* Filters */
  doc.querySelectorAll("[data-category],[data-type]").forEach((b) => b.addEventListener("click", () => {
    if (b.hasAttribute("data-category")) filter.category = b.dataset.category; else filter.type = b.dataset.type;
    syncControls(); render();
  }));
  let searchTimer = 0;
  ui.search?.addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { filter.q = ui.search.value.slice(0, 80); render(); }, 140); });
  ui.search?.addEventListener("keydown", (e) => { if (e.key === "Escape" && ui.search.value) { e.preventDefault(); ui.search.value = ""; filter.q = ""; render(); } });
  ui.sort?.addEventListener("change", () => { filter.sort = ui.sort.value === "oldest" ? "oldest" : "newest"; render(); });
  ui.reset?.addEventListener("click", resetFilters);

  /* Media protection — gallery photos and self-hosted videos (never YouTube). This is friction, not security:
     the actual protection is server-side (watermarked public photo copies, hotlink-blocked inline media). */
  const protect = { contextmenu: false, longpress: false, drag: false };
  let lastPointer = "mouse";
  const guarded = (e) => e.target instanceof Element && (e.target.matches("img[data-gx-protect], video[data-gx-protect], .gx-shield") || !!e.target.closest(".gx-vguard"));
  doc.addEventListener("pointerdown", (e) => { lastPointer = e.pointerType; }, { passive: true, capture: true });
  doc.addEventListener("contextmenu", (e) => { if (guarded(e) && (protect.contextmenu || (protect.longpress && lastPointer !== "mouse"))) e.preventDefault(); });
  doc.addEventListener("dragstart", (e) => { if (protect.drag && guarded(e)) e.preventDefault(); });
  fetch("/api/gallery/config").then((r) => (r.ok ? r.json() : null)).then((c) => {
    const p = c && c.protect;
    if (!p || p.enabled !== true) return;
    protect.contextmenu = p.contextmenu === true; protect.longpress = p.longpress === true; protect.drag = p.drag === true;
    root.classList.toggle("gx-protect-callout", protect.longpress);
    root.classList.toggle("gx-protect-shield", protect.longpress || protect.contextmenu);
    const v = stage.querySelector("video[data-gx-protect]"); if (v) guardVideo(v);
  }).catch(() => {});

  /* In-app WebViews (KakaoTalk, Naver, Instagram) offer "save video" from the element under the finger, and
     native controls/fullscreen expose the bare <video>. With protection on, a transparent shield covers the
     whole video and our own controls replace the native ones; fullscreen uses the viewer (shield stays). */
  const fmtTime = (t) => { t = Number.isFinite(t) && t > 0 ? Math.floor(t) : 0; const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = String(t % 60).padStart(2, "0"); return h ? h + ":" + String(m).padStart(2, "0") + ":" + s : m + ":" + s; };
  const vbtn = (cls, label) => { const b = elem("button", "gx-vbtn " + cls); b.type = "button"; b.setAttribute("aria-label", label); b.title = label; return b; };
  const VICON = { play: '<path d="m8 5.5 11 6.5-11 6.5z"/>', pause: '<path d="M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z"/>', sound: '<path d="M4.5 9.5h3.5l4.5-4v13l-4.5-4H4.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>', mute: '<path d="M4.5 9.5h3.5l4.5-4v13l-4.5-4H4.5z"/><path d="m15.5 9.5 5 5M20.5 9.5l-5 5"/>', cc: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M10.5 10.3a2.3 2.3 0 1 0 0 3.4M17 10.3a2.3 2.3 0 1 0 0 3.4"/>', full: '<path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/>' };
  /* Video watermark = the photo watermark's lockup (official logo + "S급로봇연구소" in the brand font), drawn
     with the photo compositor's proportions over the rendered video. Position/opacity/size follow the admin
     setting, read from the fingerprint the photo copies carry (?v=wm2.<pos>.<opacity>.<scale>). */
  const WM_LOGO = "/images/optimized/sss-robotics-logo.webp", WM_NAME = "S급로봇연구소";
  const wmFromPhotos = (list, key = "src") => {
    const seen = new Map();
    for (const m of list) { if (m?.type !== "photo") continue; let v = ""; try { v = new URL(safeURL(m[key]) || "", location.origin).searchParams.get("v") || ""; } catch {} const p = /^wm\d+\.(?:(off)|(br|bl|tr|tl)\.(\d{1,3})\.(\d{2,3}))$/.exec(v); if (!p) continue; const k = p[1] ? "off" : p[2] + "." + p[3] + "." + p[4]; seen.set(k, (seen.get(k) || 0) + 1); }
    let best = null, n = 0; for (const [k, c] of seen) if (c > n) { best = k; n = c; }
    if (!best) return null; if (best === "off") return { off: true };
    const [position, opacity, scale] = best.split("."); return { position, opacity: Math.min(100, Math.max(10, +opacity)), scale: Math.min(300, Math.max(30, +scale)) };
  };
  /* Canvas port of the admin compositor's drawWatermark (wm2): logo + title on one layer at full strength,
     soft shadow, fine dark outline on the title, then applied once at the configured opacity. */
  let brandAssets = null;
  const loadBrand = () => brandAssets || (brandAssets = Promise.all([
    new Promise((resolve, reject) => { const i = new Image(); i.decoding = "async"; i.onload = () => resolve(i); i.onerror = reject; i.src = WM_LOGO; }),
    (doc.fonts && doc.fonts.load ? doc.fonts.load("40px SSSBrand", WM_NAME) : Promise.resolve()).catch(() => {})
  ]).then(([logo]) => logo).catch((e) => { brandAssets = null; throw e; }));
  function stampWatermark(ctx, W, H, eff, logo) {
    const tracking = -0.025, fontRatio = 24 / 90, gapRatio = 12 / 90, short = Math.min(W, H), FONT = (n) => n + 'px SSSBrand, "Pretendard Variable", sans-serif';
    let L = Math.max(14, short * 0.06) * eff.scale / 100;
    const measure = (size) => { ctx.font = FONT(size); let w = 0; for (const ch of WM_NAME) w += ctx.measureText(ch).width; return w + tracking * size * (WM_NAME.length - 1); };
    const width = (l) => l + l * gapRatio + measure(l * fontRatio);
    L *= Math.min(1, W * 0.42 / width(L), H * 0.22 / L);
    const font = L * fontRatio, gap = L * gapRatio, tw = measure(font), total = L + gap + tw, m = Math.round(Math.max(8, short * 0.035));
    const x = eff.position[1] === "l" ? m : W - m - total, y = eff.position[0] === "t" ? m : H - m - L;
    const pad = Math.ceil(L * 0.2), layer = doc.createElement("canvas"); layer.width = Math.ceil(total + pad * 2); layer.height = Math.ceil(L + pad * 2);
    const g = layer.getContext("2d"); if (!g) return;
    g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = Math.max(2, L * 0.09); g.shadowOffsetY = Math.max(1, L * 0.02);
    g.drawImage(logo, pad, pad, L, L);
    g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = Math.max(1, L * 0.035); g.shadowOffsetY = 0; g.globalAlpha = 0.55; g.drawImage(logo, pad, pad, L, L); g.restore(); g.drawImage(logo, pad, pad, L, L);
    g.font = FONT(font); g.textBaseline = "middle"; g.fillStyle = "#f1f5ef";
    const text = (stroke) => { let cx = pad + L + gap; for (const ch of WM_NAME) { stroke ? g.strokeText(ch, cx, pad + L / 2) : g.fillText(ch, cx, pad + L / 2); cx += g.measureText(ch).width + tracking * font; } };
    text();
    g.save(); g.shadowColor = "transparent"; g.lineJoin = "round"; g.miterLimit = 2; g.lineWidth = Math.max(1.2, font * 0.11); g.strokeStyle = "rgba(8,14,10,.72)"; text(true); g.restore();
    g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = Math.max(1, font * 0.12); g.shadowOffsetY = 0; text();
    ctx.save(); ctx.globalAlpha = eff.opacity / 100; ctx.drawImage(layer, x - pad, y - pad); ctx.restore();
  }
  function videoWatermark() {
    const eff = wmFromPhotos(active?.media || []) || wmFromPhotos(albums.flatMap((a) => a.media || [])) || { position: "br", opacity: 60, scale: 130 };
    if (eff.off) return null;
    const node = elem("span", "gx-vmark"), logo = elem("img"), name = elem("span", "gx-vmark-name", WM_NAME);
    logo.src = WM_LOGO; logo.alt = ""; logo.draggable = false; logo.decoding = "async";
    node.setAttribute("aria-hidden", "true"); node.style.opacity = String(eff.opacity / 100);
    node.append(logo, name);
    const layout = (W, H, bar) => {
      if (!W || !H) return;
      const short = Math.min(W, H); let L = Math.max(14, short * 0.06) * eff.scale / 100;
      const est = (l) => l + l * 12 / 90 + l * 24 / 90 * WM_NAME.length * 0.94; // logo + gap + title (photo ratios)
      L *= Math.min(1, W * 0.42 / est(L), H * 0.22 / L);
      const m = Math.round(Math.max(8, short * 0.035)), bottom = eff.position[0] === "b";
      Object.assign(node.style, { height: L + "px", gap: L * 12 / 90 + "px", fontSize: L * 24 / 90 + "px", top: bottom ? "auto" : m + "px", bottom: bottom ? (m + bar) + "px" : "auto", left: eff.position[1] === "l" ? m + "px" : "auto", right: eff.position[1] === "l" ? "auto" : m + "px" });
      logo.style.width = logo.style.height = L + "px";
    };
    return { node, layout };
  }
  function guardVideo(v) {
    stage.querySelector(".gx-vguard")?.remove();
    vguardRO?.disconnect(); vguardRO = null;
    const locked = protect.contextmenu || protect.longpress;
    v.controls = !locked; v.classList.toggle("is-guarded", locked);
    /* One layer sized to the rendered video: always carries the brand watermark (same lockup as photos);
       with protection on it also holds the shield and our own controls. */
    const g = elem("div", "gx-vguard" + (locked ? "" : " is-open")), wm = videoWatermark();
    if (wm) g.append(wm.node);
    const place = () => { if (!g.isConnected) return; const s = stage.getBoundingClientRect(), r = v.getBoundingClientRect(); Object.assign(g.style, { left: (r.left - s.left) + "px", top: (r.top - s.top) + "px", width: r.width + "px", height: r.height + "px" }); wm?.layout(r.width, r.height, locked ? 52 : 44); };
    if (!locked) { stage.append(g); if ("ResizeObserver" in window) { vguardRO = new ResizeObserver(place); vguardRO.observe(v); vguardRO.observe(stage); } v.addEventListener("loadedmetadata", place); place(); return; }
    const sh = shield(); sh.classList.add("gx-vshield");
    const bar = elem("div", "gx-vbar"), play = vbtn("gx-vplay", tr("재생", "Play")), time = elem("span", "gx-vtime", "0:00 / 0:00");
    const seek = elem("input", "gx-vseek"); seek.type = "range"; seek.min = "0"; seek.max = "1000"; seek.step = "1"; seek.value = "0"; seek.setAttribute("aria-label", tr("재생 위치", "Seek"));
    const mute = vbtn("gx-vmute", tr("소리 켜기", "Unmute"));
    const track = v.textTracks && v.textTracks[0], cc = track ? vbtn("gx-vcc", tr("자막", "Captions")) : null;
    const full = vbtn("gx-vfull", tr("전체 화면", "Full screen"));
    bar.append(play, seek, time, mute); if (cc) bar.append(cc); bar.append(full);
    g.prepend(sh); g.append(bar); stage.append(g);
    const icon = (b, d) => b.replaceChildren(svg(d));
    const sync = () => {
      const p = !v.paused && !v.ended; icon(play, p ? VICON.pause : VICON.play); play.setAttribute("aria-label", p ? tr("일시정지", "Pause") : tr("재생", "Play")); play.title = play.getAttribute("aria-label");
      icon(mute, v.muted ? VICON.mute : VICON.sound); mute.setAttribute("aria-label", v.muted ? tr("소리 켜기", "Unmute") : tr("음소거", "Mute")); mute.title = mute.getAttribute("aria-label");
      g.classList.toggle("is-paused", !p);
    };
    const tick = () => { const d = v.duration; time.textContent = fmtTime(v.currentTime) + " / " + fmtTime(d); if (!seeking && Number.isFinite(d) && d > 0) seek.value = String(Math.round(v.currentTime / d * 1000)); };
    let seeking = false;
    const toggle = () => { if (v.paused || v.ended) v.play().catch(() => {}); else v.pause(); };
    sh.addEventListener("click", toggle);
    sh.addEventListener("dblclick", (e) => { e.preventDefault(); toggleFull(); });
    play.addEventListener("click", toggle);
    mute.addEventListener("click", () => { v.muted = !v.muted; if (!v.muted && v.volume === 0) v.volume = 1; });
    seek.addEventListener("input", () => { seeking = true; const d = v.duration; if (Number.isFinite(d) && d > 0) { v.currentTime = Number(seek.value) / 1000 * d; time.textContent = fmtTime(v.currentTime) + " / " + fmtTime(d); } });
    seek.addEventListener("change", () => { seeking = false; });
    if (cc) { const syncCC = () => { const on = track.mode === "showing"; cc.setAttribute("aria-pressed", String(on)); }; cc.addEventListener("click", () => { track.mode = track.mode === "showing" ? "hidden" : "showing"; syncCC(); }); syncCC(); }
    icon(full, VICON.full); full.addEventListener("click", toggleFull); syncFull();
    ["play", "pause", "ended", "volumechange"].forEach((t) => v.addEventListener(t, sync));
    ["timeupdate", "durationchange", "loadedmetadata", "seeked"].forEach((t) => v.addEventListener(t, tick));
    /* Keep the layer exactly over the rendered video box (letterboxed inside the stage). */
    if ("ResizeObserver" in window) { vguardRO = new ResizeObserver(place); vguardRO.observe(v); vguardRO.observe(stage); }
    v.addEventListener("loadedmetadata", place); place(); sync(); tick();
  }

  /* Data */
  function prepare(data) {
    if (!Array.isArray(data)) throw Error("schema");
    return data
      .filter((a) => a && typeof a.id === "string" && a.title && Array.isArray(a.media))
      .map((a, order) => {
        const media = a.media.filter(validItem);
        const photos = media.filter((m) => m.type === "photo").length;
        const title = a.title || {}, desc = a.description || {};
        return { ...a, media, order, photos, videos: media.length - photos, searchText: norm([localized(title), title.ko, title.en, localized(desc), desc.ko, desc.en].join(" ")) };
      })
      .filter((a) => a.media.length);
  }

  window.addEventListener("popstate", () => {
    const params = new URLSearchParams(location.search);
    if (isViewerEntry() && params.get("album")) { if (!dialog.open && albums.length) openFromQuery(); return; } // Forward
    if (dialog.open) { closingFromHistory = true; dialog.close(); }                                           // Back
    restoreListState();
  });
  function restoreListState() {
    const saved = history.state && history.state[LIST_KEY] && history.state[LIST_KEY].filter;
    if (!saved || typeof saved !== "object") return;
    let changed = false;
    const ok = { category: (v) => v === "all" || Object.hasOwn(CATEGORY, v), type: (v) => ["all", "photo", "video", "youtube"].includes(v), sort: (v) => v === "newest" || v === "oldest", q: () => true };
    for (const k of Object.keys(DEFAULT)) if (typeof saved[k] === "string" && ok[k](saved[k]) && filter[k] !== saved[k]) { filter[k] = k === "q" ? saved[k].slice(0, 80) : saved[k]; changed = true; }
    if (changed && albums.length) { syncControls(); render(); }
  }

  function openFromQuery() {
    const params = new URLSearchParams(location.search), albumId = params.get("album"), mediaIndex = params.get("media");
    if (!albumId) return;
    const found = albums.find((a) => a.id === albumId);
    if (!found) return;
    const n = mediaIndex !== null && /^\d+$/.test(mediaIndex) ? Number(mediaIndex) : null;
    if (n === null || (Number.isSafeInteger(n) && n >= 0 && n < found.media.length)) openAlbum(found, cards.get(found.id), n, false);
  }

  function load() {
    stateBlock(null);
    grid.hidden = false;
    grid.setAttribute("aria-busy", "true");
    if (!grid.querySelector(".gx-skeleton,.gx-static-card,.gallery-card")) {
      grid.replaceChildren(...Array.from({ length: 6 }, () => { const s = elem("div", "gx-skeleton"); s.setAttribute("aria-hidden", "true"); s.append(elem("span"), elem("i"), elem("i")); return s; }));
    }
    status.textContent = tr("연구 앨범을 불러오는 중입니다.", "Loading research albums.");
    /* The Worker sends a 60 s public cache header for the album list, so revisits and back/forward navigation
       render from cache instead of waiting on the database. */
    fetch("/api/gallery/albums")
      .then((r) => (r.status === 404 ? fetch("/data/gallery.json") : r))
      .then((r) => { if (!r.ok) throw Error("HTTP " + r.status); return r.json(); })
      .then((data) => {
        albums = prepare(data);
        cards.clear();
        const byDate=(a,b)=>String(a.date||"").localeCompare(String(b.date||""));
        newest=[...albums].sort((a,b)=>-byDate(a,b)||a.order-b.order);
        oldest=[...albums].sort((a,b)=>byDate(a,b)||a.order-b.order);
        // Contents numbers: oldest record is 01, newest has the highest number, regardless of sorting and filters.
        // Counting back from the newest-first list keeps same-day albums in the order the cards are shown.
        grid.dataset.tocTotal = String(newest.length);
        newest.forEach((a,i) => {
          const card = buildCard(a,i);
          card.dataset.tocNumber = String(newest.length - i);
          cards.set(a.id,card);
        });
        updateStats();
        if (!new URLSearchParams(location.search).get("album")) { restoreListState(); syncControls(); }
        render();
        openFromQuery();
      })
      .catch(() => {
        grid.replaceChildren(); grid.hidden = true; grid.removeAttribute("aria-busy");
        status.textContent = tr("앨범을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.", "Unable to load albums. Please refresh and try again.");
        stateBlock("error");
      });
  }
  syncControls();
  load();
})();

