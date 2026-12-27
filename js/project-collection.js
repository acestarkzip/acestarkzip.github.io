/* Administrator-curated project collection. Visitors can read the public list; only
   the Cloudflare Access + ADMIN_EMAIL identity can add or remove records. */
(() => {
  "use strict";

  const ADMIN_API = "/api/admin/projects/items";
  const PUBLIC_API = "/api/gallery/projects";
  const en = document.documentElement.lang.toLowerCase().startsWith("en");
  const tr = (ko, english) => en ? english : ko;
  const state = { items: [], admin: false, loadState: "loading" };
  const hasGrid = Boolean(document.getElementById("project-items-grid"));
  const albumPages = new Map([...document.querySelectorAll("#project-items-grid a[data-project-id]")].filter(a=>a.dataset.projectId.startsWith("gallery:")).map(a=>[a.dataset.projectId,a.getAttribute("href")]));
  // Saved gallery items only carry a total, so photo/video counts come from the public album list.
  let albumMix = new Map(), albumsPending = hasGrid;

  const safePath = (value) => {
    try {
      const url = new URL(String(value || ""), location.origin);
      return url.origin === location.origin ? url.pathname + url.search : "";
    } catch { return ""; }
  };
  const safeImage = (value) => {
    try {
      const url = new URL(String(value || ""), location.origin);
      return url.origin === location.origin || url.hostname === "i.ytimg.com" ? url.href : "";
    } catch { return ""; }
  };
  const localized = (value) => {
    if (typeof value === "string") return value.trim();
    if (!value || typeof value !== "object") return "";
    return String(value[en ? "en" : "ko"] || value.ko || value.en || "").trim();
  };
  const normalize = (item) => {
    if (!item || typeof item !== "object") return null;
    const id = String(item.id || "").slice(0, 500);
    const type = item.type === "gallery" || item.type === "archive" ? item.type : "";
    const title = localized(item.title).slice(0, 300);
    const url = safePath(item.url);
    if (!id || !type || !title || !url) return null;
    const stamp = typeof item.addedAt === "number" ? item.addedAt : Date.parse(item.addedAt || "");
    return {
      id, type, title, url,
      description: localized(item.description).slice(0, 800),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || "")) ? String(item.date) : "",
      image: safeImage(item.image),
      count: Number.isFinite(Number(item.count)) ? Math.max(0, Math.min(99999, Number(item.count))) : 0,
      addedAt: Number.isFinite(stamp) ? stamp : 0
    };
  };
  const normalizeList = (data) => Array.isArray(data) ? data.map(normalize).filter(Boolean) : [];
  const includesItem = (id) => state.items.some((item) => item.id === id);
  const changed = () => window.dispatchEvent(new CustomEvent("sss:project-collection-change", { detail: { items: state.items, admin: state.admin } }));
  const disableAdmin = () => {
    state.admin = false;
    const galleryButton = document.getElementById("gallery-project-include");
    if (galleryButton) galleryButton.hidden = true;
    document.querySelector("[data-project-include-article]")?.remove();
    changed();
  };
  const api = (path, options = {}) => fetch(path, {
    credentials: "same-origin", cache: "no-store", ...options,
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) }
  });
  // Public pages are read-only; project curation happens only in the Access-protected admin dashboard.
  const adminList = async () => { disableAdmin(); return false; };
  const publicList = async () => {
    try {
      const response = await api(PUBLIC_API);
      if (!response.ok) throw new Error("project_list_unavailable");
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("invalid_project_list");
      const items = normalizeList(data);
      if (!state.admin) state.items = items;
      state.loadState = "ready";
      changed();
      return true;
    } catch {
      if (state.loadState !== "ready") state.loadState = "error";
      changed();
      return false;
    }
  };
  const loadAlbumMix = async () => {
    try {
      const response = await fetch("/api/gallery/albums", { signal: AbortSignal.timeout(5000) });
      const albums = response.ok ? await response.json() : [];
      if (Array.isArray(albums)) albumMix = new Map(albums.map((album) => {
        const media = Array.isArray(album?.media) ? album.media : [];
        return ["gallery:" + album?.id, {
          photos: media.filter((entry) => entry?.type === "photo").length,
          videos: media.filter((entry) => entry?.type === "video" || entry?.type === "youtube").length,
          cover: safeImage(album?.cover)
        }];
      }));
    } catch { /* Cards fall back to the generic gallery label. */ }
    albumsPending = false;
    changed();
  };
  /* archive | photo | video | mixed | gallery (gallery = media mix unknown) */
  const kindOf = (item) => {
    if (item.type === "archive") return "archive";
    const mix = albumMix.get(item.id);
    if (!mix || (!mix.photos && !mix.videos)) return "gallery";
    return mix.photos && mix.videos ? "mixed" : mix.videos ? "video" : "photo";
  };
  const KIND = {
    archive: { label: tr("아카이브", "ARCHIVE"), action: tr("게시글 읽기", "Read article") },
    photo: { label: tr("사진 앨범", "PHOTO ALBUM"), action: tr("사진 보기", "View photos") },
    video: { label: tr("영상 앨범", "VIDEO ALBUM"), action: tr("영상 보기", "Watch video") },
    mixed: { label: tr("사진 + 영상", "PHOTO + VIDEO"), action: tr("앨범 보기", "View album") },
    gallery: { label: tr("갤러리 앨범", "GALLERY ALBUM"), action: tr("앨범 보기", "View album") }
  };
  const countText = (item) => {
    const mix = albumMix.get(item.id);
    if (!mix || (!mix.photos && !mix.videos)) return item.count ? tr(item.count + "개 미디어", item.count + " media") : "";
    const parts = [];
    if (mix.photos) parts.push(tr("사진 " + mix.photos + "장", mix.photos + (mix.photos === 1 ? " photo" : " photos")));
    if (mix.videos) parts.push(tr("영상 " + mix.videos + "개", mix.videos + (mix.videos === 1 ? " video" : " videos")));
    return parts.join(" · ");
  };
  // Page header totals: always the whole collection, never the filtered list.
  const renderTotals = (all) => {
    const ready = state.loadState === "ready";
    const docs = all.filter((item) => item.type === "archive").length;
    const totals = { docs: ready ? docs : null, albums: ready ? all.length - docs : null };
    document.querySelectorAll("[data-project-stat]").forEach((node) => {
      const value = totals[node.dataset.projectStat];
      node.textContent = Number.isFinite(value) ? value.toLocaleString(en ? "en-US" : "ko-KR") : "—";
    });
  };
  const matchesFilter = (item, filter) => {
    if (filter === "all") return true;
    const kind = kindOf(item);
    return kind === filter || ((kind === "mixed" || kind === "gallery") && filter !== "archive");
  };
  // English pages: use the English edition of an article when /en/archive/ lists one.
  let englishPosts = new Map();
  const loadEnglishPosts = async () => {
    try {
      const response = await fetch("/en/archive/", { signal: AbortSignal.timeout(5000) });
      if (!response.ok) return;
      const page = new DOMParser().parseFromString(await response.text(), "text/html");
      englishPosts = new Map([...page.querySelectorAll('a.post-item[href^="/en/archive/"]')].map((post) => ["archive:" + post.getAttribute("href").slice(3), {
        url: post.getAttribute("href"),
        title: post.querySelector(".post-title")?.textContent || "",
        description: post.querySelector(".post-memo")?.textContent || ""
      }]));
      window.dispatchEvent(new CustomEvent("sss:project-collection-change"));
    } catch { /* The Korean article stays linked. */ }
  };
  const localizedURL = (item) => {
    if (item.type === "gallery") {
      const id = item.id.slice("gallery:".length);
      return (en ? "/en/gallery/" : "/gallery/") + "?album=" + encodeURIComponent(id);
    }
    let path = item.url;
    // Keep the archived article language that the administrator selected. Some archive posts
    // do not have an /en/ translation, so adding that prefix can create a dead link.
    if (!en && path.startsWith("/en/archive/")) path = path.slice(3);
    return path;
  };
  const labelButton = (button, included) => {
    const text = included ? tr("프로젝트에서 빼기", "Remove from projects") : tr("프로젝트에 담기", "Add to projects");
    const label = button.querySelector("[data-project-label]");
    if (label) label.textContent = text;
    else button.textContent = text;
    button.setAttribute("aria-pressed", String(included));
    button.setAttribute("aria-label", text);
    button.classList.toggle("is-included", included);
  };

  async function toggleProjectItem(item, button) {
    if (!state.admin || button.disabled) return;
    button.disabled = true;
    const removing = includesItem(item.id);
    try {
      const url = removing ? ADMIN_API + "?id=" + encodeURIComponent(item.id) : ADMIN_API;
      const response = await api(url, {
        method: removing ? "DELETE" : "PUT",
        headers: { "X-Gallery-Request": "1" },
        ...(removing ? {} : { body: JSON.stringify(item) })
      });
      if (!response.ok) { if (response.status === 401 || response.status === 403) disableAdmin(); throw new Error("project_update_failed"); }
      await adminList();
    } catch {
      button.title = tr("프로젝트 목록을 업데이트하지 못했습니다. 잠시 후 다시 시도해 주세요.", "Could not update the project list. Please try again.");
    } finally { button.disabled = false; }
  }

  function makeProjectButton(item, className) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.dataset.projectInclude = "true";
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7h6.2l2 2H20a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 20 19H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 7Z"/><path d="M12 12v5m-2.5-2.5h5"/></svg><span data-project-label></span>';
    labelButton(button, includesItem(item.id));
    button.addEventListener("click", () => toggleProjectItem(item, button));
    return button;
  }

  function articleItem() {
    if (!document.body.classList.contains("post-page")) return null;
    const heading = document.querySelector("#article-title, .article-title, .post-header h1");
    if (!heading) return null;
    const canonical = document.querySelector('link[rel="canonical"]')?.href || location.href;
    const path = safePath(canonical);
    const articlePath = path.replace(/^\/en(?=\/archive\/)/, "");
    if (!/^\/(?:en\/)?archive\/[a-z0-9][a-z0-9/_-]*\/?$/i.test(path)) return null;
    const title = heading.textContent.trim();
    if (!title) return null;
    const dateValue = document.querySelector(".post-header time[datetime], main time[datetime]")?.getAttribute("datetime") || "";
    const date = String(dateValue).slice(0, 10);
    const description = document.querySelector(".rn-description, .post-description")?.textContent.trim()
      || document.querySelector('meta[name="description"]')?.content || "";
    const ogImage = document.querySelector('meta[property="og:image"]')?.content || "";
    return { id: "archive:" + articlePath, type: "archive", title: { [en ? "en" : "ko"]: title }, url: path, date, description: { [en ? "en" : "ko"]: description }, image: ogImage };
  }
  function mountArticleProjectButton() {
    if (!state.admin || document.querySelector("[data-project-include-article]")) return;
    const item = articleItem();
    if (!item) return;
    if (!document.querySelector('link[data-project-collection-style]')) {
      const style = document.createElement("link");
      style.rel = "stylesheet";
      style.href = "/css/project-collection.css?v=20261222-project-sync-v1";
      style.dataset.projectCollectionStyle = "true";
      document.head.append(style);
    }
    const button = makeProjectButton(item, "pc-include-button pc-include-article");
    button.dataset.projectIncludeArticle = "true";
    window.addEventListener("sss:project-collection-change", () => labelButton(button, includesItem(item.id)));
    const host = document.querySelector(".rn-tags") || document.querySelector(".rn-meta") || document.querySelector(".article-meta") || document.querySelector(".post-header h1");
    host?.insertAdjacentElement("afterend", button);
  }

  function initGalleryProjectButton() {
    const button = document.getElementById("gallery-project-include");
    if (!button) return;
    let current = null;
    const update = () => {
      button.hidden = !state.admin || !current;
      if (state.admin && current) labelButton(button, includesItem(current.id));
    };
    document.addEventListener("sss:gallery-album-open", (event) => {
      const album = event.detail?.album;
      if (!album?.id) return;
      const title = album.title && typeof album.title === "object" ? album.title : localized(album.title);
      const description = album.description && typeof album.description === "object" ? album.description : localized(album.description);
      const media = Array.isArray(album.media) ? album.media : [];
      const firstPhoto = media.find((entry) => entry?.type === "photo");
      const firstYouTube = media.find((entry) => entry?.type === "youtube");
      const firstVideo = media.find((entry) => entry?.type === "video");
      const image = safeImage(album.cover) || safeImage(firstPhoto?.thumb) || safeImage(firstPhoto?.src)
        || safeImage(firstYouTube?.id ? "https://i.ytimg.com/vi/" + firstYouTube.id + "/hqdefault.jpg" : "")
        || safeImage(firstVideo?.poster) || safeImage(firstVideo?.thumb);
      current = {
        id: "gallery:" + String(album.id), type: "gallery", title, description,
        date: album.date || "", image, count: Number(album.photos || 0) + Number(album.videos || 0),
        url: (en ? "/en/gallery/" : "/gallery/") + "?album=" + encodeURIComponent(String(album.id))
      };
      update();
    });
    button.addEventListener("click", () => { if (current) toggleProjectItem(current, button); });
    window.addEventListener("sss:project-collection-change", update);
  }

  function renderCollection() {
    const grid = document.getElementById("project-items-grid");
    if (!grid) return;
    const empty = document.getElementById("project-items-empty");
    const status = document.getElementById("project-items-status");
    const emptyTitle = empty?.querySelector("h2");
    const emptyCopy = empty?.querySelector("p");
    const emptyLinks = empty?.querySelector(".pc-empty-links");
    const filters = Array.from(document.querySelectorAll("[data-project-filter]"));
    let filter = "all";
    const render = () => {
      const pending = state.loadState === "loading" || (state.loadState === "ready" && albumsPending);
      grid.setAttribute("aria-busy", String(pending));
      if (pending || state.loadState === "error") {
        grid.replaceChildren(); grid.hidden = true;
        if (empty) empty.hidden = pending;
        if (pending) {
          if (status) status.textContent = tr("프로젝트 기록을 불러오는 중…", "Loading project records…");
        } else {
          if (status) status.textContent = tr("불러오기 실패", "Unable to load");
          if (emptyTitle) emptyTitle.textContent = tr("프로젝트 기록을 불러오지 못했습니다", "Could not load project records");
          if (emptyCopy) emptyCopy.textContent = tr("잠시 후 페이지를 새로고침해 주세요.", "Please refresh the page and try again.");
          if (emptyLinks) emptyLinks.hidden = true;
        }
        return;
      }
      const all = state.items.map((item) => englishPosts.get(item.id)?.title ? { ...item, ...englishPosts.get(item.id) } : item).sort((a, b) => b.addedAt - a.addedAt);
      // Stable chronology for the complete project collection; keep the visible grid newest-first.
      const tocOrder = [...all].sort((a,b) =>
        String(a.date || "9999-12-31").localeCompare(String(b.date || "9999-12-31"))
        || a.addedAt - b.addedAt || a.id.localeCompare(b.id));
      const tocNumbers = new Map(tocOrder.map((item,i) => [item.id,i+1]));
      grid.dataset.tocTotal = String(tocOrder.length);
      const items = all.filter((item) => matchesFilter(item, filter));
      const covers = window.SSSProjectCovers?.assign(all);
      grid.replaceChildren();
      items.forEach((item) => {
        const card = document.createElement("article");
        card.className = "pc-card";
        const kindName = kindOf(item), kindInfo = KIND[kindName];
        card.dataset.tocNumber = String(tocNumbers.get(item.id));
        card.dataset.type = item.type;
        card.dataset.kind = kindName;
        const link = document.createElement("a");
        link.className = "pc-card-link";
        const viewer = localizedURL(item), canonical = albumPages.get(item.id);
        link.href = canonical || viewer;
        if (canonical) link.addEventListener("click", event => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault(); location.assign(viewer);
        });
        link.setAttribute("aria-label", kindInfo.label + ": " + item.title);
        const visual = document.createElement("span");
        visual.className = "pc-card-visual";
        const cover = covers?.get(item.id);
        const imageSource = item.type === "gallery" ? albumMix.get(item.id)?.cover || item.image : item.image;
        if (cover || imageSource) {
          const image = document.createElement("img");
          image.alt = ""; image.loading = "lazy"; image.decoding = "async"; image.draggable = false;
          // Archive posts always use a book cover; albums use their own photo.
          if (cover) window.SSSProjectCovers.apply(image, cover); else image.src = imageSource;
          visual.append(image);
        } else {
          const placeholder = document.createElement("span");
          placeholder.className = "pc-card-placeholder";
          placeholder.textContent = item.type === "archive" ? "RESEARCH NOTE" : "RESEARCH MEDIA";
          visual.append(placeholder);
        }
        const body = document.createElement("span");
        body.className = "pc-card-body";
        const meta = document.createElement("span");
        meta.className = "pc-card-meta";
        const kind = document.createElement("span");
        kind.className = "pc-type-chip";
        kind.textContent = kindInfo.label;
        meta.append(kind);
        if (item.date) {
          const date = document.createElement("time");
          date.dateTime = item.date; date.textContent = item.date.replaceAll("-", "."); meta.append(date);
        }
        const title = document.createElement("strong");
        title.className = "pc-card-title"; title.textContent = item.title;
        body.append(meta, title);
        if (item.description) {
          const description = document.createElement("span");
          description.className = "pc-card-description"; description.textContent = item.description; body.append(description);
        }
        const tail = document.createElement("span");
        tail.className = "pc-card-tail";
        const action = document.createElement("span");
        action.className = "pc-card-action";
        action.textContent = kindInfo.action;
        const arrow = document.createElement("span");
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = "↗";
        action.append(arrow);
        tail.append(action);
        const mediaCount = item.type === "gallery" ? countText(item) : "";
        if (mediaCount) {
          const count = document.createElement("span");
          count.className = "pc-card-count"; count.textContent = mediaCount; tail.append(count);
        }
        body.append(tail);
        link.append(visual, body);
        card.append(link);
        if (state.admin) {
          const remove = document.createElement("button");
          remove.type = "button"; remove.className = "pc-remove-button";
          remove.textContent = tr("프로젝트에서 빼기", "Remove from projects");
          remove.setAttribute("aria-label", tr(item.title + " 프로젝트에서 빼기", "Remove " + item.title + " from projects"));
          remove.addEventListener("click", () => toggleProjectItem(item, remove));
          card.append(remove);
        }
        grid.append(card);
      });
      grid.hidden = items.length === 0;
      if (empty) empty.hidden = items.length > 0;
      if (!all.length) {
        if (emptyTitle) emptyTitle.textContent = tr("아직 담긴 프로젝트 기록이 없습니다", "No project records have been added yet");
        if (emptyCopy) emptyCopy.textContent = tr("관리자가 아카이브 게시글이나 갤러리 앨범을 프로젝트에 담으면 여기에 표시됩니다.", "Archive posts and gallery albums selected by the administrator will appear here.");
        if (emptyLinks) emptyLinks.hidden = false;
      } else if (!items.length) {
        if (emptyTitle) emptyTitle.textContent = tr("이 분류에는 프로젝트 기록이 없습니다", "No project records in this category");
        if (emptyCopy) emptyCopy.textContent = tr("다른 분류를 선택해 기록을 확인해 보세요.", "Choose another category to see records.");
        if (emptyLinks) emptyLinks.hidden = true;
      }
      if (status) status.textContent = filter === "all"
        ? tr(all.length + "개 항목", all.length + (all.length === 1 ? " item" : " items"))
        : tr(items.length + "개 항목", items.length + (items.length === 1 ? " item" : " items"));
      renderTotals(all);
      filters.forEach((button) => {
        const active = button.dataset.projectFilter === filter;
        button.setAttribute("aria-pressed", String(active)); button.classList.toggle("is-active", active);
      });
    };
    filters.forEach((button) => button.addEventListener("click", () => { filter = button.dataset.projectFilter || "all"; render(); }));
    window.addEventListener("sss:project-collection-change", render);
    render();
  }

  window.SSSProjectCollection = Object.freeze({ list: () => [...state.items], includes: includesItem, admin: () => state.admin });
  initGalleryProjectButton();
  renderCollection();
  if (hasGrid) loadAlbumMix();
  if (hasGrid && en) loadEnglishPosts();
  disableAdmin();
  publicList();
})();
