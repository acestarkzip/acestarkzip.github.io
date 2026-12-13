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
  const CACHE_KEY = `acestarkzip-blog-posts-v12-static-home-post-fallback-${IS_ARCHIVE_PAGE ? "archive" : "home"}`;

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

  // Decorative reading-progress line.
  if (progress) {
    const updateProgress = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const percentage = scrollable > 0 ? (window.scrollY / scrollable) * 100 : 0;
      progress.style.width = `${Math.min(100, Math.max(0, percentage))}%`;
    };
    window.addEventListener("scroll", updateProgress, { passive: true });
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
    let scheduled = false;
    const onScroll = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => { scheduled = false; update(); });
    };
    window.addEventListener("scroll",onScroll,{passive:true});
    window.addEventListener("resize",onScroll);
    mobileNav.addEventListener("click",event => {
      if (event.target.closest("a")) mobile.open = false;
    });
    update();
  }
  enhanceArchiveReading();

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
      const searchable = [post.title, post.memo, ...tags.map((tag) => tag.name)].join(" ").toLocaleLowerCase();
      return matchesTags && (!query || searchable.includes(query));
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

  function renderPosts(posts, totalCount = posts.length) {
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
      renderSortedPosts();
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
