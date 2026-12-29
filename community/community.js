(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const isEnglish = params.get("lang") === "en";
  const UUID = /^[0-9a-f-]{36}$/i;
  const topics = ["Announcements", "News", "Resources", "Discussion", "Projects", "Collaboration"];

  const state = {
    user: null,          // { id, name, role } when signed in
    role: "GUEST",       // GUEST | USER | MEMBER | ADMIN
    topic: "",
    sort: "latest",
    q: "",
    page: 0,
    hasMore: false,
    posts: [],
    pinned: [],
    editingId: null,
    view: "list",        // list | detail | moderation
    loadVersion: 0
  };
  let bookmarks = new Set();
  let mediaSupported = false, bodyLoading = false;

  const t = isEnglish ? {
    title: "Community | SSS ROBOTICS",
    home: "Home", account: "My account", signin: "Sign in", join: "Join",
    all: "All", write: "Write a post", edit: "Edit post", recent: "Latest posts", topic: "Category",
    postTitle: "Title", body: "Post", titlePlaceholder: "Give your post a clear title.",
    bodyPlaceholder: "Share a question, experiment, implementation, or result.",
    publish: "Publish", saveEdit: "Save changes", cancel: "Cancel", refresh: "Refresh", loading: "Loading posts…",
    loadFailed: "Could not load posts. Please try again shortly.",
    empty: "No posts yet. Start a useful discussion with the community.",
    noResults: "No posts match your search.",
    posted: "Your post has been published.", updated: "Your post has been updated.", postFailed: "Could not save this post.",
    comments: "Comments", bookmark: "Save", saved: "Saved", like: "Like",
    signInToWrite: "Sign in to write or comment.", memberOnly: "Posting and commenting are not open yet.",
    suspended: "Your account is suspended, so posting, commenting and liking are unavailable.", adminBadge: "ADMIN", researcherBadge: "Researcher", withdrawn: "Former member",
    noComments: "No comments yet.", commentPlaceholder: "Write a helpful comment…",
    sendComment: "Send", commentFailed: "Could not add the comment.", commentAdded: "Comment added.",
    member: "RESEARCHER", admin: "ADMIN", more: "Load more", readMore: "Read more", back: "Back to list",
    copyLink: "Copy link", copied: "Link copied.", confirmLeaveEdit: "Discard your changes?", cancelWrite: "Cancel", saveDraft: "Save draft", newPost: "Start over", draftSaved: "Draft saved", draftRestored: "Draft restored", draftEmpty: "There is nothing to save yet.", draftFailed: "Could not save the draft in this browser.", draftNoPhoto: "Draft saved without the photo (browser storage is full)", confirmCancel: "Stop writing? What you wrote will be deleted.", confirmCancelSaved: "Stop writing? Changes since your last saved draft will be deleted.", confirmStartOver: "Delete the saved draft and start over?", editAction: "Edit", deleteAction: "Delete", report: "Report",
    pin: "Pin", unpin: "Unpin", hide: "Hide", unhide: "Unhide", pinned: "PINNED", hiddenBadge: "HIDDEN", edited: "edited",
    confirmDeletePost: "Delete this post? Comments and likes will also be removed.",
    confirmDeleteComment: "Delete this comment?", confirmHide: "Hide this post from the community?",
    deleted: "Deleted.", postNotFound: "This post was deleted or is no longer available.",
    moderation: "Moderation", moderationTitle: "Reports and hidden posts", reportsHeading: "Open reports", hiddenHeading: "Hidden posts",
    noReports: "No open reports.", noHidden: "No hidden posts.", resolve: "Mark resolved", view: "View",
    reportTitle: "Report", reportReason: "Reason", reportDetail: "Details (optional)", reportSubmit: "Submit report",
    reportDone: "Thank you. An administrator will review it.", reportDuplicate: "You have already reported this.",
    reasons: { spam: "Spam / advertising", abuse: "Abuse / harassment", privacy: "Personal data exposure", illegal: "Illegal content", other: "Other" },
    targetPost: "Post", targetComment: "Comment", reportsCount: "reports", postsUnit: " posts",
    topics: ["Announcements", "News", "Resources", "Discussion", "Projects", "Collaboration"]
  } : {
    title: "커뮤니티 | SSS ROBOTICS",
    home: "홈", account: "내 계정", signin: "로그인", join: "가입하기",
    all: "전체", write: "새 게시글 작성", edit: "게시글 수정", recent: "최근 게시글", topic: "카테고리",
    postTitle: "제목", body: "내용", titlePlaceholder: "공유하고 싶은 내용을 입력하세요.",
    bodyPlaceholder: "질문, 실험 과정, 구현 결과 등을 작성해 주세요.",
    publish: "게시하기", saveEdit: "수정 완료", cancel: "취소", refresh: "새로고침", loading: "게시글을 불러오는 중입니다.",
    loadFailed: "게시글을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
    empty: "아직 게시글이 없습니다. 첫 번째 기술 토론을 시작해 보세요.",
    noResults: "검색 결과가 없습니다.",
    posted: "게시글이 등록되었습니다.", updated: "게시글이 수정되었습니다.", postFailed: "게시글을 저장하지 못했습니다.",
    comments: "댓글", bookmark: "북마크", saved: "저장됨", like: "좋아요",
    signInToWrite: "글쓰기와 댓글 작성은 로그인 후 이용할 수 있습니다.", memberOnly: "글쓰기와 댓글은 아직 열리지 않았습니다.",
    suspended: "활동이 정지된 계정이라 글쓰기, 댓글, 좋아요를 할 수 없습니다.", adminBadge: "관리자", researcherBadge: "연구원", withdrawn: "탈퇴한 회원",
    noComments: "아직 댓글이 없습니다.", commentPlaceholder: "도움이 되는 댓글을 작성해 주세요.",
    sendComment: "등록", commentFailed: "댓글을 등록하지 못했습니다.", commentAdded: "댓글이 등록되었습니다.",
    member: "연구원", admin: "관리자", more: "더 보기", readMore: "더보기", back: "목록으로",
    copyLink: "링크 복사", copied: "링크를 복사했습니다.", confirmLeaveEdit: "수정한 내용을 저장하지 않고 나갈까요?", cancelWrite: "취소하기", saveDraft: "임시저장", newPost: "새로 쓰기", draftSaved: "임시저장됨", draftRestored: "임시저장한 글을 불러왔습니다", draftEmpty: "저장할 내용이 없습니다.", draftFailed: "이 브라우저에 임시저장하지 못했습니다.", draftNoPhoto: "사진을 뺀 내용만 임시저장됨 (브라우저 저장 공간 부족)", confirmCancel: "작성을 취소할까요? 작성 중인 내용이 삭제됩니다.", confirmCancelSaved: "작성을 취소할까요? 마지막 임시저장 이후 바뀐 내용이 삭제됩니다.", confirmStartOver: "임시저장한 글을 지우고 새로 쓸까요?", editAction: "수정", deleteAction: "삭제", report: "신고",
    pin: "상단 고정", unpin: "고정 해제", hide: "숨기기", unhide: "숨김 해제", pinned: "고정", hiddenBadge: "숨김", edited: "수정됨",
    confirmDeletePost: "이 게시글을 삭제할까요? 댓글과 좋아요도 함께 삭제됩니다.",
    confirmDeleteComment: "이 댓글을 삭제할까요?", confirmHide: "이 게시글을 커뮤니티에서 숨길까요?",
    deleted: "삭제되었습니다.", postNotFound: "삭제되었거나 볼 수 없는 게시글입니다.",
    moderation: "관리", moderationTitle: "신고 및 숨김 관리", reportsHeading: "처리 대기 신고", hiddenHeading: "숨긴 게시글",
    noReports: "처리할 신고가 없습니다.", noHidden: "숨긴 게시글이 없습니다.", resolve: "처리 완료", view: "보기",
    reportTitle: "신고하기", reportReason: "신고 사유", reportDetail: "상세 내용 (선택)", reportSubmit: "신고 접수",
    reportDone: "신고가 접수되었습니다. 관리자가 확인합니다.", reportDuplicate: "이미 신고한 항목입니다.",
    reasons: { spam: "스팸 / 광고", abuse: "욕설 / 괴롭힘", privacy: "개인정보 노출", illegal: "불법 콘텐츠", other: "기타" },
    targetPost: "게시글", targetComment: "댓글", reportsCount: "건", postsUnit: "개 게시글",
    topics: ["공지사항", "뉴스·동향", "기술자료", "자유토론", "프로젝트 공유", "협업 및 모집"]
  };

  const errorMessages = isEnglish ? {
    authentication_required: t.signInToWrite, membership_required: t.memberOnly, account_suspended: t.suspended,
    admin_required: "Administrator permission is required.", forbidden: "You do not have permission for this action.",
    posting_rate_limited: "You can publish up to 5 posts per hour. Please try again later.",
    comment_rate_limited: "You can add up to 20 comments per hour. Please try again later.",
    report_rate_limited: "Too many reports. Please try again later.", cannot_report_own: "You cannot report your own content.",
    post_not_found: t.postNotFound, comment_not_found: "The comment no longer exists.",
    invalid_source: "Enter a valid HTTP(S) source URL and publisher.",
    invalid_media: "Check the photo credit, permission and YouTube URL.",
    invalid_post: "Please enter a title, content and category.", request_too_large: "The content is too long.",
    origin_not_allowed: "Please use the official site address."
  } : {
    authentication_required: t.signInToWrite, membership_required: t.memberOnly, account_suspended: t.suspended,
    admin_required: "관리자 권한이 필요합니다.", forbidden: "이 작업을 할 권한이 없습니다.",
    posting_rate_limited: "게시글은 1시간에 5개까지 작성할 수 있습니다. 잠시 후 다시 시도해 주세요.",
    comment_rate_limited: "댓글은 1시간에 20개까지 작성할 수 있습니다. 잠시 후 다시 시도해 주세요.",
    report_rate_limited: "신고가 너무 많습니다. 잠시 후 다시 시도해 주세요.", cannot_report_own: "본인 글은 신고할 수 없습니다.",
    post_not_found: t.postNotFound, comment_not_found: "이미 삭제된 댓글입니다.",
    invalid_source: "올바른 원문 URL(http/https)과 출처를 입력해 주세요.",
    invalid_media: "사진 출처, 사용 권한 및 YouTube URL을 확인해 주세요.",
    invalid_post: "제목, 내용, 카테고리를 모두 입력해 주세요.", request_too_large: "내용이 너무 깁니다.",
    origin_not_allowed: "공식 사이트 주소에서 이용해 주세요."
  };

  // ---------- static labels ----------
  document.documentElement.lang = isEnglish ? "en" : "ko";
  document.title = t.title;
  $("communityTitle").textContent = isEnglish ? "Community" : "커뮤니티";
  $("communityDescription").textContent = isEnglish ? "A place to share robotics research and experience." : "로보틱스 연구와 경험을 나누는 공간";
  $("homeLink").href = isEnglish ? "/en/" : "/";
  $("accountLink").textContent = t.signin;
  $("accountLink").href = isEnglish ? "/account/?lang=en" : "/account/";
  $("languageLink").href = isEnglish ? "/community/" : "/community/?lang=en";
  $("languageLink").textContent = isEnglish ? "한국어" : "EN";
  $("joinLink").href = isEnglish ? "/account/?lang=en" : "/account/";
  $("writeTitle").textContent = t.write;
  $("topicLabel").textContent = t.topic;
  $("titleLabel").textContent = t.postTitle;
  $("bodyLabel").textContent = t.body;
  $("postTitle").placeholder = t.titlePlaceholder;
  $("postBody").placeholder = t.bodyPlaceholder;
  $("sourceUrlLabel").textContent = isEnglish ? "Article URL" : "기사 주소";
  $("sourceNameLabel").textContent = isEnglish ? "Publisher · author · date" : "언론사 · 기자 · 날짜";
  $("sourceName").placeholder = isEnglish ? "Publisher, company or research group" : "언론사, 기업 또는 연구기관";
  $("sourceLegend").textContent = isEnglish ? "Original article" : "기사 (원문)";
  $("boldButton").textContent = isEnglish ? "Bold" : "굵게";
  $("quoteButton").textContent = isEnglish ? "Callout" : "콜아웃";
  $("formatTools").setAttribute("aria-label", isEnglish ? "Text formatting" : "글 꾸미기");
  $("sourceGuideline").textContent = isEnglish ? "Summarize in your own words and quote no more than a sentence or two. Only upload photos you own or have permission to republish." : "기사는 자신의 문장으로 요약하고, 그대로 옮길 때는 한두 문장만 콜아웃으로 넣으세요. 사진은 직접 촬영했거나 재게시 권한이 있는 것만 등록하세요.";
  $("publishButton").textContent = t.publish;
  $("feedTitle").textContent = t.recent;
  $("refreshButton").textContent = t.refresh + " ↻";
  $("joinLink").textContent = t.join;
  $("searchLabel").textContent = isEnglish ? "Search posts" : "게시글 검색";
  $("communitySearch").placeholder = isEnglish ? "Title, content, author" : "제목, 내용, 작성자 검색";
  const sortLabels = isEnglish ? ["Latest", "Most liked", "Most discussed"] : ["최신순", "좋아요 많은 순", "댓글 많은 순"];
  Array.from($("sortPosts").options).forEach((option, i) => { option.textContent = sortLabels[i]; });
  $("sortPosts").setAttribute("aria-label", isEnglish ? "Sort posts" : "게시글 정렬");
  $("topicFilters").querySelectorAll("button[data-topic]").forEach((button) => {
    const topic = button.dataset.topic || "";
    button.textContent = topic ? t.topics[topics.indexOf(topic)] : t.all;
  });

  // Elements added by this script.
  const moreButton = node("button", "community-more", t.more);
  moreButton.type = "button";
  moreButton.hidden = true;
  $("postList").after(moreButton);

  const moderationButton = node("button", "community-moderation-toggle", t.moderation);
  moderationButton.type = "button";
  moderationButton.hidden = true;
  $("topicFilters").append(moderationButton);

  const cancelEditButton = node("button", "community-cancel-edit", t.cancelWrite);
  cancelEditButton.type = "button";
  const saveDraftButton = node("button", "community-save-draft");
  saveDraftButton.type = "button";
  saveDraftButton.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M7 3v5h8M7 21v-7h10v7"/></svg>';
  saveDraftButton.append(node("span", "", t.saveDraft));
  const composerButtons = node("div", "community-composer-buttons");
  $("publishButton").before(composerButtons);
  composerButtons.append(cancelEditButton, saveDraftButton, $("publishButton"));
  const draftStatus = node("p", "community-draft-status");
  draftStatus.setAttribute("role", "status");
  draftStatus.hidden = true;
  $("postGuideline").parentElement.before(draftStatus);

  // ---------- helpers ----------
  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }
  function button(label, className, onClick) {
    const b = node("button", className || "", label);
    b.type = "button";
    if (onClick) b.addEventListener("click", onClick);
    return b;
  }
  function categoryOf(topic) {
    if (["Announcements", "Notice", "공지", "공지사항"].includes(topic)) return "Announcements";
    if (["News", "뉴스·동향"].includes(topic)) return "News";
    if (["Resources", "기술자료"].includes(topic)) return "Resources";
    if (["Projects", "Showcase", "프로젝트 공유"].includes(topic)) return "Projects";
    if (["Collaboration", "협업 및 모집"].includes(topic)) return "Collaboration";
    return "Discussion";
  }
  function categoryLabel(topic) { return t.topics[topics.indexOf(categoryOf(topic))]; }
  const isAdmin = () => state.role === "ADMIN";
  const canWrite = () => Boolean(state.user) && ["USER", "MEMBER", "ADMIN"].includes(state.role);

  function isSourceTopic(topic) { return ["News", "Resources"].includes(topic); }
  function safeSourceUrl(value) {
    if (typeof value !== "string" || value.length > 2048) return null;
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url : null;
    } catch (_) { return null; }
  }
  function syncSourceFields() {
    const enabled = isSourceTopic($("postTopic").value);
    $("sourceFields").hidden = !enabled;
    for (const id of ["sourceUrl", "sourceName"]) {
      $(id).disabled = !enabled;
      $(id).required = enabled;
    }
  }
  function fillSource(post) {
    $("sourceUrl").value = post?.source_url || "";
    $("sourceName").value = post?.source_name || "";
    syncSourceFields();
  }
  $("postTopic").addEventListener("change", syncSourceFields);
  function syncPostTopics(selected) {
    const allowed = isAdmin() ? topics : topics.slice(1);
    $("postTopic").replaceChildren(...allowed.map((topic) => {
      const option = document.createElement("option");
      option.value = topic;
      option.textContent = categoryLabel(topic);
      return option;
    }));
    $("postTopic").value = allowed.includes(selected) ? selected : "Discussion";
    syncSourceFields();
  }
  function showStatus(text, isError) {
    $("feedStatus").textContent = text || "";
    $("feedStatus").classList.toggle("is-error", Boolean(isError));
  }

  // D1 stores UTC as "YYYY-MM-DD HH:MM:SS" without a zone; Safari rejects that form.
  function parseDate(value) {
    if (!value) return null;
    let text = String(value);
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(text)) text = text.replace(" ", "T") + "Z";
    const date = new Date(text);
    return Number.isFinite(date.getTime()) ? date : null;
  }
  function formatDate(value) {
    const date = parseDate(value);
    if (!date) return "";
    return new Intl.DateTimeFormat(isEnglish ? "en-US" : "ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" }).format(date);
  }

  // Short time for the feed; the full date stays in the title attribute and in the post itself.
  function formatShortDate(value) {
    const date = parseDate(value);
    if (!date) return "";
    const locale = isEnglish ? "en-US" : "ko-KR";
    const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
    if (minutes < 1) return isEnglish ? "just now" : "방금 전";
    const relative = new Intl.RelativeTimeFormat(locale, { numeric: "always" });
    if (minutes < 60) return relative.format(-minutes, "minute");
    if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), "hour");
    if (minutes < 10080) return relative.format(-Math.floor(minutes / 1440), "day");
    const year = (d) => new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: "Asia/Seoul" }).format(d);
    const format = { month: isEnglish ? "short" : "long", day: "numeric", timeZone: "Asia/Seoul" };
    if (year(date) !== year(new Date())) format.year = "numeric";
    return new Intl.DateTimeFormat(locale, format).format(date);
  }
  function timeNode(value, short) {
    const time = node("time", "", short ? formatShortDate(value) : formatDate(value));
    const date = parseDate(value);
    if (date) time.dateTime = date.toISOString();
    if (short) time.title = formatDate(value);
    return time;
  }

  function postUrl(id) {
    const query = new URLSearchParams();
    if (id) query.set("post", id);
    if (isEnglish) query.set("lang", "en");
    const qs = query.toString();
    return "/community/" + (qs ? "?" + qs : "");
  }
  function bookmarkPath(id) { return "/community/?post=" + encodeURIComponent(id); }

  async function api(path, options) {
    const opts = Object.assign({ credentials: "same-origin", cache: "no-store" }, options || {});
    opts.headers = Object.assign({ "Accept": "application/json" }, opts.body ? { "Content-Type": "application/json" } : {}, opts.headers || {});
    let response;
    try { response = await fetch(path, opts); }
    catch (_) { throw new Error(t.loadFailed); }
    const data = await response.json().catch(() => null);
    const fallback = (!opts.method || opts.method === "GET") ? t.loadFailed : t.postFailed;
    if (!response.ok || !data || typeof data !== "object") {
      const code = data && data.error;
      const error = new Error(errorMessages[code] || (data && data.message) || fallback);
      error.code = code;
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function requireSignIn() {
    if (window.sssOpenMemberLogin) window.sssOpenMemberLogin("login");
    else location.href = $("accountLink").href;
  }
  // Returns true when the caller may write; otherwise guides the user.
  function ensureWriter() {
    if (!state.user) { requireSignIn(); return false; }
    if (state.user.suspension && !isAdmin()) { showStatus(t.suspended, true); return false; }
    if (!canWrite()) { showMemberOnly(); return false; }
    return true;
  }

  // Status line shown when the signed-in account cannot post yet.
  function showMemberOnly() {
    showStatus("");
    const link = node("a", "", t.memberOnly);
    link.href = $("accountLink").href;
    $("feedStatus").append(link);
    $("feedStatus").classList.add("is-error");
  }

  // ---------- views ----------
  function setView(view) {
    state.view = view;
    document.body.classList.toggle("community-detail-view", view === "detail");
    const list = view === "list";
    document.querySelector(".community-searchbar").hidden = !list;
    document.querySelector(".community-toolbar").hidden = view === "detail";
    $("refreshButton").hidden = view !== "moderation";
    document.body.classList.toggle("community-moderation-view", view === "moderation");
    moreButton.hidden = !list || !state.hasMore;
    moderationButton.classList.toggle("active", view === "moderation");
    $("feedTitle").textContent = view === "moderation" ? t.moderationTitle : view === "detail" ? (isEnglish ? "Post" : "게시글") : t.recent;
  }

  function hideComposer() {
    $("composer").hidden = true;
    document.querySelector(".community-feed").hidden = false;
  }

  // ---------- post rendering ----------
  // Everyone is a researcher unless they are an administrator or have left.
  function authorName(item, className) {
    const name = node("span", className, item.author_withdrawn ? t.withdrawn : item.author_name || t.researcherBadge);
    if (item.author_admin) name.append(badge(t.adminBadge, "is-admin"));
    else if (!item.author_withdrawn && item.author_name) name.append(badge(t.researcherBadge, "is-researcher"));
    return name;
  }
  function badge(text, className) { return node("span", "community-badge " + (className || ""), text); }

  function icon(path, size) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    for (const [name, value] of Object.entries({ viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": "1.7", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(name, value);
    const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
    shape.setAttribute("d", path);
    svg.append(shape);
    return svg;
  }

  function renderLikeButton(post, compact) {
    const likeButton = button("", "community-like");
    const update = () => {
      likeButton.replaceChildren();
      const heart = icon("M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z", 18);
      if (post.liked) heart.setAttribute("fill", "currentColor");
      const count = Number(post.like_count || 0);
      likeButton.append(heart, document.createTextNode(compact ? String(count) : t.like + " " + count));
      if (compact) likeButton.setAttribute("aria-label", t.like + " " + count);
      likeButton.setAttribute("aria-pressed", String(Boolean(post.liked)));
    };
    update();
    likeButton.addEventListener("click", async () => {
      if (!ensureWriter()) return;
      likeButton.disabled = true;
      try {
        const result = await api("/api/community/posts/" + encodeURIComponent(post.id) + "/like", { method: post.liked ? "DELETE" : "PUT" });
        post.liked = result.liked;
        post.like_count = result.like_count;
        update();
      } catch (error) { showStatus(error.message, true); }
      finally { likeButton.disabled = false; }
    });
    return likeButton;
  }

  // Editorial media is attached to a specific published post, never to arbitrary user HTML.
  const editorialMedia = Object.freeze({
    "529afca6-a9c5-47fc-ac01-78d4236e4154": {
      sourceUrl: "https://www.digitec.ch/en/page/jumper-the-crab-robot-from-kingkong-technology-is-now-open-source-44021",
      image: "/images/community/jumper-kingkong-technology.webp",
      imageCredit: "KingKong Technology",
      focus: "80% 50%",
      imageAlt: "Three red Jumper crab robots on a paved walkway",
      imageAltKo: "보도 위에서 움직이는 빨간색 Jumper 게 로봇 세 대",
      videoId: "9V_IjaDfesg",
      start: 2,
      videoTitle: "Tiny crab robots dance alongside WALL-E in Zhejiang, China",
      videoCredit: "VBear media"
    }
  });

  function createPhotoViewer(media) {
    const label = isEnglish ? "View photo" : "사진 보기";
    const trigger = button(label, "community-media-link community-photo-trigger");
    trigger.setAttribute("aria-haspopup", "dialog");
    const dialog = node("dialog", "community-photo-dialog");
    dialog.setAttribute("aria-label", label);
    const panel = node("div", "community-photo-panel");
    const toolbar = node("div", "community-photo-toolbar");
    const credit = node("span", "community-photo-credit", (isEnglish ? "Photo: " : "사진 출처: ") + media.imageCredit);
    const close = button(isEnglish ? "Close ×" : "닫기 ×", "community-photo-close", () => dialog.close());
    close.autofocus = true;
    toolbar.append(credit, close);
    const photo = node("img", "community-photo-full");
    photo.alt = isEnglish ? media.imageAlt : media.imageAltKo;
    panel.append(toolbar, photo);
    dialog.append(panel);
    trigger.addEventListener("click", () => {
      if (dialog.open) return;
      photo.src = media.image;
      dialog.showModal();
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    });
    return { trigger, dialog };
  }

  function getEditorialMedia(post) {
    if (post.media != null) {
      const m = post.media;
      const image = m.has_image ? "/api/community/posts/" + encodeURIComponent(post.id) + "/image" :
        m.image_ref === "jumper" && Object.hasOwn(editorialMedia, post.id) ? editorialMedia[post.id].image : null;
      const videoId = /^[A-Za-z0-9_-]{11}$/.test(m.video_id || "") ? m.video_id : null;
      if (!image && !videoId) return null;
      return { image, imageCredit: m.image_credit || "", imageAlt: m.image_alt || "Attached photo",
        imageAltKo: m.image_alt || "첨부 사진", videoId, start: Number(m.video_start) || 0,
        videoTitle: m.video_title || (isEnglish ? "YouTube video" : "YouTube 영상"), videoCredit: m.video_credit || "" };
    }
    const media = Object.hasOwn(editorialMedia, post.id) && editorialMedia[post.id];
    return media && categoryOf(post.topic) === "News" && post.source_url === media.sourceUrl ? media : null;
  }

  // A post with a video but no photo shows the picture YouTube provides for that video.
  function videoThumbnail(media) { return "https://i.ytimg.com/vi/" + media.videoId + "/hqdefault.jpg"; }

  function renderEditorialMedia(post) {
    const media = getEditorialMedia(post);
    if (!media) return null;
    const figure = node("figure", "community-media");
    const photoViewer = media.image ? createPhotoViewer(media) : null;
    if (!media.videoId && photoViewer) {
      const preview = button("", "community-photo-only", () => photoViewer.trigger.click());
      preview.setAttribute("aria-label", isEnglish ? "View photo" : "사진 보기");
      const photo = node("img", "");
      photo.src = media.image; photo.alt = isEnglish ? media.imageAlt : media.imageAltKo; photo.loading = "lazy";
      preview.append(photo);
      const caption = node("figcaption", "community-media-caption");
      caption.append(node("span", "", (isEnglish ? "Photo: " : "사진 출처: ") + media.imageCredit), photoViewer.trigger);
      figure.append(preview, caption, photoViewer.dialog);
      return figure;
    }
    const player = node("div", "community-media-player");
    const play = node("button", "community-media-play");
    play.type = "button";
    play.setAttribute("aria-label", (isEnglish ? "Play YouTube video: " : "YouTube 영상 재생: ") + media.videoTitle);
    const image = node("img", "community-media-image");
    image.src = media.image || videoThumbnail(media);
    image.alt = isEnglish ? media.imageAlt : media.imageAltKo;
    image.loading = "lazy";
    image.decoding = "async";
    const symbol = node("span", "community-media-symbol");
    symbol.append(icon("M8 5.5v13l11-6.5Z", 30));
    if (!media.image) { image.classList.add("is-video-still"); image.alt = ""; image.referrerPolicy = "no-referrer"; image.addEventListener("error", () => image.remove()); }
    play.append(image);
    play.append(symbol);
    player.append(play);

    const watchUrl = new URL("https://www.youtube.com/watch");
    watchUrl.searchParams.set("v", media.videoId);
    watchUrl.searchParams.set("t", media.start + "s");
    const openLink = (label, href) => {
      const link = node("a", "community-media-link", label);
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      return link;
    };
    play.addEventListener("click", () => {
      const frame = node("iframe", "community-media-frame");
      const embedUrl = new URL("https://www.youtube-nocookie.com/embed/" + media.videoId);
      embedUrl.searchParams.set("autoplay", "1");
      embedUrl.searchParams.set("start", String(media.start));
      frame.src = embedUrl.href;
      frame.title = media.videoTitle;
      frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      player.replaceChildren(frame);
      frame.focus();
    }, { once: true });
    const caption = node("figcaption", "community-media-caption");
    const credits = node("div", "community-media-credits");
    if (media.image) credits.append(node("span", "", (isEnglish ? "Photo: " : "사진 출처: ") + media.imageCredit));
    credits.append(node("span", "community-video-credit", (isEnglish ? "Video: " : "영상 출처: ") + "YouTube" + (media.videoCredit ? " · " + media.videoCredit : "")));
    const links = node("div", "community-media-links");
    if (photoViewer) links.append(photoViewer.trigger);
    links.append(openLink(isEnglish ? "Watch on YouTube" : "YouTube에서 보기", watchUrl.href));
    caption.append(credits, links);
    figure.append(player, caption);
    if (photoViewer) figure.append(photoViewer.dialog);
    return figure;
  }

  // The feed shows a small preview; the player opens in the post itself.
  function renderThumbnail(post, open) {
    const media = getEditorialMedia(post);
    if (!media) return null;
    const link = node("a", "community-post-thumb");
    link.href = postUrl(post.id);
    link.tabIndex = -1; // the title is the same link
    link.setAttribute("aria-hidden", "true");
    link.addEventListener("click", open);
    if (media.image || media.videoId) {
      const image = node("img", "");
      if (!media.image) { image.classList.add("is-video-still"); image.referrerPolicy = "no-referrer"; image.addEventListener("error", () => image.remove()); }
      image.src = media.image || videoThumbnail(media);
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      const editorial = Object.values(editorialMedia).find((item) => media.image && item.image === media.image);
      if (editorial?.focus) image.style.objectPosition = editorial.focus;
      link.append(image);
    }
    if (media.videoId) link.append(node("span", "community-thumb-label", isEnglish ? "Video" : "영상"));
    return link;
  }

  // Post text marks: **bold**, [title](address), plain http(s) addresses and "> " callout lines.
  const BOLD = /\*\*(\S(?:.*?\S)?)\*\*/g;
  const TITLE_LINK = /\[([^\[\]\n]+)\]\((https?:\/\/(?:[^\s()<>]|\([^\s()<>]*\))+)\)/gi;
  // Plain addresses stop at the first non-ASCII character, so "https://a.com에서" links only the address.
  const INLINE = new RegExp(BOLD.source + "|" + TITLE_LINK.source + "|(https?:\\/\\/[\\x21-\\x3b\\x3d\\x3f-\\x7e]+)", "gi");
  // Punctuation that ends the sentence, and a closing bracket opened before the address, are not part of it.
  function trimAddress(address) {
    for (;;) {
      const last = address.slice(-1);
      const open = { ")": "(", "]": "[", "}": "{" }[last];
      if (open ? address.split(last).length > address.split(open).length : /[.,;:!?'"*]/.test(last)) address = address.slice(0, -1);
      else return address;
    }
  }
  function textLink(label, address) {
    const url = safeSourceUrl(address);
    if (!url) return null;
    // A title that is itself an address could hide where the link goes: show the real address instead.
    const link = node("a", "community-body-link", /^\s*(?:https?:|www\.)/i.test(label) ? address : label);
    link.href = url.href;
    if (!/(?:^|\.)sssrobotics\.com$/i.test(url.hostname)) {
      link.target = "_blank";
      link.rel = "noopener noreferrer nofollow ugc";
    }
    return link;
  }
  function appendInline(target, text) {
    let last = 0;
    for (const match of text.matchAll(INLINE)) {
      const [whole, bold, title, titleAddress, address] = match;
      let end = match.index + whole.length;
      let element;
      if (bold) {
        element = node("strong", "community-body-bold");
        appendInline(element, bold);
      } else {
        const plain = address && trimAddress(address);
        element = textLink(title || plain, titleAddress || plain);
        if (!element) continue;
        if (plain) end = match.index + plain.length;
      }
      target.append(text.slice(last, match.index), element);
      last = end;
    }
    target.append(text.slice(last));
  }
  function plainText(text, truncated) {
    let plain = String(text || "").replace(/^> ?/gm, "").replace(TITLE_LINK, "$1").replace(BOLD, "$1");
    if (truncated) plain = plain.replace(/\[([^\[\]\n]+)\]\(h[^\s)]*$/i, "$1").replace(/\*\*(?=[^*]*$)|\*$/, ""); // a mark cut off by the preview length
    return plain;
  }
  // A short line reads as a subheading when it is bold on its own or sits directly above a bullet list.
  function fillBody(body, text) {
    const lines = text.split("\n");
    const bullet = /^\s*[•·\-*]\s/;
    lines.forEach((line, i) => {
      if (/^> ?\S/.test(line)) {
        const quote = line.replace(/^> ?/, "");
        if (!/^> ?\S/.test(lines[i - 1] || "")) body.append(node("span", "community-body-quote"));
        else body.lastElementChild.append("\n");
        appendInline(body.lastElementChild, quote);
        return;
      }
      const alone = /^\s*\*\*([^*]+)\*\*\s*$/.exec(line);
      const marked = alone ? alone[1].trim() : line;
      const plain = plainText(marked);
      const heading = plain.trim() && plain.length <= 40 && !(lines[i - 1] || "").trim() &&
        (alone || (!bullet.test(line) && bullet.test(lines[i + 1] || "")));
      const newline = i < lines.length - 1 ? "\n" : "";
      if (heading) {
        const strong = node("strong", "community-body-heading");
        appendInline(strong, marked);
        body.append(strong, newline);
      } else { appendInline(body, line); body.append(newline); }
    });
  }

  // Adds a picture to the article card (3:7 with the text): the article's own preview picture, or the post's
  // photo or video still when the publisher does not serve one. Without any the card stays as it is.
  async function addSourceImage(card, post) {
    const media = getEditorialMedia(post);
    const choices = [];
    try {
      const { image } = await api("/api/community/posts/" + encodeURIComponent(post.id) + "/source-image", { method: "GET" });
      if (image && safeSourceUrl(image)) choices.push({ src: image });
    } catch (_) { /* use the post's own picture */ }
    const editorial = Object.values(editorialMedia).find((item) => media?.image && item.image === media.image);
    if (media?.image) choices.push({ src: media.image, focus: editorial?.focus });
    if (media?.videoId) choices.push({ src: videoThumbnail(media), video: true });
    const tryNext = () => {
      const choice = choices.shift();
      if (!choice) return;
      const image = node("img", choice.video ? "is-video-still" : "");
      image.alt = "";
      image.decoding = "async";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", tryNext);
      image.addEventListener("load", () => {
        if (image.naturalWidth < 80 || image.naturalHeight < 60) { tryNext(); return; } // an icon or a tracking pixel
        const frame = node("span", "community-source-image");
        frame.append(image);
        card.prepend(frame);
        card.classList.add("has-image");
      });
      if (choice.focus) image.style.objectPosition = choice.focus;
      image.src = choice.src;
    };
    tryNext();
  }

  function renderPost(post, options) {
    const detail = Boolean(options && options.detail);
    const card = node("article", "community-post-card" + (detail ? " is-detail" : " is-summary") + (post.pinned ? " is-pinned" : "") + (post.status === "hidden" ? " is-hidden" : ""));
    card.dataset.postId = post.id;
    const open = (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      openPost(post.id, true);
    };

    const meta = node("div", "community-post-meta");
    const topic = node("span", "community-post-topic", categoryLabel(post.topic));
    if (post.pinned) meta.append(badge(t.pinned, "is-pin"));
    if (post.status === "hidden") meta.append(badge(t.hiddenBadge, "is-hidden"));
    if (!detail) meta.append(topic);
    const author = authorName(post, "community-author");
    meta.append(author, timeNode(post.created_at, !detail));
    if (post.updated_at && post.created_at && post.updated_at !== post.created_at) meta.append(node("span", "community-edited", "(" + t.edited + ")"));

    const heading = node(detail ? "h1" : "h3", "community-post-title");
    if (detail) heading.textContent = post.title || "";
    else {
      const link = node("a", "community-post-link", post.title || "");
      link.href = postUrl(post.id);
      link.addEventListener("click", open);
      heading.append(link);
    }
    const sourceUrl = isSourceTopic(categoryOf(post.topic)) && safeSourceUrl(post.source_url);
    const hasSource = Boolean(sourceUrl && post.source_name);

    if (detail) {
      card.append(topic, heading, meta);
      const media = renderEditorialMedia(post);
      if (media) card.append(media);
      const body = node("p", "community-post-body is-full");
      fillBody(body, post.body || "");
      card.append(body);
      if (hasSource) {
        const source = node("a", "community-source-card");
        source.href = sourceUrl.href;
        source.target = "_blank";
        source.rel = "noopener noreferrer nofollow ugc";
        const info = node("div", "community-source-info");
        info.append(node("strong", "", isEnglish ? "Read the original article" : "원문 기사 읽기"), node("small", "", post.source_name));
        source.append(info, icon("M7 17 17 7M8 7h9v9", 20));
        card.append(source);
        addSourceImage(source, post);
      }
    } else {
      const text = plainText(post.body, post.truncated).replace(/\s*\n\s*/g, " ") + (post.truncated ? "…" : "");
      card.append(meta, heading, node("p", "community-post-body", text));
      const thumbnail = renderThumbnail(post, open);
      if (thumbnail) { card.classList.add("has-thumb"); card.append(thumbnail); }
    }
    const actions = node("div", "community-post-actions");
    const commentTotal = Number(post.comment_count || 0);
    if (detail) {
      const saved = () => bookmarks.has(bookmarkPath(post.id));
      const bookmarkButton = button(saved() ? t.saved : t.bookmark, "", () => toggleBookmark(post, bookmarkButton));
      const tools = node("div", "community-post-tools");
      tools.append(bookmarkButton, button(t.copyLink, "", () => copyLink(post.id)));
      actions.append(renderLikeButton(post), tools);
    } else {
      const commentsButton = button("", "community-comment-count", () => openPost(post.id, true, { comments: true }));
      commentsButton.setAttribute("aria-label", t.comments + " " + commentTotal);
      commentsButton.append(icon("M4 4.5h16v12h-8L7 20.5v-4H4Z", 18), String(commentTotal));
      actions.append(renderLikeButton(post, true), commentsButton);
      if (hasSource) actions.append(node("span", "community-post-source", (isEnglish ? "Source: " : "출처 ") + post.source_name.split(" · ")[0]));
    }

    const manage = node("div", "community-post-manage");
    // One order for every post: pin, hide, edit (own) or report (others), delete.
    if (isAdmin()) {
      manage.append(button(post.pinned ? t.unpin : t.pin, "", () => moderatePost(post, post.pinned ? "unpin" : "pin")));
      manage.append(button(post.status === "hidden" ? t.unhide : t.hide, "", () => moderatePost(post, post.status === "hidden" ? "unhide" : "hide")));
    }
    if (post.mine) manage.append(button(t.editAction, "", () => startEdit(post)));
    else if (state.user) manage.append(button(t.report, "is-quiet", () => openReport("post", post.id)));
    if (post.mine || isAdmin()) manage.append(button(t.deleteAction, "is-danger", () => deletePost(post)));
    if (manage.childElementCount) actions.append(manage);

    card.append(actions);
    if (detail) {
      const section = node("section", "community-comments");
      const commentsHeading = node("h2", "community-comments-title", t.comments + " " + commentTotal);
      const commentsPanel = node("div", "community-comments-panel");
      section.append(commentsHeading, commentsPanel);
      card.append(section);
      loadComments(post, commentsPanel, commentsHeading);
    }
    return card;
  }

  function renderComment(post, comment, refresh) {
    const item = node("div", "community-comment");
    const meta = node("div", "community-comment-meta");
    const name = authorName(comment, "community-comment-name");
    meta.append(name, node("span", "community-comment-date", formatDate(comment.created_at)));
    const tools = node("span", "community-comment-tools");
    if (comment.mine || isAdmin()) {
      tools.append(button(t.deleteAction, "is-danger", async () => {
        if (!confirm(t.confirmDeleteComment)) return;
        try {
          await api("/api/community/posts/" + encodeURIComponent(post.id) + "/comments/" + encodeURIComponent(comment.id), { method: "DELETE" });
          post.comment_count = Math.max(0, Number(post.comment_count || 0) - 1);
          showStatus(t.deleted);
          refresh();
        } catch (error) { showStatus(error.message, true); }
      }));
    }
    if (state.user && !comment.mine) tools.append(button(t.report, "is-quiet", () => openReport("comment", comment.id)));
    meta.append(tools);
    item.append(meta, node("p", "community-comment-body", comment.body || ""));
    return item;
  }

  async function loadComments(post, panel, heading) {
    panel.replaceChildren(node("p", "community-feed-status", t.loading));
    const refresh = () => loadComments(post, panel, heading);
    try {
      const result = await api("/api/community/posts/" + encodeURIComponent(post.id), { method: "GET" });
      const comments = result.comments || [];
      post.comment_count = comments.length;
      for (const cached of [...state.posts, ...state.pinned]) {
        if (cached.id === post.id) cached.comment_count = comments.length;
      }
      heading.textContent = t.comments + " " + comments.length;
      panel.replaceChildren();
      const list = node("div");
      if (!comments.length) list.append(node("p", "community-feed-status", t.noComments));
      else comments.forEach((comment) => list.append(renderComment(post, comment, refresh)));
      panel.append(list);

      if (canWrite() && !(state.user && state.user.suspension && !isAdmin())) {
        const form = node("form", "community-comment-form");
        const textarea = node("textarea");
        textarea.required = true;
        textarea.maxLength = 3000;
        textarea.rows = 3;
        textarea.setAttribute("aria-label", t.commentPlaceholder);
        textarea.placeholder = t.commentPlaceholder;
        const submit = node("button", "", t.sendComment);
        submit.type = "submit";
        form.append(textarea, submit);
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          if (!textarea.value.trim()) return;
          submit.disabled = true;
          try {
            await api("/api/community/posts/" + encodeURIComponent(post.id) + "/comments", { method: "POST", body: JSON.stringify({ body: textarea.value.trim() }) });
            showStatus(t.commentAdded);
            await refresh();
          } catch (error) {
            showStatus(error.message || t.commentFailed, true);
            submit.disabled = false;
          }
        });
        panel.append(form);
      } else {
        const notice = node("a", "community-new-link", !state.user ? t.signInToWrite : state.user.suspension ? t.suspended : t.memberOnly);
        notice.href = $("accountLink").href;
        if (!state.user) notice.addEventListener("click", (event) => { event.preventDefault(); requireSignIn(); });
        panel.append(notice);
      }
    } catch (error) {
      panel.replaceChildren(node("p", "community-feed-status", error.message || t.loadFailed));
    }
  }

  // ---------- actions ----------
  async function loadBookmarks() {
    if (!state.user) { bookmarks = new Set(); return; }
    try {
      const result = await api("/api/community/bookmarks", { method: "GET" });
      bookmarks = new Set((result.bookmarks || []).map((item) => item.target_path));
    } catch (_) { bookmarks = new Set(); }
  }

  async function toggleBookmark(post, target) {
    if (!state.user) { requireSignIn(); return; }
    const path = bookmarkPath(post.id);
    const isSaved = bookmarks.has(path);
    target.disabled = true;
    try {
      await api("/api/community/bookmarks", { method: isSaved ? "DELETE" : "POST", body: JSON.stringify({ path: path, title: post.title }) });
      if (isSaved) bookmarks.delete(path); else bookmarks.add(path);
      target.textContent = bookmarks.has(path) ? t.saved : t.bookmark;
    } catch (error) { showStatus(error.message, true); }
    finally { target.disabled = false; }
  }

  async function copyLink(id) {
    const url = location.origin + postUrl(id);
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) { await navigator.share({ url: url }); return; }
      await navigator.clipboard.writeText(url);
      showStatus(t.copied);
    } catch (error) {
      if (error && error.name === "AbortError") return;
      window.prompt(t.copyLink, url);
    }
  }

  async function deletePost(post) {
    if (!confirm(t.confirmDeletePost)) return;
    try {
      await api("/api/community/posts/" + encodeURIComponent(post.id), { method: "DELETE" });
      bookmarks.delete(bookmarkPath(post.id));
      if (state.view === "detail") { history.replaceState(null, "", postUrl()); await showList(); }
      else if (state.view === "moderation") await openModeration();
      else await loadPosts(true);
      showStatus(t.deleted);
    } catch (error) { showStatus(error.message, true); }
  }

  async function moderatePost(post, action) {
    if (action === "hide" && !confirm(t.confirmHide)) return;
    try {
      await api("/api/community/posts/" + encodeURIComponent(post.id) + "/moderate", { method: "POST", body: JSON.stringify({ action: action }) });
      if (state.view === "detail") await openPost(post.id, false);
      else if (state.view === "moderation") await openModeration();
      else await loadPosts(true);
    } catch (error) { showStatus(error.message, true); }
  }

  // ---------- attachment composer ----------
  const mediaLabels = { mediaLegend: "Add a photo", videoLegend: "Add a video", mediaPhotoLabel: "Cover photo",
    mediaPhotoHint: "Choose a file, drop one here, or paste a copied image. JPG, PNG, WebP · up to 10 MB", mediaPhotoRemove: "Remove photo",
    mediaPhotoCreditLabel: "Photo credit", mediaPhotoAltLabel: "Photo description (optional)",
    mediaPermissionLabel: "I took this photo or have permission to republish it.",
    mediaVideoLabel: "YouTube video URL", mediaVideoTitleLabel: "Video title (optional)",
    mediaVideoCreditLabel: "Video channel / credit (optional)" };
  if (isEnglish) for (const [id, label] of Object.entries(mediaLabels)) $(id).textContent = label;
  let photoDraft = { mode: "remove" }, photoVersion = 0, photoPending = false;
  function syncPhoto() {
    const exists = photoDraft.mode !== "remove";
    $("mediaPhotoPanel").hidden = !exists;
    $("mediaPhotoFields").hidden = !exists;
    $("mediaPhotoPreview").src = exists ? photoDraft.src : "";
    $("mediaPhotoCredit").required = exists;
    $("mediaPermissionRow").hidden = photoDraft.mode !== "replace";
    $("mediaPhotoPermission").required = photoDraft.mode === "replace";
    $("photoState").textContent = exists ? (isEnglish ? "Added" : "첨부됨") : "";
  }
  function fillMedia(post) {
    photoVersion++; photoPending = false;
    const m = post ? getEditorialMedia(post) : null;
    photoDraft = m?.image ? { mode: "keep", src: m.image } : { mode: "remove" };
    $("mediaPhotoFile").value = "";
    $("mediaPhotoCredit").value = m?.imageCredit || "";
    $("mediaPhotoAlt").value = post?.media?.image_alt || (m?.image ? (isEnglish ? m.imageAlt : m.imageAltKo) : "");
    $("mediaPhotoPermission").checked = false;
    $("mediaVideoUrl").value = m?.videoId ? "https://www.youtube.com/watch?v=" + m.videoId + (m.start ? "&t=" + m.start + "s" : "") : "";
    $("mediaVideoTitle").value = m?.videoTitle || "";
    $("mediaVideoCredit").value = m?.videoCredit || "";
    $("mediaStatus").textContent = "";
    $("bodyHint").textContent = "";
    $("photoZone").open = $("videoZone").open = false;
    syncPhoto();
    syncVideoStatus();
  }
  async function optimizePhoto(file) {
    if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 10*1024*1024) throw new Error("invalid");
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 40000000) throw new Error("invalid");
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      let scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      for (let attempt = 0; attempt < 5; attempt++, scale *= .75) {
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        for (const quality of [.85,.72,.55]) {
          const src = canvas.toDataURL("image/jpeg", quality);
          const data = src.split(",")[1];
          if (data && data.length * 3 / 4 <= 220*1024) return { mode: "replace", src, data };
        }
      }
      throw new Error("invalid");
    } finally { URL.revokeObjectURL(url); }
  }
  async function usePhoto(file) {
    if (!file) return;
    const version = ++photoVersion; photoPending = true;
    $("photoZone").open = true;
    $("mediaStatus").textContent = isEnglish ? "Optimizing photo…" : "사진 최적화 중…";
    try {
      const draft = await optimizePhoto(file);
      if (version !== photoVersion) return;
      photoDraft = draft;
      $("mediaPhotoPermission").checked = false;
      syncPhoto();
      scheduleAutosave();
      $("mediaStatus").textContent = isEnglish ? "Photo ready." : "사진 등록 준비 완료";
    } catch (_) {
      if (version !== photoVersion) return;
      $("mediaPhotoFile").value = "";
      $("mediaStatus").textContent = isEnglish ? "Choose a valid JPG, PNG or WebP up to 10 MB." : "10MB 이하의 올바른 JPG, PNG, WebP 사진을 선택해 주세요.";
    } finally { if (version === photoVersion) photoPending = false; }
  }
  $("mediaPhotoFile").addEventListener("change", () => usePhoto($("mediaPhotoFile").files[0]));
  // A copied or dropped image goes to the photo field, wherever it is pasted in the form.
  const imageFile = (data) => Array.from(data?.files || []).find((file) => file.type.startsWith("image/"));
  $("composer").addEventListener("paste", (event) => {
    const file = imageFile(event.clipboardData);
    if (!file || event.clipboardData.getData("text/plain")) return;
    event.preventDefault();
    usePhoto(file);
    $("photoZone").scrollIntoView({ block: "nearest" });
  });
  const photoZone = $("photoZone");
  photoZone.addEventListener("dragover", (event) => {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    photoZone.classList.add("is-dropping");
  });
  photoZone.addEventListener("dragleave", (event) => { if (!photoZone.contains(event.relatedTarget)) photoZone.classList.remove("is-dropping"); });
  photoZone.addEventListener("drop", (event) => {
    photoZone.classList.remove("is-dropping");
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    usePhoto(event.dataTransfer.files[0]);
  });
  $("mediaPhotoRemove").addEventListener("click", () => {
    photoVersion++; photoPending = false; photoDraft = { mode: "remove" };
    $("mediaPhotoFile").value = ""; $("mediaPhotoCredit").value = ""; $("mediaPhotoAlt").value = "";
    $("mediaPhotoPermission").checked = false; $("mediaStatus").textContent = ""; syncPhoto();
  });
  function mediaPayload() {
    if (photoPending) throw new Error(isEnglish ? "Wait for photo optimization." : "사진 최적화가 끝날 때까지 기다려 주세요.");
    return { photo_mode: photoDraft.mode, image_data: photoDraft.data, image_credit: $("mediaPhotoCredit").value.trim(),
      image_alt: $("mediaPhotoAlt").value.trim(), photo_permission: $("mediaPhotoPermission").checked,
      video_url: $("mediaVideoUrl").value.trim(), video_title: $("mediaVideoTitle").value.trim(),
      video_credit: $("mediaVideoCredit").value.trim() };
  }
  // ---------- links and pasted notes ----------
  function youtubeId(value) {
    const url = safeSourceUrl(value.trim());
    if (!url || url.protocol !== "https:") return null;
    let id = "";
    if (url.hostname === "youtu.be") id = url.pathname.slice(1);
    else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
      id = url.pathname === "/watch" ? url.searchParams.get("v") || "" : /^\/(?:shorts|live|embed)\/([^/]+)$/.exec(url.pathname)?.[1] || "";
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  }
  function syncVideoStatus() {
    const value = $("mediaVideoUrl").value.trim();
    const ok = !value || Boolean(youtubeId(value));
    $("videoStatus").classList.toggle("is-error", !ok);
    $("videoState").textContent = !value ? "" : ok ? (isEnglish ? "Added" : "첨부됨") : (isEnglish ? "Check the address" : "주소 확인 필요");
    $("videoStatus").textContent = !value ? "" : ok ? (isEnglish ? "The video will play inside the post." : "게시글 안에서 영상이 재생됩니다.")
      : (isEnglish ? "Enter the address of a YouTube video." : "YouTube 영상 주소를 확인해 주세요.");
  }
  $("mediaVideoUrl").addEventListener("input", syncVideoStatus);
  const publishers = { "irobotnews.com": "로봇신문", "aitimes.com": "AI타임스", "etnews.com": "전자신문", "zdnet.co.kr": "ZDNet Korea",
    "yna.co.kr": "연합뉴스", "spectrum.ieee.org": "IEEE Spectrum", "therobotreport.com": "The Robot Report", "techcrunch.com": "TechCrunch" };
  function suggestPublisher() {
    const url = safeSourceUrl($("sourceUrl").value.trim());
    if (!url || $("sourceName").value.trim()) return;
    const host = url.hostname.replace(/^(www|m)\./, "");
    if (Object.hasOwn(publishers, host)) $("sourceName").value = publishers[host];
  }
  $("sourceUrl").addEventListener("change", suggestPublisher);
  // Splits notes like "* 영상자료 : https://…" into the matching empty fields; the rest stays in the body.
  function splitNotes(text) {
    const found = {};
    const rest = [];
    for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
      const match = /^\s*(?:[*•·-]\s*)?(영상자료|영상|유튜브|YouTube|Video|기사|원문|출처|Article|Source)\s*[:：]\s*(https?:\/\/\S+)\s*$/i.exec(line);
      const isVideo = match && /^(영상|유튜브|youtube|video)/i.test(match[1]);
      if (match && isVideo && !found.video && !$("mediaVideoUrl").value.trim() && youtubeId(match[2])) found.video = match[2];
      else if (match && !isVideo && !found.article && !$("sourceUrl").value.trim() && safeSourceUrl(match[2])) found.article = match[2];
      else rest.push(line);
    }
    if (!found.video && !found.article) return null;
    // Labels with nothing useful after them are only the outline of the notes.
    found.body = rest.filter((line) => !/^\s*(?:[*•·-]\s*)?(?:(?:사진자료|사진)\s*[:：]\s*(?:사진\s*첨부)?|내용\s*[:：]\s*(?:기사\s*발췌)?)\s*$/.test(line))
      .map((line) => line.replace(/^\s*(?:[*•·-]\s*)?내용\s*[:：]\s*/, "")).join("\n").trim();
    return found;
  }
  function insertBody(text) {
    const field = $("postBody");
    field.focus();
    field.setRangeText(text, field.selectionStart, field.selectionEnd, "end");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  $("postBody").addEventListener("paste", (event) => {
    const notes = splitNotes(event.clipboardData?.getData("text/plain") || "");
    if (!notes) return;
    event.preventDefault();
    if (notes.video) { $("mediaVideoUrl").value = notes.video; syncVideoStatus(); }
    if (notes.article) {
      if (!isSourceTopic($("postTopic").value)) { $("postTopic").value = "News"; syncSourceFields(); }
      $("sourceUrl").value = notes.article;
      suggestPublisher();
    }
    insertBody(notes.body);
    const moved = [notes.video && (isEnglish ? "video" : "영상"), notes.article && (isEnglish ? "article" : "기사")].filter(Boolean);
    $("bodyHint").textContent = isEnglish ? "Moved to their fields: " + moved.join(", ") : moved.join("·") + " 주소를 해당 칸에 넣었습니다.";
    $("bodyHint").classList.add("is-done");
    setTimeout(() => { $("bodyHint").textContent = ""; }, 6000);
  });
  // Wraps the selected text of each line in ** marks, or removes them. List and callout marks stay outside.
  function toggleBold() {
    const field = $("postBody");
    if (field.disabled) return;
    let start = field.selectionStart, end = field.selectionEnd;
    const value = field.value;
    while (start < end && /\s/.test(value[start])) start++;
    while (end > start && /\s/.test(value[end - 1])) end--;
    if (start > 1 && start < end && value.slice(start - 2, start) === "**" && value.slice(end, end + 2) === "**") { start -= 2; end += 2; }
    const parts = value.slice(start, end).split("\n").map((line) => /^(\s*(?:> ?)?(?:[•·\-*]\s+)?)(.*?)(\s*)$/.exec(line));
    const filled = parts.filter((part) => part[2]);
    const isBold = (text) => /^\*\*[^*]+\*\*$/.test(text);
    const remove = filled.length > 0 && filled.every((part) => isBold(part[2]));
    const sample = isEnglish ? "bold text" : "굵은 글씨";
    const next = !filled.length ? "**" + sample + "**"
      : parts.map((part) => part[1] + (!part[2] ? "" : remove ? part[2].slice(2, -2) : "**" + part[2].replace(BOLD, "$1") + "**") + part[3]).join("\n");
    field.focus();
    field.setRangeText(next, start, end, "select");
    if (!filled.length) field.setSelectionRange(start + 2, start + 2 + sample.length); // typing replaces the sample
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  $("boldButton").addEventListener("click", toggleBold);
  $("postBody").addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "b") { event.preventDefault(); toggleBold(); }
  });
  // Keep the text field focused, so the phone keyboard and the selection stay.
  $("formatTools").addEventListener("mousedown", (event) => event.preventDefault());
  // A closed section would hide the field that needs attention.
  $("postForm").addEventListener("invalid", (event) => { const section = event.target.closest("details"); if (section) section.open = true; }, true);
  // Marks the selected lines (or the current line) as a callout, or removes the mark.
  $("quoteButton").addEventListener("click", () => {
    const field = $("postBody");
    if (field.disabled) return;
    const start = field.value.lastIndexOf("\n", field.selectionStart - 1) + 1;
    let end = field.value.indexOf("\n", field.selectionEnd);
    if (end < 0) end = field.value.length;
    const lines = field.value.slice(start, end).split("\n");
    const quoted = lines.every((line) => !line.trim() || line.startsWith(">")) && lines.some((line) => line.startsWith(">"));
    const next = lines.map((line) => quoted ? line.replace(/^> ?/, "") : line.trim() || lines.length === 1 ? "> " + line : line).join("\n");
    field.focus();
    field.setRangeText(next, start, end, "end");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  fillMedia(null);

  // ---------- composer ----------
  // The composer has its own history entry, so Back closes it and returns to the same spot.
  let composerReturn = null; // { url, scrollY } while that entry is current
  let newDraft = false; // an unfinished new post stays in the form after Back
  let editSnapshot = "";
  function composerValues() {
    return JSON.stringify([...["postTitle", "postBody", "postTopic", "sourceUrl", "sourceName", "mediaPhotoCredit", "mediaPhotoAlt",
      "mediaVideoUrl", "mediaVideoTitle", "mediaVideoCredit"].map((id) => $(id).value), photoVersion]);
  }
  function clearComposer() {
    state.editingId = null;
    newDraft = false;
    $("postTitle").value = "";
    $("postBody").value = "";
    fillSource(null);
    fillMedia(null);
  }
  // ---------- drafts of a new post ----------
  // Kept only in this browser, one per account: { saved, auto }, each { time, values, photo }.
  // "saved" comes from the save button; "auto" protects against reloads and closed tabs.
  const draftFields = ["postTitle", "postBody", "postTopic", "sourceUrl", "sourceName", "mediaPhotoCredit", "mediaPhotoAlt",
    "mediaVideoUrl", "mediaVideoTitle", "mediaVideoCredit"];
  let autosaveTimer = 0;
  const draftKey = () => "sss-community-draft-v1:" + state.user.id;
  function readDrafts() {
    if (!state.user) return {};
    try { const d = JSON.parse(localStorage.getItem(draftKey()) || "{}"); return d && typeof d === "object" ? d : {}; } catch (_) { return {}; }
  }
  function writeDrafts(drafts) {
    if (!drafts.saved && !drafts.auto) { try { localStorage.removeItem(draftKey()); } catch (_) {} return; }
    localStorage.setItem(draftKey(), JSON.stringify(drafts));
  }
  function captureDraft() {
    return { time: Date.now(), values: Object.fromEntries(draftFields.map((id) => [id, $(id).value])),
      photo: photoDraft.mode === "replace" ? { data: photoDraft.data, permission: $("mediaPhotoPermission").checked } : null };
  }
  function hasDraftContent() {
    return photoDraft.mode !== "remove" || photoPending || draftFields.some((id) => id !== "postTopic" && $(id).value.trim());
  }
  const sameDraft = (a, b) => Boolean(a && b) && JSON.stringify([a.values, a.photo]) === JSON.stringify([b.values, b.photo]);
  function draftTime(time) {
    const today = new Date(time).toDateString() === new Date().toDateString();
    return new Intl.DateTimeFormat(isEnglish ? "en-US" : "ko-KR", today ? { timeStyle: "short" } : { dateStyle: "medium", timeStyle: "short" }).format(time);
  }
  function showDraftStatus(text, options) {
    draftStatus.setAttribute("aria-live", options?.quiet ? "off" : "polite");
    draftStatus.classList.toggle("is-error", Boolean(options?.error));
    draftStatus.replaceChildren(node("span", "", text));
    if (options?.startOver) draftStatus.append(button(t.newPost, "community-draft-reset", startOver));
    draftStatus.hidden = !text;
  }
  function autosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = 0;
    if (!newDraft || state.editingId || !state.user) return;
    const drafts = readDrafts(), now = captureDraft();
    if (!hasDraftContent() || sameDraft(now, drafts.saved)) {
      if (drafts.auto) { delete drafts.auto; try { writeDrafts(drafts); } catch (_) {} }
      return;
    }
    if (sameDraft(now, drafts.auto)) return;
    let warning = "";
    try { writeDrafts({ ...drafts, auto: now }); }
    catch (_) {
      try { writeDrafts({ ...drafts, auto: { ...now, photo: null } }); if (now.photo) warning = t.draftNoPhoto; }
      catch (_) { showDraftStatus(t.draftFailed, { quiet: true, error: true }); return; }
    }
    // Automatic saving is silent; only a problem is shown.
    if (warning) showDraftStatus(warning, { quiet: true });
    else if (draftStatus.classList.contains("is-error")) showDraftStatus("");
  }
  function scheduleAutosave() {
    if (!newDraft || state.editingId) return;
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(autosave, 1000);
  }
  function restoreDraft() {
    const drafts = readDrafts();
    const draft = drafts.auto && (!drafts.saved || drafts.auto.time >= drafts.saved.time) ? drafts.auto : drafts.saved;
    if (!draft?.values) { showDraftStatus(""); return; }
    syncPostTopics(draft.values.postTopic);
    for (const id of draftFields) if (id !== "postTopic" && typeof draft.values[id] === "string") $(id).value = draft.values[id];
    if (typeof draft.photo?.data === "string" && /^[A-Za-z0-9+/=]+$/.test(draft.photo.data)) {
      photoDraft = { mode: "replace", data: draft.photo.data, src: "data:image/jpeg;base64," + draft.photo.data };
      syncPhoto();
      $("mediaPhotoPermission").checked = draft.photo.permission === true;
    }
    syncVideoStatus();
    showDraftStatus(t.draftRestored + " · " + draftTime(draft.time), { startOver: true });
  }
  function deleteDrafts() {
    clearTimeout(autosaveTimer);
    if (state.user) writeDrafts({});
  }
  function startOver() {
    if (!confirm(t.confirmStartOver)) return;
    deleteDrafts();
    clearComposer();
    openComposer();
  }
  saveDraftButton.addEventListener("click", () => {
    if (!newDraft || !state.user) return;
    if (photoPending) { showDraftStatus(isEnglish ? "Wait for photo optimization." : "사진 최적화가 끝난 뒤 다시 눌러 주세요.", { error: true }); return; }
    if (!hasDraftContent()) { showDraftStatus(t.draftEmpty, { error: true }); return; }
    clearTimeout(autosaveTimer);
    const now = captureDraft();
    let text = t.draftSaved;
    try { writeDrafts({ saved: now }); }
    catch (_) {
      try { writeDrafts({ saved: { ...now, photo: null } }); if (now.photo) text = t.draftNoPhoto; }
      catch (_) { showDraftStatus(t.draftFailed, { error: true }); return; }
    }
    showDraftStatus(text + " · " + draftTime(now.time));
  });
  $("postForm").addEventListener("input", scheduleAutosave);
  $("postForm").addEventListener("change", scheduleAutosave);
  $("mediaPhotoRemove").addEventListener("click", scheduleAutosave);
  window.addEventListener("pagehide", autosave);
  document.addEventListener("visibilitychange", () => { if (document.hidden) autosave(); });

  function selectTopicNav() { selectNav(Object.keys(navTopics).find((h) => navTopics[h] === state.topic) || "#feedTitle"); }
  // Runs once Back has left the composer entry.
  function finishComposer() {
    const back = composerReturn;
    composerReturn = null;
    autosave();
    if (state.editingId) clearComposer();
    hideComposer();
    selectTopicNav();
    const restore = () => window.scrollTo({ top: back.scrollY, behavior: "instant" });
    restore();
    requestAnimationFrame(restore);
  }

  function openComposer() {
    if (!ensureWriter()) return;
    if (newDraft) { showComposer("#composer"); return; }
    if (state.editingId) clearComposer();
    newDraft = true;
    state.editingId = null;
    $("writeTitle").textContent = t.write;
    $("publishButton").textContent = t.publish;
    saveDraftButton.hidden = false;
    syncPostTopics(state.topic && state.topic !== "Announcements" ? state.topic : "Discussion");
    fillSource(null);
    fillMedia(null);
    $("postBody").disabled = false; bodyLoading = false;
    restoreDraft();
    showComposer("#composer");
  }
  function startEdit(post) {
    if (Object.hasOwn(post, "media")) mediaSupported = true;
    autosave(); // an unfinished new post shares this form
    state.editingId = post.id;
    newDraft = false;
    $("writeTitle").textContent = t.edit;
    $("publishButton").textContent = t.saveEdit;
    saveDraftButton.hidden = true;
    showDraftStatus("");
    syncPostTopics(categoryOf(post.topic));
    fillSource(post);
    fillMedia(post);
    $("postTitle").value = post.title || "";
    const fill = (full) => { if (state.editingId === post.id) { $("postBody").value = full; editSnapshot = composerValues(); } };
    bodyLoading = Boolean(post.truncated);
    $("postBody").disabled = bodyLoading;
    if (post.truncated) {
      fill(post.body || "");
      api("/api/community/posts/" + encodeURIComponent(post.id), { method: "GET" }).then((r) => {
        if (state.editingId !== post.id) return;
        fill(r.post.body || ""); bodyLoading = false; $("postBody").disabled = false;
      }).catch((e) => { if (state.editingId === post.id) alertComposer(e.message); });
    } else fill(post.body || "");
    showComposer(null);
  }
  // Forward into an unfinished new post.
  function openComposerFromHistory() {
    composerReturn = { url: location.href, scrollY: window.scrollY };
    showComposer("#composer");
  }
  function showComposer(navHash) {
    if (navHash) selectNav(navHash);
    if (!composerReturn) {
      composerReturn = { url: location.href, scrollY: window.scrollY };
      history.pushState({ composer: state.editingId ? "edit" : "new" }, "", location.href);
    }
    $("composer").hidden = false;
    document.querySelector(".community-feed").hidden = true;
    $("composer").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  cancelEditButton.addEventListener("click", () => {
    if (state.editingId) {
      if (!bodyLoading && composerValues() !== editSnapshot && !confirm(t.confirmLeaveEdit)) return;
    } else if (state.user) {
      const drafts = readDrafts();
      if (hasDraftContent() && !sameDraft(captureDraft(), drafts.saved) && !confirm(drafts.saved ? t.confirmCancelSaved : t.confirmCancel)) return;
      clearTimeout(autosaveTimer);
      delete drafts.auto;
      try { writeDrafts(drafts); } catch (_) {}
    }
    clearComposer();
    if (composerReturn) history.back(); else hideComposer();
  });

  $("postForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!ensureWriter()) return;
    if (bodyLoading) { alertComposer(t.loading); return; }
    const title = $("postTitle").value.trim();
    const body = $("postBody").value.trim();
    if (!title || !body) return;
    const editingId = state.editingId;
    $("publishButton").disabled = true;
    try {
      const topic = $("postTopic").value;
      const fields = { title, body, topic };
      if (isSourceTopic(topic)) {
        const url = safeSourceUrl($("sourceUrl").value.trim());
        const sourceName = $("sourceName").value.trim();
        if (!url || !sourceName) { alertComposer(errorMessages.invalid_source); return; }
        fields.source_url = url.href;
        fields.source_name = sourceName;
      }
      const attachment = mediaPayload();
      if (!mediaSupported && (attachment.photo_mode !== "remove" || attachment.video_url)) {
        throw new Error(isEnglish ? "Media storage is not yet available. Please try again shortly." : "미디어 저장 기능 준비 중입니다. 잠시 후 다시 시도해 주세요.");
      }
      if (mediaSupported) fields.media = attachment;
      const payload = JSON.stringify(fields);
      let id = editingId;
      if (editingId) await api("/api/community/posts/" + encodeURIComponent(editingId), { method: "PATCH", body: payload });
      else id = (await api("/api/community/posts", { method: "POST", body: payload })).id;
      if (!editingId) deleteDrafts();
      clearComposer();
      state.posts = []; state.pinned = []; // the list must be fetched again to include this change
      const entry = composerReturn;
      composerReturn = null;
      hideComposer();
      selectTopicNav();
      if (editingId && state.view === "detail") {
        if (entry) await new Promise((resolve) => { afterBack = resolve; history.back(); });
        await openPost(id, false);
      } else if (id) {
        // The post takes over the composer's history entry, so Back goes to the list.
        if (entry) history.replaceState({ post: id }, "", postUrl(id));
        await openPost(id, !entry);
      } else await showList();
      showStatus(editingId ? t.updated : t.posted);
    } catch (error) {
      showStatus(error.message || t.postFailed, true);
      alertComposer(error.message || t.postFailed);
    } finally {
      $("publishButton").disabled = false;
    }
  });
  function alertComposer(message) {
    $("postGuideline").textContent = message;
    $("postGuideline").classList.add("is-error");
    setTimeout(() => { $("postGuideline").textContent = ""; $("postGuideline").classList.remove("is-error"); }, 6000);
  }

  // ---------- report dialog ----------
  const reportDialog = node("dialog", "community-dialog");
  reportDialog.setAttribute("aria-labelledby", "reportDialogTitle");
  const reportForm = node("form");
  reportForm.method = "dialog";
  const reportHeading = node("h2", "", t.reportTitle);
  reportHeading.id = "reportDialogTitle";
  const reasonLabel = node("label", "community-field");
  const reasonSelect = node("select");
  Object.entries(t.reasons).forEach(([value, label]) => { const o = node("option", "", label); o.value = value; reasonSelect.append(o); });
  reasonLabel.append(node("span", "", t.reportReason), reasonSelect);
  const detailLabel = node("label", "community-field");
  const detailInput = node("textarea");
  detailInput.maxLength = 500;
  detailInput.rows = 3;
  detailLabel.append(node("span", "", t.reportDetail), detailInput);
  const reportActions = node("div", "community-dialog-actions");
  const reportCancel = button(t.cancel, "community-cancel-edit", () => reportDialog.close());
  const reportSubmit = node("button", "", t.reportSubmit);
  reportSubmit.type = "submit";
  reportActions.append(reportCancel, reportSubmit);
  reportForm.append(reportHeading, reasonLabel, detailLabel, reportActions);
  reportDialog.append(reportForm);
  document.body.append(reportDialog);
  let reportTarget = null;

  function openReport(type, id) {
    if (!state.user) { requireSignIn(); return; }
    reportTarget = { type: type, id: id };
    reasonSelect.value = "spam";
    detailInput.value = "";
    reportHeading.textContent = t.reportTitle + " · " + (type === "post" ? t.targetPost : t.targetComment);
    if (typeof reportDialog.showModal === "function") reportDialog.showModal();
  }
  reportForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!reportTarget) return;
    reportSubmit.disabled = true;
    try {
      const result = await api("/api/community/reports", { method: "POST", body: JSON.stringify({ target_type: reportTarget.type, target_id: reportTarget.id, reason: reasonSelect.value, detail: detailInput.value.trim() }) });
      reportDialog.close();
      showStatus(result.duplicate ? t.reportDuplicate : t.reportDone);
    } catch (error) {
      reportDialog.close();
      showStatus(error.message, true);
    } finally {
      reportSubmit.disabled = false;
    }
  });

  // ---------- list ----------
  function renderList() {
    const list = $("postList");
    list.replaceChildren();
    const all = state.pinned.concat(state.posts);
    if (!all.length) list.append(node("div", "community-empty", state.q ? t.noResults : t.empty));
    else all.forEach((post) => list.append(renderPost(post)));
    moreButton.hidden = !state.hasMore;
  }

  async function loadPosts(reset) {
    const version = ++state.loadVersion;
    if (reset) { state.page = 0; state.posts = []; state.pinned = []; $("postList").replaceChildren(); }
    showStatus(t.loading);
    moreButton.disabled = true;
    try {
      const query = new URLSearchParams();
      if (state.topic) query.set("topic", state.topic);
      if (state.q) query.set("q", state.q);
      if (state.sort !== "latest") query.set("sort", state.sort);
      if (state.page) query.set("page", String(state.page));
      const qs = query.toString();
      const result = await api("/api/community/posts" + (qs ? "?" + qs : ""), { method: "GET" });
      if (version !== state.loadVersion) return;
      if (!Array.isArray(result.posts)) throw new Error(t.loadFailed);
      mediaSupported = result.media_supported === true;
      if (state.page === 0) state.pinned = result.pinned || [];
      const seen = new Set(state.posts.map((p) => p.id));
      state.posts = state.posts.concat(result.posts.filter((p) => !seen.has(p.id)));
      state.hasMore = Boolean(result.has_more);
      renderList();
      const count = state.pinned.length + state.posts.length;
      showStatus(state.q ? count + (state.hasMore ? "+" : "") + t.postsUnit : "");
    } catch (error) {
      if (version === state.loadVersion) showStatus(error.message || t.loadFailed, true);
    } finally {
      moreButton.disabled = false;
    }
  }

  moreButton.addEventListener("click", () => { state.page += 1; loadPosts(false); });

  async function showList() {
    setView("list");
    await loadPosts(true);
  }

  // ---------- detail ----------
  let openedInApp = false;
  async function openPost(id, push, options) {
    if (!UUID.test(id)) return showList();
    if (push) history.pushState({ post: id }, "", postUrl(id));
    openedInApp = history.state?.post === id;
    hideComposer();
    setView("detail");
    moreButton.hidden = true;
    const list = $("postList");
    list.replaceChildren();
    showStatus(t.loading);
    const returnToList = async () => {
      // Return to the list the reader came from (keeps filters and loaded pages); direct visits get a fresh list.
      if (openedInApp) history.back();
      else {
        history.pushState(null, "", postUrl());
        document.title = t.title;
        await showList();
        $("feedTitle").scrollIntoView({ block: "start" });
      }
    };
    const backButton = (className) => {
      const back = button("", "community-back " + className, returnToList);
      back.append(icon("M15 5l-7 7 7 7", 18), t.back);
      return back;
    };
    list.append(backButton("community-back-top"));
    const bottomNav = node("nav", "community-detail-bottom-nav");
    bottomNav.setAttribute("aria-label", isEnglish ? "Post navigation" : "게시글 탐색");
    bottomNav.append(backButton("community-back-bottom"));
    try {
      const result = await api("/api/community/posts/" + encodeURIComponent(id), { method: "GET" });
      list.append(renderPost(result.post, { detail: true }), bottomNav);
      document.title = (result.post.title || "") + " | " + t.title;
      showStatus("");
    } catch (error) {
      list.append(node("div", "community-empty", error.status === 404 ? t.postNotFound : (error.message || t.loadFailed)), bottomNav);
      showStatus("");
    }
    const commentSection = options?.comments && list.querySelector(".community-comments");
    (commentSection || list).scrollIntoView({ block: "start" });
  }

  let afterBack = null;
  window.addEventListener("popstate", () => {
    if (afterBack) { const done = afterBack; afterBack = null; done(); return; }
    if (history.state?.composer) {
      if (composerReturn) return; // stayed in the composer
      if (newDraft && state.user) { openComposerFromHistory(); return; }
    } else if (composerReturn) {
      if (state.editingId && !bodyLoading && composerValues() !== editSnapshot && !confirm(t.confirmLeaveEdit)) { history.forward(); return; }
      const sameSpot = location.href === composerReturn.url;
      finishComposer();
      if (sameSpot) return;
    }
    hideComposer();
    const id = new URLSearchParams(location.search).get("post");
    document.title = t.title;
    if (id) { openPost(id, false); return; }
    openedInApp = false;
    // Coming back from a post: reuse the loaded list instead of refetching it.
    if (state.posts.length || state.pinned.length) { setView("list"); renderList(); showStatus(""); }
    else showList();
  });

  // ---------- moderation (admins) ----------
  async function openModeration() {
    if (!isAdmin()) return;
    hideComposer();
    setView("moderation");
    const list = $("postList");
    list.replaceChildren();
    showStatus(t.loading);
    try {
      const data = await api("/api/community/moderation", { method: "GET" });
      const reports = node("section", "community-mod-section");
      reports.append(node("h3", "", t.reportsHeading + " (" + (data.reports || []).length + ")"));
      if (!data.reports || !data.reports.length) reports.append(node("p", "community-feed-status", t.noReports));
      (data.reports || []).forEach((r) => {
        const row = node("div", "community-mod-row");
        const info = node("div", "community-mod-info");
        const head = node("p", "community-mod-head");
        head.append(badge(r.target_type === "post" ? t.targetPost : t.targetComment), node("strong", "", r.post_title || "—"), node("span", "community-mod-count", " · " + r.report_count + t.reportsCount));
        info.append(head);
        info.append(node("p", "community-mod-reasons", String(r.reasons || "").split(",").map((k) => t.reasons[k] || k).join(", ") + (r.details ? " — " + r.details : "")));
        if (r.excerpt) info.append(node("p", "community-mod-excerpt", plainText(r.excerpt, true)));
        const tools = node("div", "community-mod-tools");
        tools.append(button(t.view, "", () => openPost(r.post_id, true)));
        if (r.target_type === "post" && r.post_status === "published") tools.append(button(t.hide, "", () => moderatePost({ id: r.target_id }, "hide")));
        if (r.target_type === "post") tools.append(button(t.deleteAction, "is-danger", () => deletePost({ id: r.target_id })));
        else tools.append(button(t.deleteAction, "is-danger", async () => {
          if (!confirm(t.confirmDeleteComment)) return;
          try { await api("/api/community/posts/" + encodeURIComponent(r.post_id) + "/comments/" + encodeURIComponent(r.target_id), { method: "DELETE" }); await openModeration(); }
          catch (error) { showStatus(error.message, true); }
        }));
        tools.append(button(t.resolve, "", async () => {
          try { await api("/api/community/moderation", { method: "POST", body: JSON.stringify({ target_type: r.target_type, target_id: r.target_id }) }); await openModeration(); }
          catch (error) { showStatus(error.message, true); }
        }));
        row.append(info, tools);
        reports.append(row);
      });

      const hidden = node("section", "community-mod-section");
      hidden.append(node("h3", "", t.hiddenHeading + " (" + (data.hidden || []).length + ")"));
      if (!data.hidden || !data.hidden.length) hidden.append(node("p", "community-feed-status", t.noHidden));
      (data.hidden || []).forEach((p) => {
        const row = node("div", "community-mod-row");
        const info = node("div", "community-mod-info");
        info.append(node("p", "community-mod-head", p.title), node("p", "community-mod-reasons", (p.author_name || "") + " · " + formatDate(p.created_at)));
        const tools = node("div", "community-mod-tools");
        tools.append(button(t.view, "", () => openPost(p.id, true)), button(t.unhide, "", () => moderatePost({ id: p.id }, "unhide")), button(t.deleteAction, "is-danger", () => deletePost({ id: p.id })));
        row.append(info, tools);
        hidden.append(row);
      });
      list.append(reports, hidden);
      showStatus("");
    } catch (error) {
      showStatus(error.message, true);
    }
  }
  moderationButton.addEventListener("click", () => {
    if (state.view === "moderation") showList(); else openModeration();
  });

  // ---------- filters, search, navigation ----------
  function setTopic(topic) {
    state.topic = topic;
    $("topicFilters").querySelectorAll("button[data-topic]").forEach((b) => { b.classList.toggle("active", b.dataset.topic === topic); b.setAttribute("aria-pressed", String(b.dataset.topic === topic)); });
    selectNav(Object.keys(navTopics).find((h) => navTopics[h] === topic) || "#feedTitle");
  }
  $("topicFilters").addEventListener("click", (event) => {
    const target = event.target.closest("button[data-topic]");
    if (!target) return;
    setTopic(target.dataset.topic || "");
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (new URLSearchParams(location.search).get("post")) history.pushState(null, "", postUrl());
    showList();
  });

  let searchTimer = 0;
  $("communitySearch").addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const q = $("communitySearch").value.trim();
      if (q === state.q) return;
      state.q = q;
      loadPosts(true);
    }, 350);
  });
  $("sortPosts").addEventListener("change", () => { state.sort = $("sortPosts").value; loadPosts(true); });
  $("refreshButton").addEventListener("click", () => (state.view === "moderation" ? openModeration() : loadPosts(true)));

  const navTopics = { "#feedTitle": "", "#notice": "Announcements", "#discussion": "Discussion", "#showcase": "Projects", "#collaboration": "Collaboration" };
  function selectNav(hash) {
    document.querySelectorAll(".primary-nav > a").forEach((a) => {
      if (![...Object.keys(navTopics), "#composer"].includes(a.getAttribute("href"))) return;
      const active = a.getAttribute("href") === hash;
      a.classList.toggle("sss-community-current", active);
      if (active) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current");
    });
  }
  document.addEventListener("click", (event) => {
    const a = event.target.closest(".primary-nav a");
    if (!a) return;
    const hash = a.getAttribute("href");
    if (Object.hasOwn(navTopics, hash)) {
      event.preventDefault();
      setTopic(navTopics[hash]);
      if (new URLSearchParams(location.search).get("post")) history.pushState(null, "", postUrl());
      if (composerReturn) { composerReturn = null; history.replaceState(null, "", postUrl()); if (state.editingId) clearComposer(); }
      hideComposer();
      showList();
      $("feedTitle").scrollIntoView({ block: "start" });
    } else if (hash === "#composer") {
      event.preventDefault();
      openComposer();
    }
  });

  const writeButtons = [$("floatingWrite"), $("headerWrite")];
  writeButtons.forEach((write) => {
    write.querySelector("span").textContent = isEnglish ? "Write" : "글쓰기";
    write.setAttribute("aria-label", isEnglish ? "Write a new post" : "새 게시글 글쓰기");
    write.addEventListener("click", async () => {
      writeButtons.forEach((b) => { b.disabled = true; });
      try { await sessionReady; openComposer(); }
      finally { writeButtons.forEach((b) => { b.disabled = false; }); }
    });
  });

  const searchToggle = $("searchToggle");
  searchToggle.setAttribute("aria-label", isEnglish ? "Search posts" : "게시글 검색");
  searchToggle.addEventListener("click", () => {
    const open = document.body.classList.toggle("community-search-open");
    searchToggle.setAttribute("aria-expanded", String(open));
    const input = $("communitySearch");
    if (open) input.focus();
    else if (input.value) { input.value = ""; input.dispatchEvent(new Event("input")); }
  });
  $("postTitle").addEventListener("keydown", (event) => { if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); $("postBody").focus(); } });
  $("postTitle").addEventListener("input", (event) => {
    const field = event.target;
    if (/[\r\n]/.test(field.value)) {
      const start = field.selectionStart;
      const before = field.value.slice(0, start).replace(/[\r\n]+/g, " ");
      field.value = field.value.replace(/[\r\n]+/g, " ");
      field.setSelectionRange(before.length, before.length);
    }
  });

  // ---------- start ----------
  async function initialize() {
    try {
      const data = await api("/api/members/me", { method: "GET" });
      if (data && data.authenticated && data.user) {
        state.user = data.user;
        state.role = String(data.user.role || data.role || "USER").toUpperCase();
      }
    } catch (_) { /* guest */ }
    syncPostTopics();
    $("composer").hidden = true;
    if (state.user) {
      $("memberPill").textContent = isAdmin() ? t.admin : t.member;
      $("accountLink").textContent = t.account;
      $("joinLink").hidden = true;
    } else {
      $("joinLink").hidden = false;
    }
    moderationButton.hidden = !isAdmin();
    const wasWriting = history.state?.composer === "new"; // reloaded while writing
    if (history.state?.composer && !(wasWriting && state.user)) history.replaceState(null, "", location.href);
    await loadBookmarks();
    const postId = params.get("post");
    if (postId) await openPost(postId, false);
    else if (params.get("view") === "moderation" && isAdmin()) await openModeration();
    else await showList();
    if (params.get("write") === "1") { // "Write your first post" on the welcome screen
      const clean = new URL(location.href);
      clean.searchParams.delete("write");
      history.replaceState(history.state, "", clean.href);
      if (state.user) openComposer();
    }
    if (wasWriting && state.user && $("composer").hidden) {
      const drafts = readDrafts();
      if ((drafts.auto || drafts.saved) && canWrite()) { composerReturn = { url: location.href, scrollY: 0 }; openComposer(); }
      if ($("composer").hidden) { composerReturn = null; history.replaceState(null, "", location.href); }
    }
  }
  const sessionReady = initialize();
})();
