(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const isEnglish = new URLSearchParams(location.search).get("lang") === "en";
  let currentUser = null;
  let currentTopic = "";
  let notice=false, popular=false, loadedPosts=[], loadVersion=0;
  let bookmarks = new Set();

  const topics = ["Announcements", "Discussion", "Projects", "Collaboration"];
  const t = isEnglish ? {
    title: "Community | SSS ROBOTICS",
    heading: "A place to share robotics research and experience.",
    description: "Share questions, experiments, and engineering experience across Physical AI, robot simulation, OpenUSD, and ROS 2.",
    home: "Home", account: "My account", signin: "Sign in", join: "Join",
    all: "All", write: "Write a post", recent: "Latest posts", topic: "Category",
    postTitle: "Title", body: "Post", titlePlaceholder: "Give your post a clear title.",
    bodyPlaceholder: "Share a question, experiment, implementation, or result.",
    guideline: "Do not post personal data, credentials, API keys, or private project material.",
    publish: "Publish", refresh: "Refresh", loading: "Loading posts…",
    loadFailed: "Could not load posts. The membership API may not be deployed yet.",
    empty: "No posts yet. Start a useful discussion with the community.",
    posted: "Your post has been published.", postFailed: "Could not publish this post.",
    comments: "Comments", bookmark: "Save", saved: "Saved", signInToWrite: "Sign in to write or comment.",
    noComments: "No comments yet.", commentPlaceholder: "Write a helpful comment…",
    sendComment: "Send", commentFailed: "Could not add the comment.",
    commentAdded: "Comment added.", postBy: "by", member: "MEMBER",
    topics: ["Announcements", "Discussion", "Projects", "Collaboration"]
  } : {
    title: "커뮤니티 | SSS ROBOTICS",
    heading: "로보틱스 연구와 경험을 나누는 공간.",
    description: "Physical AI, 로봇 시뮬레이션, OpenUSD, ROS 2에 관한 질문과 실험, 구현 경험을 공유하세요.",
    home: "홈", account: "내 계정", signin: "로그인", join: "가입하기",
    all: "전체", write: "새 게시글 작성", recent: "최근 게시글", topic: "카테고리",
    postTitle: "제목", body: "내용", titlePlaceholder: "공유하고 싶은 내용을 입력하세요.",
    bodyPlaceholder: "질문, 실험 과정, 구현 결과 등을 작성해 주세요.",
    guideline: "개인정보, 비밀키, API 키, 비공개 프로젝트 자료는 게시하지 마세요.",
    publish: "게시하기", refresh: "새로고침", loading: "게시글을 불러오는 중입니다.",
    loadFailed: "게시글을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
    empty: "아직 게시글이 없습니다. 첫 번째 기술 토론을 시작해 보세요.",
    posted: "게시글이 등록되었습니다.", postFailed: "게시글을 등록하지 못했습니다.",
    comments: "댓글", bookmark: "북마크", saved: "저장됨", signInToWrite: "글쓰기와 댓글 작성은 로그인 후 이용할 수 있습니다.",
    noComments: "아직 댓글이 없습니다.", commentPlaceholder: "도움이 되는 댓글을 작성해 주세요.",
    sendComment: "등록", commentFailed: "댓글을 등록하지 못했습니다.",
    commentAdded: "댓글이 등록되었습니다.", postBy: "작성자", member: "MEMBER",
    topics: ["공지사항", "자유토론", "프로젝트 공유", "협업 및 모집"]
  };

  document.documentElement.lang = isEnglish ? "en" : "ko";
  document.title = t.title;
  $("communityBreadcrumb").setAttribute("aria-label",isEnglish?"Breadcrumb":"현재 위치");
  $("breadcrumbHome").href=isEnglish?"/en/":"/";
  $("breadcrumbHome").textContent=isEnglish?"HOME":"홈";
  $("breadcrumbCommunity").textContent=isEnglish?"COMMUNITY":"커뮤니티";
  $("communityTitle").textContent = isEnglish?"Community":"커뮤니티";
  $("communityDescription").textContent = isEnglish?"Connect, share robotics projects, and build together.":"로보틱스 기술과 경험을 공유하고 함께 연구합니다.";

  $("homeLink").href = isEnglish ? "/en/" : "/";
  $("accountLink").textContent = t.signin;
  $("accountLink").href = isEnglish ? "/account/?lang=en" : "/account/";
  $("languageLink").href = isEnglish ? "/community/" : "/community/?lang=en";
  $("languageLink").textContent = isEnglish ? "한국어" : "EN";
  $("joinLink").href = isEnglish ? "/account/?lang=en" : "/account/";
  $("accountLink").href = isEnglish ? "/account/?lang=en" : "/account/";
  $("writeTitle").textContent = t.write;
  $("topicLabel").textContent = t.topic;
  $("titleLabel").textContent = t.postTitle;
  $("bodyLabel").textContent = t.body;
  $("postTitle").placeholder = t.titlePlaceholder;
  $("postBody").placeholder = t.bodyPlaceholder;
  $("postGuideline").textContent = t.guideline;
  $("publishButton").textContent = t.publish;
  $("feedTitle").textContent = t.recent;
  $("refreshButton").textContent = t.refresh;
  $("joinLink").textContent = t.join;
  $("topicFilters").querySelectorAll("button[data-topic]").forEach((button) => {
    const topic = button.dataset.topic || "";
    button.textContent = topic ? t.topics[topics.indexOf(topic)] : t.all;
  });
  syncPostTopics();

  function categoryOf(topic) {
    if (["Announcements","Notice","공지","공지사항"].includes(topic)) return "Announcements";
    if (["Projects","Showcase","프로젝트 공유"].includes(topic)) return "Projects";
    if (["Collaboration","협업 및 모집"].includes(topic)) return "Collaboration";
    return "Discussion";
  }
  function categoryLabel(topic) { return t.topics[topics.indexOf(categoryOf(topic))]; }
  function syncPostTopics() {
    const admin = String(currentUser?.role || "").toLowerCase();
    const allowed = ["admin","administrator"].includes(admin) ? topics : topics.slice(1);
    $("postTopic").replaceChildren(...allowed.map(topic => {
      const option=document.createElement("option");option.value=topic;option.textContent=categoryLabel(topic);return option;
    }));
    $("postTopic").value="Discussion";
  }
  function showStatus(text, isError) {
    $("feedStatus").textContent = text || "";
    $("feedStatus").classList.toggle("is-error", Boolean(isError));
  }

  async function api(path, options) {
    let response;
    try {
      response = await fetch(path, Object.assign({
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Accept": "application/json" }
      }, options || {}));
    } catch (_) {
      throw new Error(t.loadFailed);
    }
    const fallback = (!options || !options.method || options.method === "GET") ? t.loadFailed : t.postFailed;
    const data = await response.json().catch(() => null);
    if (!data || typeof data !== "object") throw new Error(fallback);
    if (!response.ok) {
      if (response.status === 401) throw new Error(t.signInToWrite);
      throw new Error(data.message || fallback);
    }
    return data;
  }

  function formatDate(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    return new Intl.DateTimeFormat(isEnglish ? "en-US" : "ko-KR", {
      dateStyle: "medium", timeStyle: "short"
    }).format(date);
  }

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function makeComment(comment) {
    const item = node("div", "community-comment");
    const meta = node("div");
    meta.append(
      node("span", "community-comment-name", comment.author_name || "Member"),
      node("span", "community-comment-date", formatDate(comment.created_at))
    );
    item.append(meta, node("p", "community-comment-body", comment.body || ""));
    return item;
  }

  async function loadBookmarks() {
    if (!currentUser) {
      bookmarks = new Set();
      return;
    }
    try {
      const result = await api("/api/community/bookmarks", { method: "GET" });
      bookmarks = new Set((result.bookmarks || []).map((item) => item.target_path));
    } catch (_) {
      bookmarks = new Set();
    }
  }

  async function toggleBookmark(post, button) {
    if (!currentUser) {
      if (window.sssOpenMemberLogin) window.sssOpenMemberLogin(); else location.href = isEnglish ? "/account/?lang=en" : "/account/";
      return;
    }
    const path = "/community/?post=" + encodeURIComponent(post.id);
    const isSaved = bookmarks.has(path);
    button.disabled = true;
    try {
      await api("/api/community/bookmarks", {
        method: isSaved ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ path: path, title: post.title })
      });
      if (isSaved) bookmarks.delete(path);
      else bookmarks.add(path);
      button.textContent = bookmarks.has(path) ? t.saved : t.bookmark;
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      button.disabled = false;
    }
  }

  async function openComments(post, panel, button) {
    if (!panel.hidden) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    button.disabled = true;
    panel.replaceChildren(node("p", "community-feed-status", t.loading));
    try {
      const result = await api("/api/community/posts/" + encodeURIComponent(post.id), { method: "GET" });
      panel.replaceChildren();
      const list = node("div");
      if (!result.comments || !result.comments.length) list.append(node("p", "community-feed-status", t.noComments));
      else result.comments.forEach((comment) => list.append(makeComment(comment)));
      panel.append(list);

      if (currentUser) {
        const form = node("form", "community-comment-form");
        const textarea = node("textarea");
        textarea.required = true;
        textarea.maxLength = 3000;
        textarea.rows = 2;
        textarea.placeholder = t.commentPlaceholder;
        const submit = node("button", "", t.sendComment);
        submit.type = "submit";
        form.append(textarea, submit);
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          if (!textarea.value.trim()) return;
          submit.disabled = true;
          try {
            await api("/api/community/posts/" + encodeURIComponent(post.id) + "/comments", {
              method: "POST",
              headers: { "Content-Type": "application/json", "Accept": "application/json" },
              body: JSON.stringify({ body: textarea.value.trim() })
            });
            textarea.value = "";
            showStatus(t.commentAdded, false);
            const oldCount = Number(post.comment_count || 0);
            post.comment_count = oldCount + 1;
            button.textContent = t.comments + " · " + post.comment_count;
            panel.hidden = true;
            await openComments(post, panel, button);
            panel.hidden = false;
          } catch (error) {
            showStatus(error.message || t.commentFailed, true);
          } finally {
            submit.disabled = false;
          }
        });
        panel.append(form);
      } else {
        const signIn = node("a", "community-new-link", t.signInToWrite);
        signIn.href = isEnglish ? "/account/?lang=en" : "/account/";
        panel.append(signIn);
      }
    } catch (error) {
      panel.replaceChildren(node("p", "community-feed-status", error.message || t.loadFailed));
    } finally {
      button.disabled = false;
    }
  }

  function renderPost(post) {
    const card = node("article", "community-post-card");
    const meta = node("div", "community-post-meta");
    meta.append(
      node("span", "community-post-topic", categoryLabel(post.topic)),
      node("span", "", (post.author_name || "Member") + " · " + formatDate(post.created_at))
    );
    card.append(meta);
    card.append(node("h3", "community-post-title", post.title || ""));
    card.append(node("p", "community-post-body", post.body || ""));

    const actions = node("div", "community-post-actions");
    const commentsButton = node("button", "", t.comments + " · " + Number(post.comment_count || 0));
    commentsButton.type = "button";
    const bookmarkButton = node("button", "", bookmarks.has("/community/?post=" + encodeURIComponent(post.id)) ? t.saved : t.bookmark);
    bookmarkButton.type = "button";
    commentsButton.addEventListener("click", () => openComments(post, commentsPanel, commentsButton));
    bookmarkButton.addEventListener("click", () => toggleBookmark(post, bookmarkButton));
    const likeButton=node("button","community-like");
    likeButton.type="button";
    const updateLike=()=>{likeButton.replaceChildren();const heart=document.createElementNS("http://www.w3.org/2000/svg","svg");heart.setAttribute("viewBox","0 0 24 24");heart.setAttribute("width","17");heart.setAttribute("height","17");heart.setAttribute("aria-hidden","true");heart.setAttribute("fill",post.liked?"currentColor":"none");heart.setAttribute("stroke","currentColor");heart.setAttribute("stroke-width","1.7");const shape=document.createElementNS("http://www.w3.org/2000/svg","path");shape.setAttribute("d","M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z");heart.append(shape);likeButton.append(heart,document.createTextNode((isEnglish?"Like":"좋아요")+" · "+Number(post.like_count||0)));likeButton.setAttribute("aria-pressed",String(Boolean(post.liked)));};
    updateLike();
    likeButton.addEventListener("click",async()=>{await sessionReady;if(!currentUser){if(window.sssOpenMemberLogin)window.sssOpenMemberLogin();else location.href=$("accountLink").href;return;}likeButton.disabled=true;try{const result=await api("/api/community/posts/"+encodeURIComponent(post.id)+"/like",{method:post.liked?"DELETE":"PUT"});post.liked=result.liked;post.like_count=result.like_count;updateLike();}catch(error){showStatus(error.message,true);}finally{likeButton.disabled=false;}});
    actions.append(likeButton, commentsButton, bookmarkButton);
    card.append(actions);

    const commentsPanel = node("section", "community-comments");
    commentsPanel.hidden = true;
    card.append(commentsPanel);
    return card;
  }

  function renderFeed(){
    const q=$("communitySearch").value.trim().toLowerCase();
    const posts=loadedPosts.filter(p=>!currentTopic || categoryOf(p.topic)===currentTopic).filter(p=>[p.title,p.body,p.author_name,p.topic,categoryLabel(p.topic)].some(v=>String(v||"").toLowerCase().includes(q)));
    const sort=$("sortPosts").value;if(sort==="comments")posts.sort((a,b)=>Number(b.comment_count||0)-Number(a.comment_count||0));else if(sort==="likes")posts.sort((a,b)=>Number(b.like_count||0)-Number(a.like_count||0));else posts.sort((a,b)=>String(b.created_at||"").localeCompare(String(a.created_at||"")));
    $("postList").replaceChildren();
    if(!posts.length)$("postList").append(node("div","community-empty",t.empty));
    else posts.forEach(p=>$("postList").append(renderPost(p)));
    showStatus(posts.length+(isEnglish?" posts":"개 게시글"));
  }
  async function loadPosts() {
    const version=++loadVersion;
    showStatus(t.loading);
    $("postList").replaceChildren();
    try {
      const url = "/api/community/posts" + (currentTopic ? "?topic=" + encodeURIComponent(currentTopic) : "");
      const result = await api(url, { method: "GET" });
      if(version!==loadVersion)return;
      if (!Array.isArray(result.posts)) throw new Error(t.loadFailed);
      loadedPosts=result.posts;renderFeed();
    } catch (error) {
      if(version===loadVersion) showStatus(t.loadFailed, true);
    }
  }

  async function initialize() {
    const feedRequest=loadPosts();
    try {
      const data = await api("/api/members/me", { method: "GET" });
      currentUser = data && data.authenticated ? data.user : null;
    } catch (_) {
      currentUser = null;
    }
    syncPostTopics();
    if (currentUser) {
      $("composer").hidden = true;
      $("memberPill").textContent = t.member;
      $("accountLink").textContent = t.account;
      $("joinLink").hidden = true;
    } else {
      $("composer").hidden = true;
      $("joinLink").hidden = false;
    }
    await loadBookmarks();
    await feedRequest;
    if(loadedPosts.length)renderFeed();
  }

  $("topicFilters").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-topic]");
    if (!button) return;
    currentTopic = button.dataset.topic || "";selectNav(Object.keys(navTopics).find(h=>navTopics[h]===currentTopic)||"#feedTitle");
    $("topicFilters").querySelectorAll("button").forEach((item) => item.classList.toggle("active", item === button));
    loadPosts();
  });

  $("postForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!currentUser) {
      if (window.sssOpenMemberLogin) window.sssOpenMemberLogin(); else location.href = isEnglish ? "/account/?lang=en" : "/account/";
      return;
    }
    const title = $("postTitle").value.trim();
    const body = $("postBody").value.trim();
    if (!title || !body) return;
    $("publishButton").disabled = true;
    showStatus(isEnglish ? "Publishing…" : "게시글을 등록하고 있습니다.");
    try {
      await api("/api/community/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ title: title, body: body, topic: $("postTopic").value })
      });
      $("postTitle").value = "";
      $("postBody").value = "";
      currentTopic = "";$("sortPosts").value="latest";notice=false;popular=false;selectNav("#feedTitle");$("composer").hidden=true;document.querySelector(".community-feed").hidden=false;
      $("topicFilters").querySelectorAll("button").forEach((item) => item.classList.toggle("active", item.dataset.topic === ""));
      showStatus(t.posted);
      await loadPosts();
    } catch (error) {
      showStatus(error.message || t.postFailed, true);
    } finally {
      $("publishButton").disabled = false;
    }
  });

  $("searchLabel").textContent=isEnglish?"Search posts":"게시글 검색";
  $("communitySearch").placeholder=isEnglish?"Title, content, author":"제목, 내용, 작성자 검색";
  $("communitySearch").addEventListener("input",renderFeed);
  const sortLabels=isEnglish?["Latest","Most liked","Most discussed"]:["최신순","좋아요 많은 순","댓글 많은 순"];
  Array.from($("sortPosts").options).forEach((option,i)=>option.textContent=sortLabels[i]);
  $("sortPosts").setAttribute("aria-label",isEnglish?"Sort posts":"게시글 정렬");
  $("sortPosts").addEventListener("change",renderFeed);
  const navTopics={"#feedTitle":"","#notice":"Announcements","#discussion":"Discussion","#showcase":"Projects","#collaboration":"Collaboration"};
  let selectedNav="#feedTitle";
  function selectNav(hash){selectedNav=hash;document.querySelectorAll(".primary-nav > a").forEach(a=>{if(![...Object.keys(navTopics),"#composer"].includes(a.getAttribute("href")))return;const active=a.getAttribute("href")===hash;a.classList.toggle("sss-community-current",active);if(active)a.setAttribute("aria-current","location");else a.removeAttribute("aria-current");});}
  document.addEventListener("DOMContentLoaded",()=>selectNav(selectedNav),{once:true});
  document.addEventListener("click",e=>{
    const a=e.target.closest(".primary-nav a");if(!a)return;
    const h=a.getAttribute("href");
    if(Object.hasOwn(navTopics,h)){
      e.preventDefault();selectNav(h);$("composer").hidden=true;document.querySelector(".community-feed").hidden=false;notice=h==="#notice";currentTopic=navTopics[h];
      $("topicFilters").querySelectorAll("button").forEach(b=>b.classList.toggle("active",b.dataset.topic===currentTopic));
      loadPosts();$("feedTitle").scrollIntoView({block:"start"});
    }else if(h==="#composer"){e.preventDefault();openComposer();}
  });
  function openComposer(){
    if(!currentUser){if(window.sssOpenMemberLogin)window.sssOpenMemberLogin();else location.href=$("accountLink").href;return;}
    syncPostTopics();
    selectNav("#composer");$("composer").hidden=false;document.querySelector(".community-feed").hidden=true;
    $("composer").scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
  }
  const floatingWrite=$("floatingWrite");
  floatingWrite.querySelector("span").textContent=isEnglish?"Write":"글쓰기";
  floatingWrite.setAttribute("aria-label",isEnglish?"Write a new post":"새 게시글 작성");
  floatingWrite.addEventListener("click",async()=>{floatingWrite.disabled=true;try{await sessionReady;openComposer();}finally{floatingWrite.disabled=false;}});
  $("postTitle").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();$("postBody").focus();}});
  $("postTitle").addEventListener("input",e=>{const field=e.target;if(/[\r\n]/.test(field.value)){const start=field.selectionStart;const before=field.value.slice(0,start).replace(/[\r\n]+/g," ");field.value=field.value.replace(/[\r\n]+/g," ");field.setSelectionRange(before.length,before.length);}});
  $("refreshButton").addEventListener("click", loadPosts);
  const sessionReady=initialize();
})();
