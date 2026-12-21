/* Browser-local collection of archive posts and gallery albums saved to Projects. */
(() => {
  "use strict";

  const KEY = "sss-project-favorites-v1";
  const en = document.documentElement.lang.toLowerCase().startsWith("en");
  const tr = (ko, english) => en ? english : ko;
  const safePath = (value) => {
    try {
      const url = new URL(String(value || ""), location.origin);
      return url.origin === location.origin ? url.pathname + url.search + url.hash : "";
    } catch { return ""; }
  };
  const safeImage = (value) => {
    try {
      const url = new URL(String(value || ""), location.origin);
      return url.origin === location.origin || url.protocol === "https:" ? url.href : "";
    } catch { return ""; }
  };
  const normalize = (item) => {
    if (!item || typeof item !== "object") return null;
    const id = String(item.id || "").slice(0, 500);
    const type = item.type === "gallery" ? "gallery" : item.type === "archive" ? "archive" : "";
    const title = String(item.title || "").trim().slice(0, 300);
    const url = safePath(item.url);
    if (!id || !type || !title || !url) return null;
    return {
      id, type, title, url,
      description: String(item.description || "").trim().slice(0, 800),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || "")) ? String(item.date) : "",
      image: safeImage(item.image),
      count: Number.isFinite(Number(item.count)) ? Math.max(0, Math.min(99999, Number(item.count))) : 0,
      savedAt: Number(item.savedAt) || Date.now()
    };
  };
  const list = () => {
    try {
      const data = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(data) ? data.map(normalize).filter(Boolean) : [];
    } catch { return []; }
  };
  const announce = () => window.dispatchEvent(new CustomEvent("sss:project-favorites-change", { detail: { items: list() } }));
  const has = (id) => list().some((item) => item.id === id);
  const toggle = (raw) => {
    const item = normalize(raw);
    if (!item) return false;
    const items = list();
    const index = items.findIndex((entry) => entry.id === item.id);
    const added = index < 0;
    if (added) items.unshift({ ...item, savedAt: Date.now() });
    else items.splice(index, 1);
    try { localStorage.setItem(KEY, JSON.stringify(items)); }
    catch { return null; }
    announce();
    return added;
  };
  const labelButton = (button, saved, mode = "save") => {
    const label = button.querySelector("[data-favorite-label]") || button;
    const saveText = mode === "gallery" ? tr("프로젝트에 담기", "Save to projects") : tr("프로젝트에 저장", "Save to projects");
    const removeText = tr("프로젝트에서 제거", "Remove from projects");
    const text = saved ? removeText : saveText;
    if (label === button) button.textContent = text;
    else label.textContent = text;
    button.setAttribute("aria-pressed", String(saved));
    button.setAttribute("aria-label", text);
    button.classList.toggle("is-saved", saved);
  };

  window.SSSProjectFavorites = Object.freeze({ list, has, toggle, labelButton });

  function mountArticleButton() {
    if (!document.body.classList.contains("post-page") || document.querySelector("[data-project-save-article]")) return;
    const heading = document.querySelector("#article-title, .article-title, .post-header h1");
    if (!heading) return;
    const canonical = document.querySelector('link[rel="canonical"]')?.href || location.href;
    const url = safePath(canonical);
    const title = heading.textContent.trim();
    if (!url || !title) return;
    const date = document.querySelector(".post-header time[datetime], main time[datetime]")?.getAttribute("datetime") || "";
    const description = document.querySelector(".rn-description, .post-description")?.textContent.trim()
      || document.querySelector('meta[name="description"]')?.content || "";
    const image = document.querySelector('meta[property="og:image"]')?.content || "";
    const item = { id: "archive:" + url, type: "archive", title, url, date, description, image };
    if (!document.querySelector('link[data-project-collection-style]')) {
      const style = document.createElement("link");
      style.rel = "stylesheet";
      style.href = "/css/project-collection.css?v=20261221-project-collection-v3";
      style.dataset.projectCollectionStyle = "true";
      document.head.append(style);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pc-save-button pc-save-article";
    button.dataset.projectSaveArticle = "true";
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/></svg><span data-favorite-label></span>';
    labelButton(button, has(item.id));
    button.addEventListener("click", () => {
      const result = toggle(item);
      if (result === null) {
        button.title = tr("브라우저 저장소에 기록할 수 없습니다.", "Browser storage is unavailable.");
        return;
      }
      labelButton(button, result);
    });
    window.addEventListener("sss:project-favorites-change", () => labelButton(button, has(item.id)));
    const host = document.querySelector(".rn-tags") || document.querySelector(".rn-meta") || document.querySelector(".article-meta") || heading;
    host.insertAdjacentElement("afterend", button);
  }

  function initGallerySave() {
    const button = document.getElementById("gallery-project-favorite");
    if (!button) return;
    let current = null;
    const update = () => {
      if (!current) return;
      labelButton(button, has(current.id), "gallery");
    };
    document.addEventListener("sss:gallery-album-open", (event) => {
      const album = event.detail?.album;
      if (!album?.id) return;
      const title = typeof album.title === "string" ? album.title : album.title?.[en ? "en" : "ko"] || album.title?.ko || album.title?.en || "";
      const description = typeof album.description === "string" ? album.description : album.description?.[en ? "en" : "ko"] || album.description?.ko || album.description?.en || "";
      const media = Array.isArray(album.media) ? album.media : [];
      const firstPhoto = media.find((entry) => entry?.type === "photo");
      const firstYouTube = media.find((entry) => entry?.type === "youtube");
      const firstVideo = media.find((entry) => entry?.type === "video");
      const image = safeImage(album.cover) || safeImage(firstPhoto?.thumb) || safeImage(firstPhoto?.src)
        || safeImage(firstYouTube?.id ? `https://i.ytimg.com/vi/${firstYouTube.id}/hqdefault.jpg` : "")
        || safeImage(firstVideo?.poster) || safeImage(firstVideo?.thumb);
      const count = Number(album.photos || 0) + Number(album.videos || 0);
      current = {
        id: "gallery:" + String(album.id), type: "gallery", title,
        description, date: album.date || "", image, count,
        url: (en ? "/en/gallery/" : "/gallery/") + "?album=" + encodeURIComponent(String(album.id))
      };
      button.hidden = false;
      update();
    });
    button.addEventListener("click", () => {
      if (!current) return;
      const result = toggle(current);
      if (result === null) {
        button.title = tr("브라우저 저장소에 기록할 수 없습니다.", "Browser storage is unavailable.");
        return;
      }
      update();
    });
    window.addEventListener("sss:project-favorites-change", update);
    window.addEventListener("storage", (event) => { if (event.key === KEY) update(); });
  }

  function renderHomePreview() {
    const grid = document.getElementById("home-project-favorites-grid");
    if (!grid) return;
    const empty = document.getElementById("home-project-favorites-empty");
    const status = document.getElementById("home-project-favorites-count");
    const render = () => {
      const items = list().sort((a, b) => b.savedAt - a.savedAt).slice(0, 5);
      grid.replaceChildren();
      items.forEach((item) => {
        const card = document.createElement("article");
        card.className = "pc-card pc-home-card";
        const link = document.createElement("a");
        link.className = "pc-card-link";
        link.href = safePath(item.url);
        link.setAttribute("aria-label", tr("열기: ", "Open: ") + item.title);
        const visual = document.createElement("span");
        visual.className = "pc-card-visual";
        if (item.image) {
          const image = document.createElement("img");
          image.src = item.image;
          image.alt = "";
          image.loading = "lazy";
          image.decoding = "async";
          image.draggable = false;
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
        kind.textContent = item.type === "archive" ? tr("아카이브", "ARCHIVE") : tr("갤러리 앨범", "GALLERY ALBUM");
        meta.append(kind);
        if (item.date) {
          const date = document.createElement("time");
          date.dateTime = item.date;
          date.textContent = item.date.replaceAll("-", ".");
          meta.append(date);
        }
        const title = document.createElement("strong");
        title.className = "pc-card-title";
        title.textContent = item.title;
        body.append(meta, title);
        if (item.description) {
          const description = document.createElement("span");
          description.className = "pc-card-description";
          description.textContent = item.description;
          body.append(description);
        }
        if (item.type === "gallery" && item.count) {
          const count = document.createElement("span");
          count.className = "pc-card-count";
          count.textContent = tr(item.count + "개 미디어", item.count + " media");
          body.append(count);
        }
        link.append(visual, body);
        card.append(link);
        grid.append(card);
      });
      grid.hidden = items.length === 0;
      if (empty) empty.hidden = items.length > 0;
      if (status) status.textContent = tr("최근 즐겨찾기 " + items.length + "개 · 최대 5개", "Showing " + items.length + " recent saves · up to 5");
    };
    window.addEventListener("sss:project-favorites-change", render);
    window.addEventListener("storage", (event) => { if (event.key === KEY) render(); });
    render();
  }

  function renderCollection() {
    const grid = document.getElementById("project-favorites-grid");
    if (!grid) return;
    const empty = document.getElementById("project-favorites-empty");
    const status = document.getElementById("project-favorites-status");
    const emptyTitle = empty?.querySelector("h2");
    const emptyCopy = empty?.querySelector("p");
    const emptyLinks = empty?.querySelector(".pc-empty-links");
    const filterButtons = Array.from(document.querySelectorAll("[data-project-filter]"));
    let filter = "all";
    const dateText = (date) => date ? date.replaceAll("-", ".") : "";
    const render = () => {
      const all = list().sort((a, b) => b.date.localeCompare(a.date) || b.savedAt - a.savedAt);
      const items = filter === "all" ? all : all.filter((item) => item.type === filter);
      grid.replaceChildren();
      items.forEach((item) => {
        const card = document.createElement("article");
        card.className = "pc-card";
        card.dataset.type = item.type;
        const link = document.createElement("a");
        link.className = "pc-card-link";
        link.href = safePath(item.url);
        link.setAttribute("aria-label", tr("열기: ", "Open: ") + item.title);
        const visual = document.createElement("span");
        visual.className = "pc-card-visual";
        if (item.image) {
          const image = document.createElement("img");
          image.src = item.image;
          image.alt = "";
          image.loading = "lazy";
          image.decoding = "async";
          image.draggable = false;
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
        kind.textContent = item.type === "archive" ? tr("아카이브", "ARCHIVE") : tr("갤러리", "GALLERY");
        meta.append(kind);
        if (item.date) {
          const date = document.createElement("time");
          date.dateTime = item.date;
          date.textContent = dateText(item.date);
          meta.append(date);
        }
        const title = document.createElement("strong");
        title.className = "pc-card-title";
        title.textContent = item.title;
        body.append(meta, title);
        if (item.description) {
          const description = document.createElement("span");
          description.className = "pc-card-description";
          description.textContent = item.description;
          body.append(description);
        }
        if (item.type === "gallery" && item.count) {
          const count = document.createElement("span");
          count.className = "pc-card-count";
          count.textContent = tr(item.count + "개 미디어", item.count + (item.count === 1 ? " media" : " media"));
          body.append(count);
        }
        link.append(visual, body);
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "pc-remove-button";
        remove.textContent = tr("즐겨찾기 해제", "Remove");
        remove.setAttribute("aria-label", tr(item.title + " 프로젝트에서 제거", "Remove " + item.title + " from projects"));
        remove.addEventListener("click", () => { toggle(item); });
        card.append(link, remove);
        grid.append(card);
      });
      grid.hidden = items.length === 0;
      if (empty) empty.hidden = items.length > 0;
      if (!all.length) {
        if (emptyTitle) emptyTitle.textContent = tr("프로젝트 기록을 모아보세요", "Start collecting project records");
        if (emptyCopy) emptyCopy.textContent = tr("백구 아카이브 게시글을 열어 ‘프로젝트에 저장’을 누르거나, 갤러리에서 앨범을 열어 ‘프로젝트에 담기’를 누르면 앨범의 사진 전체가 여기에 연결됩니다.", "Open an archive post and choose ‘Save to projects,’ or open a gallery album and choose the same action. The saved album keeps all of its photos together.");
        if (emptyLinks) emptyLinks.hidden = false;
      } else if (!items.length) {
        if (emptyTitle) emptyTitle.textContent = tr("이 분류에는 저장한 항목이 없습니다", "No saved items in this category");
        if (emptyCopy) emptyCopy.textContent = tr("다른 분류를 선택하면 저장한 기록을 확인할 수 있습니다.", "Choose another category to see your saved records.");
        if (emptyLinks) emptyLinks.hidden = true;
      }
      if (status) status.textContent = filter === "all"
        ? tr(all.length + "개 항목", all.length + (all.length === 1 ? " item" : " items"))
        : tr(items.length + "개 항목", items.length + (items.length === 1 ? " item" : " items"));
      filterButtons.forEach((button) => {
        const active = button.dataset.projectFilter === filter;
        button.setAttribute("aria-pressed", String(active));
        button.classList.toggle("is-active", active);
      });
    };
    filterButtons.forEach((button) => button.addEventListener("click", () => { filter = button.dataset.projectFilter || "all"; render(); }));
    window.addEventListener("sss:project-favorites-change", render);
    window.addEventListener("storage", (event) => { if (event.key === KEY) render(); });
    render();
  }

  mountArticleButton();
  initGallerySave();
  renderCollection();
  renderHomePreview();
})();
