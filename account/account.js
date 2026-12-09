(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const isEnglish = new URLSearchParams(location.search).get("lang") === "en";
  let mode = "login";
  let currentUser = null;
  const CONSENT_KEY = "sssrobotics-membership-legal-consent-v1";

  function hasStoredConsent() {
    try { return localStorage.getItem(CONSENT_KEY) === "accepted"; }
    catch (_) { return false; }
  }

  function rememberConsent() {
    try { localStorage.setItem(CONSENT_KEY, "accepted"); }
    catch (_) { /* Consent is still checked for this submission when storage is unavailable. */ }
  }

  const i18n = {
    ko: {
      title: "회원 로그인 | SSS ROBOTICS",
      pageTitle: "연구와 기술을 연결하는 공간.",
      pageDescription: "SSS ROBOTICS 회원으로 가입하고 관심 기술을 기록하며 로보틱스 커뮤니티에 참여하세요.",
      login: "로그인", signup: "회원가입", name: "이름", email: "이메일",
      password: "비밀번호", passwordHint: "10자 이상 입력해 주세요.",
      google: "Google 계정으로 계속하기", or: "또는 이메일로 계속하기",
      submitLogin: "로그인", submitSignup: "계정 만들기",
      legal: "계정을 만들면 SSS ROBOTICS의 서비스 이용 및 개인정보 처리방침에 동의하는 것으로 간주됩니다.",
      home: "홈으로", back: "← 홈페이지로 돌아가기", profileName: "표시 이름",
      bio: "소개", interests: "관심 기술 분야", save: "프로필 저장",
      logout: "로그아웃", role: "MEMBER", welcome: "회원님",
      loginSuccess: "로그인되었습니다.", signupSuccess: "회원가입 요청이 접수되었습니다. 이메일을 확인해 주세요.",
      profileSaved: "프로필이 저장되었습니다.", logoutSuccess: "로그아웃되었습니다.",
      genericError: "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      authNotReady: "회원 인증 서버가 아직 배포되지 않았거나 설정이 완료되지 않았습니다.",
      googleNotReady: "Google 로그인을 사용할 수 없습니다. 관리자에게 설정을 요청해 주세요.",
      fields: "이름, 이메일, 비밀번호를 확인해 주세요.",
      emailUnavailable: "이메일 회원가입은 이메일 인증 서비스를 설정한 후 이용할 수 있습니다.",
      googleUnavailable: "Google 로그인은 OAuth 설정 후 이용할 수 있습니다.",
      bothUnavailable: "회원 인증 서비스가 아직 설정되지 않았습니다. 공개 회원가입은 준비가 끝난 후 활성화됩니다.",
      consentRequired: "회원가입 또는 Google 계정 연결을 계속하려면 이용약관과 개인정보처리방침에 동의해 주세요.",
      forgot: "비밀번호를 잊으셨나요?",
      forgotSent: "계정이 존재한다면 비밀번호 재설정 안내 메일을 보냈습니다. 이메일을 확인해 주세요.",
      forgotEmail: "먼저 이메일 주소를 입력해 주세요.",
      topics: ["Physical AI", "Robot Simulation", "NVIDIA Isaac Sim", "ROS 2", "OpenUSD / Omniverse", "Humanoid Robotics", "Robot Vision / AI", "Reinforcement Learning"]
    },
    en: {
      title: "Member Sign In | SSS ROBOTICS",
      pageTitle: "A space connecting research and technology.",
      pageDescription: "Join SSS ROBOTICS, save your technical interests, and take part in the robotics community.",
      login: "Sign in", signup: "Create account", name: "Name", email: "Email",
      password: "Password", passwordHint: "Use at least 10 characters.",
      google: "Continue with Google", or: "Or continue with email",
      submitLogin: "Sign in", submitSignup: "Create account",
      legal: "By creating an account, you agree to the SSS ROBOTICS terms and privacy policy.",
      home: "Home", back: "← Back to homepage", profileName: "Display name",
      bio: "Bio", interests: "Technical interests", save: "Save profile",
      logout: "Sign out", role: "MEMBER", welcome: "Member",
      loginSuccess: "You are signed in.", signupSuccess: "Sign-up request received. Check your email.",
      profileSaved: "Profile saved.", logoutSuccess: "You are signed out.",
      genericError: "The request could not be completed. Please try again.",
      authNotReady: "The membership service has not been deployed or configured yet.",
      googleNotReady: "Google sign-in is not configured yet. Please contact the site administrator.",
      fields: "Check your name, email, and password.",
      emailUnavailable: "Email sign-up will be available after email verification is configured.",
      googleUnavailable: "Google sign-in will be available after OAuth is configured.",
      bothUnavailable: "Membership sign-in is not configured yet. Public registration will open after setup is complete.",
      consentRequired: "Please agree to the Terms of Use and Privacy Policy before creating or connecting an account.",
      forgot: "Forgot your password?",
      forgotSent: "If an account exists for this address, a password reset email has been sent. Please check your inbox.",
      forgotEmail: "Enter your email address first.",
      topics: ["Physical AI", "Robot Simulation", "NVIDIA Isaac Sim", "ROS 2", "OpenUSD / Omniverse", "Humanoid Robotics", "Robot Vision / AI", "Reinforcement Learning"]
    }
  };
  const t = i18n[isEnglish ? "en" : "ko"];
  document.documentElement.lang = isEnglish ? "en" : "ko";
  document.title = t.title;
  $("pageTitle").textContent = t.pageTitle;
  $("pageDescription").textContent = t.pageDescription;
  $("loginMode").textContent = t.login;
  $("signupMode").textContent = isEnglish?"Sign up":"가입하기";
  $("authBenefits").querySelectorAll("[data-en]").forEach(e=>{if(isEnglish)e.textContent=e.dataset.en;});
  $("switchMode").addEventListener("click",()=>setMode(mode==="signup"?"login":"signup"));
  $("emailToggle").addEventListener("click",()=>{if($("emailToggle").disabled)return;$("magicForm").hidden=!$("magicForm").hidden;if(!$("magicForm").hidden)$("magicEmail").focus();});
  $("nameLabel").textContent = t.name;
  $("emailLabel").textContent = t.email;
  $("passwordLabel").textContent = t.password;
  $("passwordHint").textContent = t.passwordHint;
  $("forgotPasswordButton").textContent = t.forgot;
  $("googleLabel").textContent = t.google;
  $("orLabel").textContent = t.or;
  $("legalText").textContent = t.legal;
  $("consentText").textContent = isEnglish
    ? "I agree to the Terms of Use and Privacy Policy when creating or connecting an account."
    : "회원가입 또는 Google 계정 연결 시 이용약관과 개인정보처리방침에 동의합니다.";
  $("termsLink").href = isEnglish ? "/en/terms/" : "/terms/";
  $("termsLink").textContent = isEnglish ? "Terms of Use" : "이용약관";
  $("privacyLink").href = isEnglish ? "/en/privacy/" : "/privacy/";
  $("privacyLink").textContent = isEnglish ? "Privacy Policy" : "개인정보처리방침";
  $("consentCheckbox").checked = hasStoredConsent();

  $("backLink").textContent = t.back;
  $("profileNameLabel").textContent = t.profileName;
  $("bioLabel").textContent = t.bio;
  $("interestLegend").textContent = t.interests;
  $("saveProfile").textContent = t.save;
  $("signoutButton").textContent = t.logout;
  $("outsideSignout").textContent = t.logout;
  $("outsideSignout").addEventListener("click",()=> $("signoutButton").click());
  $("languageLink").href = isEnglish ? "/account/" : "/account/?lang=en";
  $("homeLink").href = isEnglish ? "/en/" : "/";
  $("backLink").href = isEnglish ? "/en/" : "/";
  const brandHome = document.querySelector(".account-brand");
  if (brandHome) brandHome.href = isEnglish ? "/en/" : "/";
  $("languageLink").textContent = isEnglish ? "한국어" : "EN";
  $("nameInput").autocomplete = "name";
  $("passwordInput").autocomplete = "current-password";

  $("magicDivider").textContent = isEnglish ? "Or verify your email" : "또는 이메일 인증";
  $("magicLabel").textContent = t.email;
  $("magicButton").textContent = isEnglish ? "Continue with email" : "이메일로 계속하기";
  $("legacyLabel").textContent = isEnglish ? "Use an existing password" : "기존 비밀번호로 로그인";
  $("continueTerms").href = $("termsLink").href;
  $("continuePrivacy").href = $("privacyLink").href;
  if (isEnglish) {
    $("continueTerms").textContent = "Terms of Use";
    $("continuePrivacy").textContent = "Privacy Policy";
    $("continueNotice").replaceChildren("By continuing, you agree to the SSSRobotics ", $("continueTerms"), " and", document.createElement("br"), $("continuePrivacy"), ".");
  }
  const entryTitle = isEnglish ? "Get started with SSSRobotics" : "S급로봇연구소 시작하기";
  $("magicForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!$("magicForm").reportValidity()) return;
    $("magicButton").disabled = true;
    try {
      await request("/api/auth/sign-in/magic-link", {
        method: "POST", headers: {"Content-Type":"application/json","Accept":"application/json"},
        body: JSON.stringify({email: $("magicEmail").value.trim(), callbackURL: isEnglish ? "/account/?lang=en" : "/account/"})
      });
      message(isEnglish ? "Check your inbox for a sign-in link." : "이메일로 전송된 인증 링크를 확인해 주세요.");
    } catch (error) { message(error.message || t.genericError, true); }
    finally { $("magicButton").disabled = false; }
  });

  function message(text, error) {
    $("accountMessage").textContent = text || "";
    $("accountMessage").classList.toggle("error", Boolean(error));
  }

  async function request(path, options) {
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),12000);
    let response,data;
    try {
      response = await fetch(path, Object.assign({
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Accept": "application/json" }
      }, options || {}, {signal:controller.signal}));
      data=await response.json();
    } catch (_) {
      throw new Error(isEnglish?"Unable to reach the sign-in service. Please retry.":"인증 서비스 응답을 받지 못했습니다. 다시 시도해 주세요.");
    } finally {clearTimeout(timeout);}
    if (!response.ok) {
      if (data && (data.code === "USER_NOT_FOUND" || data.code === "INVALID_EMAIL_OR_PASSWORD")) {
        throw new Error(isEnglish ? "The email or password is incorrect." : "이메일 또는 비밀번호가 올바르지 않습니다.");
      }
      if (response.status === 404 || response.status === 503) throw new Error(t.authNotReady);
      const codes={reserved_name:["이 표시 이름은 사용할 수 없습니다. (관리자·운영자·사이트 이름 등)","This display name is reserved."],request_pending:["이미 승급 신청이 접수되어 있습니다.","A request is already pending."],request_cooldown:["반려 후 3일이 지나야 다시 신청할 수 있습니다.","You can apply again 3 days after a decision."],already_member:["이미 멤버입니다.","You are already a member."],email_not_verified:["이메일 인증 후 신청할 수 있습니다.","Verify your email first."],account_suspended:["활동이 정지된 계정입니다.","Your account is suspended."],protected_account:["관리자 계정이나 본인 계정은 변경할 수 없습니다.","Admin or own accounts are protected."],confirmation_mismatch:["입력한 이메일이 일치하지 않습니다.","The email does not match."],forbidden:["권한이 없습니다.","Permission denied."],use_sign_out:["현재 기기는 로그아웃 버튼을 사용하세요.","Use Sign out for this device."]};
      if (data && codes[data.error]) throw new Error(codes[data.error][isEnglish?1:0]);
      if (data && data.message) throw new Error(data.message);
      throw new Error(t.genericError);
    }
    return data;
  }

  function setMode(nextMode) {
    const card=document.querySelector(".account-card");
    const animate=mode!==nextMode&&!document.body.classList.contains("workspace-signed-in")&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&typeof card.animate==="function";
    const from=animate?card.getBoundingClientRect().height:0;
    if(animate)card.getAnimations().forEach(a=>a.cancel());
    mode = nextMode;
    const signup = mode === "signup";
    card.dataset.mode=mode;
    $("loginMode").setAttribute("aria-pressed",String(!signup));$("signupMode").setAttribute("aria-pressed",String(signup));
    $("authKicker").textContent=signup?"JOIN THE COMMUNITY":"WELCOME BACK";
    $("authDescription").textContent=signup?(isEnglish?"Become part of a community sharing robotics research.":"로보틱스 연구와 기술을 함께 나누는 멤버가 되어보세요."):(isEnglish?"Sign in to continue your research activity.":"가입한 계정으로 로그인하여 연구 활동을 이어가세요.");
    $("authBenefits").hidden=!signup;
    $("googleLabel").textContent=signup?(isEnglish?"Sign up with Google":"Google 계정으로 가입하기"):(isEnglish?"Sign in with Google":"Google 계정으로 로그인");
    $("emailToggleLabel").textContent=signup?(isEnglish?"Sign up with email":"이메일로 가입하기"):(isEnglish?"Sign in with email":"이메일로 로그인하기");
    $("magicForm").hidden=true;
    $("switchCopy").textContent=signup?(isEnglish?"Already have an account?":"이미 계정이 있으신가요?"):(isEnglish?"New to SSS Robotics?":"아직 계정이 없으신가요?");
    $("switchMode").textContent=signup?t.login:(isEnglish?"Sign up":"가입하기");
    $("loginMode").classList.toggle("active", !signup);
    $("signupMode").classList.toggle("active", signup);
    $("nameField").hidden = !signup;
    $("passwordInput").autocomplete = signup ? "new-password" : "current-password";
    $("formTitle").textContent = signup?(isEnglish?"Join SSS Robotics.":"S급 로봇 연구소에 합류하세요."):(isEnglish?"Welcome back.":"다시 만나 반갑습니다.");
    $("submitButton").textContent = signup ? t.submitSignup : t.submitLogin;
    $("forgotPasswordButton").hidden = signup || $("emailInput").disabled;
    message("");
    if(animate){const to=card.getBoundingClientRect().height;if(Math.abs(to-from)>1)card.animate([{height:from+"px",overflow:"clip"},{height:to+"px",overflow:"clip"}],{duration:300,easing:"cubic-bezier(.22,.8,.24,1)"});}
  }

  function renderTopics(selected) {
    const root = $("interestOptions");
    root.replaceChildren();
    t.topics.forEach((topic) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = "interests";
      input.value = topic;
      input.checked = selected.includes(topic);
      const span = document.createElement("span");
      span.textContent = topic;
      label.append(input, span);
      root.append(label);
    });
  }

  async function loadActivity(){
    const groups=[["posts","myPostsTitle","myPostsList","내 게시글","My posts"],["comments","myCommentsTitle","myCommentsList","내 댓글","My comments"],["notifications","notificationsTitle","notificationsList","내 게시글의 댓글","Replies to my posts"]];
    groups.forEach(([,title,list,ko,en])=>{$(title).textContent=isEnglish?en:ko;$(list).textContent=isEnglish?"Loading…":"불러오는 중…";});
    const owner=currentUser?.id;
    try{
      const data=await request("/api/members/activity",{method:"GET"});
      if(!owner||currentUser?.id!==owner)return;
      groups.forEach(([key,,list])=>{
        const root=$(list);root.replaceChildren();
        const rows=data[key]||[];
        const count=$("count-"+key);if(count)count.textContent=String(rows.length)+(rows.length===100?"+":"");
        if(!rows.length){root.textContent=isEnglish?"No activity yet.":"아직 활동 내역이 없습니다.";return;}
        rows.forEach(item=>root.append(activityRow(key,item)));
      });
      renderRecent(data);
    }catch(e){if(currentUser?.id===owner)groups.forEach(([, ,list])=>$(list).textContent=isEnglish?"Activity unavailable.":"활동 내역을 불러올 수 없습니다.");}
  }
  async function loadWorkspace(){
    ["posts","comments","bookmarks"].forEach(k=>$("count-"+k).textContent="—");
    loadActivity();
    $("workspaceTitle").textContent=isEnglish?"Activity dashboard":"활동 대시보드";
    $("workspaceDescription").textContent=isEnglish?"Manage your saved technical content.":"저장한 기술 콘텐츠를 관리합니다.";
    $("workspaceCommunity").textContent=isEnglish?"Community →":"커뮤니티 →";
    $("workspaceCommunity").href=isEnglish?"/community/?lang=en":"/community/";
    $("bookmarksTitle").textContent=isEnglish?"Bookmarks":"북마크";
    const list=$("bookmarkList"),status=$("bookmarksStatus");
    list.replaceChildren();status.textContent=isEnglish?"Loading…":"불러오는 중…";
    try{
      const data=await request("/api/community/bookmarks",{method:"GET"});
      if(!currentUser)return;
      const items=data.bookmarks||[];
      $("count-bookmarks").textContent=String(items.length)+(items.length===100?"+":"");
      status.textContent=items.length+(isEnglish?" saved items":"개 저장 항목");
      items.forEach(item=>{
        const row=document.createElement("div"),link=document.createElement("a");
        const path=String(item.target_path||"");
        if(!path.startsWith("/")||path.startsWith("//"))return;
        const url=new URL(path,location.origin);if(url.origin!==location.origin)return;
        link.href=url.href;link.textContent=item.title||item.target_title||path;
        const remove=document.createElement("button");remove.type="button";remove.textContent=isEnglish?"Remove":"삭제";
        remove.addEventListener("click",async()=>{
          remove.disabled=true;
          try{await request("/api/community/bookmarks",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({path})});await loadWorkspace();}
          catch(e){remove.disabled=false;status.textContent=isEnglish?"Unable to remove bookmark.":"북마크 삭제에 실패했습니다.";}
        });
        row.append(link,remove);list.append(row);
      });
    }catch(e){status.textContent=isEnglish?"Unable to load bookmarks.":"북마크를 불러오지 못했습니다.";}
  }
  let adminTab="overview", adminLoad=0, adminDays=30;
  let inquiryUnread=0;
  function paintInquiryAlerts(){
    document.querySelectorAll("[data-inquiry-badge]").forEach(e=>e.remove());
    if(!inquiryUnread||String(currentUser?.role).toUpperCase()!=="ADMIN")return;
    for(const target of [$("adminEntry"),document.querySelector('[data-admin-tab="inquiries"]')]){
      if(!target)continue;const b=document.createElement("span");b.dataset.inquiryBadge="";b.className="registration-badge";b.textContent=inquiryUnread>99?"99+":String(inquiryUnread);b.title=isEnglish?"New inquiries":"새 문의";target.append(b);
    }
  }
  async function refreshInquiryAlerts(){
    if(String(currentUser?.role).toUpperCase()!=="ADMIN"){inquiryUnread=0;paintInquiryAlerts();return;}
    const actor=currentUser.id;
    try{const d=await request("/api/members/admin-inquiries?count=1");if(currentUser?.id!==actor)return;inquiryUnread=Number(d.unread)||0;paintInquiryAlerts();}catch(_){}
  }
  const feedbackLabels={"Useful content":"콘텐츠가 유용합니다.","More tutorials requested":"기술 자료가 더 필요합니다.","Navigation improvement":"메뉴 및 탐색 개선이 필요합니다.","Mobile layout improvement":"모바일 화면 개선이 필요합니다.","Website issue":"홈페이지 오류 개선이 필요합니다.","Performance improvement":"성능 개선이 필요합니다."};
  const feedbackDetails={"Technical articles":"기술 아카이브","Code examples":"코드 예제","Concept explanations":"개념 설명","Isaac Sim / simulation":"Isaac Sim 및 시뮬레이션","OpenUSD":"OpenUSD","ROS 2":"ROS 2","Physical AI / reinforcement learning":"Physical AI 및 강화학습","Menu structure":"메뉴 구성","Search":"검색 기능","Archive navigation":"아카이브 탐색","Layout and spacing":"화면 배치 및 간격","Keyboard and input":"키보드 및 입력창","Text readability":"텍스트 가독성","Broken links":"링크 오류","Login or account":"로그인 및 계정","Community":"커뮤니티","Inquiry form":"문의 양식","Initial page load":"첫 페이지 로딩","Scrolling and animations":"스크롤 및 애니메이션","Image loading":"이미지 로딩","Assistant response or opening":"챗봇 실행 및 응답","Archive loading":"아카이브 로딩"};
  const inquiryCategories={"Feedback":"익명 피드백","Research & technical collaboration":"연구 및 기술 협업","Business & partnerships":"비즈니스 및 파트너십","Education & content":"교육 및 콘텐츠","Website support & bug reports":"서비스 이용 및 오류 제보","General inquiries":"일반 문의"};
  const englishFeedback={"Useful content":"The content is useful.","More tutorials requested":"More tutorials are needed.","Navigation improvement":"Navigation needs improvement.","Mobile layout improvement":"The mobile layout needs improvement.","Website issue":"A website issue needs attention.","Performance improvement":"Performance needs improvement."};
  let inquiryFilter="all";
  function inquiryCategory(x){return isEnglish?x.category:(inquiryCategories[x.category]||x.category);}
  function inquiryMessage(x){if(x.category!=="Feedback")return x.message;const [topic,...details]=x.message.split("\n");return [(isEnglish?englishFeedback:feedbackLabels)[topic]||topic,...details.map(v=>(isEnglish?"Area: ":"세부 항목: ")+(isEnglish?v:feedbackDetails[v]||v))].join("\n");}
  async function renderInquiries(root,token,q,page){
    const query=!isEnglish?(Object.keys({...feedbackLabels,...feedbackDetails,...inquiryCategories}).find(k=>({...feedbackLabels,...feedbackDetails,...inquiryCategories})[k]===q)||q):q;
    const d=await request("/api/members/admin-inquiries?q="+encodeURIComponent(query)+"&page="+page+"&status="+inquiryFilter);
    if(token!==adminLoad||String(currentUser?.role).toUpperCase()!=="ADMIN")return;
    inquiryUnread=Number(d.unread)||0;paintInquiryAlerts();
    const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n;};
    const heading=el("h3","",""+(isEnglish?"Support inbox":"문의 관리"));root.append(heading);
    const stats=el("div","inquiry-stats");
    const counts=[["new",isEnglish?"Unread":"미확인",d.unread],["pending",isEnglish?"Action required":"처리 필요",d.pending],["resolved",isEnglish?"Resolved":"처리 완료",d.resolved]];
    for(const [key,label,value] of counts){const cell=el("div","inquiry-stat "+key);cell.append(el("small","",label),el("strong","",value==null?"—":Number(value)));stats.append(cell);}root.append(stats);
    const filters=el("div","inquiry-filters");
    for(const [key,label] of [["all",isEnglish?"All":"전체"],...counts.map(([k,l])=>[k,l])]){const b=el("button","",label);b.type="button";b.setAttribute("aria-pressed",String(key===inquiryFilter));b.onclick=()=>{inquiryFilter=key;loadAdmin(q,0);};filters.append(b);}root.append(filters);
    const form=el("form","admin-role-controls");const input=el("input");input.value=q;input.placeholder=isEnglish?"Search inquiries":"문의 검색";input.setAttribute("autocomplete","off");
    const search=el("button","",isEnglish?"Search":"검색");form.append(input,search);form.onsubmit=e=>{e.preventDefault();loadAdmin(input.value,0);};root.append(form);
    const items=(d.items||[]).filter(x=>inquiryFilter==="all"||inquiryFilter==="pending"&&x.status!=="resolved"||inquiryFilter==="new"&&x.status==="new"||inquiryFilter==="resolved"&&x.status==="resolved");
    const list=el("div","inquiry-list");root.append(list);
    if(!items.length)list.append(el("p","inquiry-empty",isEnglish?"No matching inquiries":"해당 조건의 문의가 없습니다."));
    for(const x of items){
      const card=el("article","inquiry-card "+x.status);
      const head=el("div","inquiry-card-head"),title=el("h4","",inquiryCategory(x)),badge=el("span","inquiry-status "+x.status);
      const statusText=()=>x.status==="resolved"?(isEnglish?"Resolved":"처리 완료"):x.status==="new"?(isEnglish?"Unread":"미확인 · 처리 필요"):(isEnglish?"Action required":"처리 필요");
      badge.textContent=statusText();head.append(title,badge);
      const meta=el("p","inquiry-meta",[x.name||(isEnglish?"Anonymous":"익명"),x.email,new Date(x.created_at.replace(" ","T")+"Z").toLocaleString(isEnglish?"en":"ko")].filter(Boolean).join(" · "));
      const body=el("details","inquiry-body"),summary=el("summary","",isEnglish?"View message":"문의 내용 보기"),message=el("p","",inquiryMessage(x));body.append(summary,message);
      body.addEventListener("toggle",async()=>{if(body.open&&x.status==="new"){try{await request("/api/members/admin-inquiries",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:x.id,status:"read"})});x.status="read";card.className="inquiry-card read";badge.className="inquiry-status read";badge.textContent=statusText();inquiryUnread=Math.max(0,inquiryUnread-1);stats.querySelector(".new strong").textContent=inquiryUnread;paintInquiryAlerts();refreshInquiryAlerts();}catch(_){}}});
      const controls=el("div","inquiry-actions");
      if(x.email){const a=el("a","inquiry-reply",isEnglish?"Reply by email":"이메일 답변");a.href="mailto:"+encodeURIComponent(x.email);controls.append(a);}
      for(const [method,status,txt] of [["PATCH","resolved",isEnglish?"Mark resolved":"처리 완료"],["DELETE","",isEnglish?"Delete":"삭제"]]){
        if(status==="resolved"&&x.status==="resolved")continue;
        const b=el("button",method==="DELETE"?"inquiry-delete":"inquiry-resolve",txt);b.type="button";b.onclick=async()=>{if(method==="DELETE"&&!confirm(isEnglish?"Permanently delete this inquiry?":"문의를 영구 삭제하시겠습니까?"))return;b.disabled=true;try{await request("/api/members/admin-inquiries",{method,headers:{"Content-Type":"application/json"},body:JSON.stringify({id:x.id,status})});loadAdmin(q,page);}catch(e){alert(e.message);b.disabled=false;}};controls.append(b);
      }card.append(head,meta,body,controls);list.append(card);
    }
    const pager=el("div","admin-role-controls inquiry-pager");
    for(const [label,enabled,next] of [[isEnglish?"Previous":"이전",page>0,page-1],[isEnglish?"Next":"다음",d.hasMore,page+1]]){const b=el("button","",label);b.disabled=!enabled;b.onclick=()=>loadAdmin(q,next);pager.append(b);}root.append(pager);
  }
  let registrationUnread=0, registrationTimer;
  function paintRegistrationAlerts(){
    document.querySelectorAll("[data-registration-badge]").forEach(el=>el.remove());
    if(!registrationUnread||String(currentUser?.role).toUpperCase()!=="ADMIN")return;
    for(const target of [$("adminEntry"),document.querySelector('.admin-tabs button[data-admin-tab="members"]')]){
      if(!target)continue;
      const badge=document.createElement("span");badge.dataset.registrationBadge="";badge.className="registration-badge";
      badge.textContent=registrationUnread>99?"99+":String(registrationUnread);
      badge.setAttribute("aria-label",isEnglish?registrationUnread+" new members":"신규 회원 "+registrationUnread+"명");target.append(badge);
    }
  }
  async function refreshRegistrationAlerts(ids){
    const actor=currentUser?.id;
    if(String(currentUser?.role).toUpperCase()!=="ADMIN")return;
    try{
      const d=await request("/api/members/admin-registration-notifications",ids?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ids})}:{method:"GET"});
      if(currentUser?.id!==actor)return;
      registrationUnread=Number(d.unread)||0;paintRegistrationAlerts();
    }catch(e){console.warn("Registration notifications unavailable");}
  }
  function startRegistrationAlerts(){
    clearInterval(registrationTimer);registrationUnread=0;paintRegistrationAlerts();
    if(String(currentUser?.role).toUpperCase()!=="ADMIN")return;
    refreshRegistrationAlerts();refreshInquiryAlerts();
    registrationTimer=setInterval(()=>{if(!document.hidden){refreshRegistrationAlerts();refreshInquiryAlerts();}},30000);
  }
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshRegistrationAlerts();});
  async function loadAdmin(q="",page=0){
    const token=++adminLoad;
    const root=$("adminOverview");root.textContent=isEnglish?"Loading…":"불러오는 중…";
    try{
      const d=await request("/api/members/admin-overview?q="+encodeURIComponent(q)+"&page="+page+"&days="+adminDays+"&role="+adminRoleFilter,{method:"GET"});
      if(token!==adminLoad||String(currentUser?.role).toUpperCase()!=="ADMIN")return;
      root.replaceChildren();
      const nav=document.createElement("nav");nav.className="admin-tabs";nav.setAttribute("aria-label",isEnglish?"Admin sections":"관리자 메뉴");
      for(const [id,ko,en] of [["overview","운영 현황","Overview"],["analytics","방문자 통계","Visitor analytics"],["members","회원 관리","Members"],["inquiries","문의 관리","Inquiries"]]){
        const b=document.createElement("button");b.type="button";b.dataset.adminTab=id;b.textContent=isEnglish?en:ko;b.setAttribute("aria-pressed",String(adminTab===id));b.onclick=()=>{adminTab=id;loadAdmin();};nav.append(b);
      }root.append(nav);paintRegistrationAlerts();paintInquiryAlerts();
      if(adminTab==="inquiries"){await renderInquiries(root,token,q,page);return;}
      if(adminTab==="analytics"){
        const controls=document.createElement("div");controls.className="admin-role-controls";
        const select=document.createElement("select");select.setAttribute("aria-label",isEnglish?"Date range":"조회 기간");
        for(const days of [7,30,90]){const o=document.createElement("option");o.value=days;o.textContent=isEnglish?"Last "+days+" days":"최근 "+days+"일";o.selected=days===adminDays;select.append(o);}
        select.onchange=()=>{adminDays=Number(select.value);loadAdmin();};
        const refresh=document.createElement("button");refresh.type="button";refresh.textContent=isEnglish?"Refresh":"새로고침";refresh.onclick=()=>loadAdmin();
        const link=document.createElement("a");link.href="https://sssrobotics-admin.acestark-zip.workers.dev/admin/analytics/";link.target="_blank";link.rel="noopener noreferrer";link.textContent=isEnglish?"Full desktop analytics ↗":"데스크톱 상세 통계 ↗";
        controls.classList.add("analytics-toolbar");link.className="analytics-desktop-link";controls.append(select,refresh);root.append(link,controls);
      }
      const stats=document.createElement("div");stats.className="workspace-stats";
      for(const [ko,en,v] of [["전체 가입","Registered",d.total],["연구원","Researchers",d.userCount],["멤버","Members",d.memberCount],["관리자","Admins",d.admins],["오늘 방문","Today visitors",d.analytics?.today],["12개월 방문","12-month visitors",d.analytics?.total]]){
        if(adminTab==="members"&&ko.includes("방문")||adminTab==="analytics"&&!ko.includes("방문"))continue;
        const a=document.createElement("a"),n=document.createElement("strong"),l=document.createElement("span");n.textContent=v==null?"—":Number(v).toLocaleString();l.textContent=isEnglish?en:ko;a.append(n,l);stats.append(a);
      }
      if(adminTab==="analytics"&&d.analytics?.summary){
        const s=d.analytics.summary,m=d.analytics.deviceSummary;
        for(const [ko,en,v] of [["어제 방문","Yesterday visitors",s.yesterdayVisitors],["12개월 조회","12-month views",s.totalPageViews],["오늘 조회","Today views",s.todayPageViews],["모바일 비율","Mobile share",m.classifiedDevicePageViews?m.mobileSharePercent+"%":"—"]]){
          const a=document.createElement("a"),n=document.createElement("strong"),l=document.createElement("span");n.textContent=typeof v==="number"?v.toLocaleString():v;l.textContent=isEnglish?en:ko;a.append(n,l);stats.append(a);
        }
      }root.append(stats);
      if(adminTab==="overview"){stats.remove();renderAdminOverview(root,d);}
      if(adminTab==="members"){await renderMembersTab(root,token,d,q,page);}
      if(adminTab!=="members"){
      const trend=document.createElement("h3");trend.textContent=isEnglish?"Daily visitors ("+adminDays+" days)":"일별 방문자 ("+adminDays+"일)";root.append(trend);
      if(!d.analytics){const p=document.createElement("p");p.textContent=isEnglish?"Analytics unavailable":"통계 데이터를 불러올 수 없습니다.";root.append(p);}
      else{
        const rows=d.analytics.trend||[],max=Math.max(1,...rows.map(x=>Number(x.n)||0));
        const chart=document.createElement("div");chart.className="admin-chart";
        for(const [i,x] of rows.entries()){const col=document.createElement("div"),bar=document.createElement("div"),label=document.createElement("small");col.className="admin-chart-col";bar.className="admin-chart-bar";bar.style.height=Math.max(2,100*Number(x.n)/max)+"%";col.title=x.day+" · "+x.n;col.setAttribute("aria-label",col.title);label.textContent=(i===rows.length-1||((rows.length-1-i)%7===0))?x.day.slice(5):"";col.append(bar,label);chart.append(col);}root.append(chart);requestAnimationFrame(()=>{chart.scrollLeft=chart.scrollWidth;});
        if(adminTab==="analytics"&&d.analytics.summary){
          const a=d.analytics;
          const tableFor=(ko,en,rows,columns)=>{
            const h=document.createElement("h3");h.textContent=isEnglish?en:ko;root.append(h);
            const wrap=document.createElement("div");wrap.className="analytics-table-wrap";
            const table=document.createElement("table");table.className="admin-traffic-table";
            const head=table.createTHead().insertRow();
            for(const [k,e] of columns){const th=document.createElement("th");th.textContent=isEnglish?e:k;head.append(th);}
            const body=table.createTBody();
            const sorted=[...(rows||[])].sort((a,b)=>Number(b.pageViews??b.visitors??0)-Number(a.pageViews??a.visitors??0)||Number(b.visitors??0)-Number(a.visitors??0));
            for(const row of sorted){const tr=body.insertRow();for(const [i,[,,get]] of columns.entries()){const v=get(row),cell=tr.insertCell();if(i===0&&row.path===v&&typeof v==="string"&&v.startsWith("/")&&!v.startsWith("//")){
              const url=new URL(v,location.origin);if(url.origin!==location.origin){cell.textContent=v;continue;}
              const link=document.createElement("a");link.href=url.href;link.target="_blank";link.rel="noopener noreferrer";link.className="analytics-page-link";
              const fallback=v==="/"?(isEnglish?"Korean home":"한국어 홈"):v==="/en/"?(isEnglish?"English home":"영어 홈"):v.replace(/\/$/,"").split("/").pop().replace(/-/g," ");
              link.textContent=fallback;link.title=v;cell.append(link);
              fetch(url.href,{credentials:"omit"}).then(res=>res.ok?res.text():null).then(html=>{if(!html)return;const doc=new DOMParser().parseFromString(html,"text/html");const title=doc.querySelector('meta[property="og:title"]')?.content||doc.querySelector("main h1")?.textContent||doc.title;if(title?.trim())link.textContent=title.trim();}).catch(()=>{});
            }else cell.textContent=typeof v==="number"?v.toLocaleString():String(v??"—");}}
            if(!rows?.length){const cell=body.insertRow().insertCell();cell.colSpan=columns.length;cell.textContent=isEnglish?"No data":"수집된 데이터 없음";}
            wrap.append(table);root.append(wrap);
          };
          const metrics=[["방문자","Visitors",x=>x.visitors],["조회","Views",x=>x.pageViews]];
          const views=metrics.slice(1);
          const section=(ko,en,rows,key)=>tableFor(ko,en,rows,[["구분","Category",key],...metrics]);
          tableFor("언어별 조회","Language distribution",a.languageBreakdown,[["언어","Language",x=>x.language],...views]);
          section("국가","Countries",a.countries,x=>x.country);
          section("도시 및 지역","Cities / regions",a.cities,x=>[x.city,x.region,x.country].filter(Boolean).join(", "));
          section("기기 유형","Devices",a.devices,x=>x.device);
          section("브라우저","Browsers",a.browsers,x=>x.browser);
          section("운영체제","Operating systems",a.operatingSystems,x=>x.os);
          section("유입 경로","Traffic sources",a.trafficSources,x=>x.source);
          section("캠페인","Campaigns",a.campaigns,x=>[x.source,x.medium,x.campaign].filter(Boolean).join(" / "));
          section("기술 분야별 인기","Technical categories",a.categoryBreakdown,x=>x.category);
          section("인기 아카이브","Top articles",a.topArticles,x=>x.path);
          tableFor("인기 페이지","Top pages",a.topPages,[["페이지","Page",x=>x.path],...views]);
          const note=document.createElement("p");note.textContent=(isEnglish?"Data coverage — device / location: ":"데이터 수집률 — 기기 / 지역: ")+a.deviceSummary.deviceCoveragePercent+"% / "+a.deviceSummary.geoCoveragePercent+"% · KST";root.append(note);
        }
        if(adminTab==="analytics"){const table=document.createElement("table");table.className="admin-traffic-table";const head=table.createTHead().insertRow();for(const label of [isEnglish?"Date":"날짜",isEnglish?"Visitors":"방문자"]){const th=document.createElement("th");th.textContent=label;head.append(th);}const body=table.createTBody();for(const x of [...rows].reverse()){const tr=body.insertRow();tr.insertCell().textContent=x.day;tr.insertCell().textContent=Number(x.n).toLocaleString();}root.append(table);}
      }}

    }catch(e){if(token===adminLoad)root.textContent=isEnglish?"Admin data unavailable.":"관리자 데이터를 조회할 수 없습니다.";}
  }
  // ---------- Member management (admin) ----------
  let adminRoleFilter="all";
  const tr2=(ko,en)=>isEnglish?en:ko;
  function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
  function btn(label,cls,fn){const b=el("button",cls||"",label);b.type="button";if(fn)b.addEventListener("click",fn);return b;}
  // D1 CURRENT_TIMESTAMP is UTC without a zone; Better Auth dates are ISO strings.
  function fmtDate(v){if(!v)return "—";let s=String(v);if(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(s))s=s.replace(" ","T")+"Z";const d=new Date(/^\d+$/.test(s)?Number(s)*(s.length<=10?1000:1):s);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat(isEnglish?"en-US":"ko-KR",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Seoul"}).format(d):"—";}
  function roleLabel(role){return ({user:tr2("연구원","RESEARCHER"),member:tr2("멤버","MEMBER"),admin:tr2("관리자","ADMIN"),administrator:tr2("관리자","ADMIN")})[String(role||"").toLowerCase()]||role;}
  async function adminPost(path,body,method){return request(path,{method:method||"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(body)});}

  function renderAdminOverview(root,d){
    const goTab=(tab,filter)=>{adminTab=tab;if(filter)adminRoleFilter=filter;loadAdmin();};
    // What needs attention right now
    const todo=el("section","adm-todo");
    todo.append(el("h3","",tr2("확인할 일","Needs attention")));
    const items=[
      [d.pendingRequests,tr2("멤버 승급 신청","Membership requests"),tr2("승인하면 바로 글쓰기가 열립니다","Approving unlocks posting"),()=>goTab("members","pending")],
      [d.openReports,tr2("처리 대기 신고","Open reports"),tr2("커뮤니티 관리 화면에서 처리합니다","Handled in community moderation"),()=>{location.href=(isEnglish?"/community/?lang=en&":"/community/?")+"view=moderation";}],
      [inquiryUnread,tr2("새 문의","New inquiries"),tr2("아직 열어보지 않은 문의","Inquiries you haven't opened"),()=>goTab("inquiries")],
      [registrationUnread,tr2("새로 가입한 회원","New sign-ups"),tr2("회원 관리에서 확인하면 사라집니다","Cleared when you view members"),()=>goTab("members","all")]
    ];
    const grid=el("div","adm-todo-grid");
    let pendingTotal=0;
    for(const [n,label,hint,go] of items){
      const count=Number(n)||0;pendingTotal+=count;
      const b=btn("","adm-todo-item"+(count?" has-items":""),go);
      b.append(el("strong","",String(count)),el("span","adm-todo-label",label),el("small","",hint));
      grid.append(b);
    }
    todo.append(grid);
    if(!pendingTotal)todo.append(el("p","adm-todo-clear",tr2("지금은 처리할 일이 없습니다.","Nothing needs your attention right now.")));
    root.append(todo);

    // Member composition
    const total=Number(d.total)||0,users=Number(d.userCount)||0,members=Number(d.memberCount)||0,admins=Number(d.admins)||0;
    const comp=el("section","adm-comp");
    const head=el("div","adm-comp-head");
    head.append(el("h3","",tr2("회원 구성","Members")),el("strong","adm-comp-total",total.toLocaleString()+tr2("명"," total")));
    comp.append(head);
    const bar=el("div","adm-comp-bar");bar.setAttribute("role","img");
    bar.setAttribute("aria-label",tr2("연구원 "+users+"명, 멤버 "+members+"명, 관리자 "+admins+"명","Researchers "+users+", members "+members+", admins "+admins));
    const legend=el("div","adm-comp-legend");
    for(const [n,label,cls] of [[users,tr2("연구원","Researchers"),"is-user"],[members,tr2("멤버","Members"),"is-member"],[admins,tr2("관리자","Admins"),"is-admin"]]){
      if(total&&n){const seg=el("span","adm-comp-seg "+cls);seg.style.flexGrow=String(n);bar.append(seg);}
      const item=el("span","adm-comp-key "+cls);item.append(el("i"),document.createTextNode(label+" "),el("b","",String(n)));legend.append(item);
    }
    if(!total)bar.append(el("span","adm-comp-seg is-empty"));
    comp.append(bar,legend);
    if(d.suspendedCount)comp.append(el("p","adm-comp-note",tr2("활동 정지 중인 회원 ","Suspended accounts: ")+d.suspendedCount+tr2("명","")));
    root.append(comp);

    // Traffic at a glance
    if(d.analytics){
      const kpi=el("section","adm-kpi");
      for(const [v,label] of [[d.analytics.today,tr2("오늘 방문자","Visitors today")],[d.analytics.summary?.yesterdayVisitors,tr2("어제 방문자","Yesterday")],[d.analytics.total,tr2("최근 12개월 방문자","Last 12 months")]]){
        if(v==null)continue;const k=el("div","adm-kpi-item");k.append(el("strong","",Number(v).toLocaleString()),el("span","",label));kpi.append(k);
      }
      root.append(kpi);
    }
  }
  async function renderMembersTab(root,token,d,q,page){

    // Pending upgrade requests
    if(d.pendingRequests){
      const box=el("section","admin-request-box");
      box.append(el("h4","",tr2("멤버 승급 신청 ","Membership requests ")+"("+d.pendingRequests+")"));
      try{
        const r=await request("/api/members/admin-upgrade-requests",{method:"GET"});
        if(token!==adminLoad)return;
        for(const item of r.requests||[]){
          const row=el("div","admin-request-row");
          const info=el("div","admin-request-info");
          info.append(el("strong","",item.name||"—"),el("span","",item.email+" · "+tr2("가입 ","Joined ")+fmtDate(item.joined_at)+" · "+tr2("신청 ","Requested ")+fmtDate(item.created_at)));
          if(item.message)info.append(el("p","admin-request-message",item.message));
          const tools=el("div","admin-request-tools");
          tools.append(btn(tr2("승인","Approve"),"is-primary",async e=>{e.target.disabled=true;try{await adminPost("/api/members/admin-upgrade-requests",{user_id:item.user_id,decision:"approve"});await loadAdmin(q,page);}catch(err){alert(err.message);e.target.disabled=false;}}));
          tools.append(btn(tr2("반려","Reject"),"is-danger",async e=>{const note=prompt(tr2("반려 사유 (회원에게 보입니다, 선택)","Reason shown to the member (optional)"),"");if(note===null)return;e.target.disabled=true;try{await adminPost("/api/members/admin-upgrade-requests",{user_id:item.user_id,decision:"reject",note});await loadAdmin(q,page);}catch(err){alert(err.message);e.target.disabled=false;}}));
          row.append(info,tools);box.append(row);
        }
      }catch(err){box.append(el("p","",err.message));}
      root.append(box);
    }

    // Filters + search
    const filters=el("div","admin-filter-row");
    for(const [id,ko,en] of [["all","전체","All"],["pending","승급 신청","Requests"],["user","연구원","Researchers"],["member","멤버","Members"],["admin","관리자","Admins"],["suspended","정지","Suspended"]]){
      const b=btn(tr2(ko,en)+(id==="pending"&&d.pendingRequests?" "+d.pendingRequests:"")+(id==="suspended"&&d.suspendedCount?" "+d.suspendedCount:""),"",()=>{adminRoleFilter=id;loadAdmin(q,0);});
      b.setAttribute("aria-pressed",String(adminRoleFilter===id));filters.append(b);
    }
    root.append(filters);
    const form=el("form","admin-role-controls"),input=el("input"),search=el("button","",tr2("검색","Search"));
    input.value=q;input.placeholder=tr2("이름 또는 이메일","Name or email");form.append(input,search);
    form.addEventListener("submit",e=>{e.preventDefault();loadAdmin(input.value,0);});root.append(form);

    if(!(d.members||[]).length)root.append(el("p","admin-empty",tr2("해당하는 회원이 없습니다.","No members found.")));
    for(const u of d.members||[]){
      const role=String(u.role||"").toLowerCase();
      const isAdminRow=["admin","administrator"].includes(role);
      const row=el("div","admin-member-row"+(u.suspended?" is-suspended":""));
      const head=el("div","admin-member-head");
      head.append(el("strong","",u.name||"—"),el("span","admin-chip"+(isAdminRow?" is-admin":""),roleLabel(role)));
      if(u.suspended)head.append(el("span","admin-chip is-suspended",tr2("정지","SUSPENDED")+" · "+(u.suspendedUntil?fmtDate(u.suspendedUntil)+tr2("까지"," until"):tr2("영구","permanent"))));
      if(u.requestStatus==="pending")head.append(el("span","admin-chip is-request",tr2("승급 신청","Requested")));
      if(Number(u.reportCount)>0)head.append(el("span","admin-chip is-report",tr2("신고 ","Reports ")+u.reportCount));
      row.append(head);
      const providers=String(u.providers||"").split(",").filter(Boolean).map(p=>p==="google"?"Google":p==="credential"?tr2("비밀번호","Password"):p);
      row.append(el("p","admin-member-meta",[u.email,u.emailVerified?tr2("인증 완료","Verified"):tr2("미인증","Unverified"),providers.length?providers.join("+"):tr2("이메일 링크","Email link")].join(" · ")));
      row.append(el("p","admin-member-meta",[tr2("가입 ","Joined ")+fmtDate(u.createdAt),tr2("최근 접속 ","Last active ")+fmtDate(u.lastActiveAt),tr2("글 ","Posts ")+Number(u.postCount||0),tr2("댓글 ","Comments ")+Number(u.commentCount||0)].join(" · ")));
      if(u.suspended&&u.suspendReason)row.append(el("p","admin-member-meta is-reason",tr2("정지 사유: ","Reason: ")+u.suspendReason));
      if(!isAdminRow){
        const tools=el("div","admin-member-tools");
        if(["user","member"].includes(role)){
          const label=role==="user"?tr2("멤버로 승급","Promote to member"):tr2("연구원으로 변경","Change to researcher");
          tools.append(btn(label,"",async e=>{if(!confirm(u.name+" — "+label+"?"))return;e.target.disabled=true;try{await adminPost("/api/members/admin-role",{id:u.id,previous:role,role:role==="user"?"member":"user"},"PATCH");await loadAdmin(q,page);}catch(err){alert(tr2("변경 실패. 새로고침 후 다시 시도하세요.","Change failed. Refresh and retry."));e.target.disabled=false;}}));
        }
        if(u.suspended)tools.append(btn(tr2("정지 해제","Lift suspension"),"",async e=>{if(!confirm(u.name+" — "+tr2("정지를 해제할까요?","lift suspension?")))return;e.target.disabled=true;try{await adminPost("/api/members/admin-sanction",{id:u.id,action:"unsuspend"});await loadAdmin(q,page);}catch(err){alert(err.message);e.target.disabled=false;}}));
        else{
          const sel=el("select","admin-suspend-select");sel.setAttribute("aria-label",tr2("정지 기간","Suspension length"));
          for(const [v,ko,en] of [["","활동 정지…","Suspend…"],["1","1일","1 day"],["7","7일","7 days"],["30","30일","30 days"],["0","영구","Permanent"]]){const o=el("option","",tr2(ko,en));o.value=v;sel.append(o);}
          sel.addEventListener("change",async()=>{if(sel.value==="")return;const days=Number(sel.value);const reason=prompt(u.name+" — "+tr2("정지 사유 (회원에게 보입니다)","Reason (shown to the member)"),"");if(reason===null){sel.value="";return;}sel.disabled=true;try{await adminPost("/api/members/admin-sanction",{id:u.id,action:"suspend",days,reason});await loadAdmin(q,page);}catch(err){alert(err.message);sel.disabled=false;sel.value="";}});
          tools.append(sel);
        }
        tools.append(btn(tr2("강제 탈퇴","Remove account"),"is-danger",async e=>{
          const typed=prompt(tr2("이 회원의 계정과 작성한 글, 댓글이 모두 삭제되며 복구할 수 없습니다.\n확인을 위해 회원 이메일을 입력하세요: ","The account and all its posts and comments will be deleted permanently.\nType the member's email to confirm: ")+u.email,"");
          if(typed===null)return;
          const reason=prompt(tr2("탈퇴 사유 (관리 기록용, 선택)","Reason for the audit log (optional)"),"")||"";
          e.target.disabled=true;
          try{await adminPost("/api/members/admin-remove",{id:u.id,confirm_email:typed,reason});await loadAdmin(q,page);}catch(err){alert(err.message);e.target.disabled=false;}
        }));
        row.append(tools);
      }
      root.append(row);
    }
    const pager=el("div","admin-role-controls");
    for(const [label,enabled,next] of [[tr2("이전","Previous"),page>0,page-1],[tr2("다음","Next"),d.hasMore,page+1]]){const b=btn(label,"",()=>loadAdmin(q,next));b.disabled=!enabled;pager.append(b);}
    root.append(pager);

    // Audit log
    const auditBox=el("details","admin-audit");
    auditBox.append(el("summary","",tr2("관리 기록 (최근 100건)","Admin log (latest 100)")));
    auditBox.addEventListener("toggle",async()=>{
      if(!auditBox.open||auditBox.dataset.loaded)return;auditBox.dataset.loaded="1";
      try{
        const r=await request("/api/members/admin-audit",{method:"GET"});
        const names={role_change:["등급 변경","Role change"],upgrade_approved:["승급 승인","Request approved"],upgrade_rejected:["승급 반려","Request rejected"],suspend:["활동 정지","Suspended"],unsuspend:["정지 해제","Suspension lifted"],remove:["강제 탈퇴","Account removed"]};
        if(!(r.entries||[]).length)auditBox.append(el("p","",tr2("기록이 없습니다.","No entries.")));
        for(const e of r.entries||[]){const p=el("p","admin-audit-row");p.textContent=[fmtDate(e.created_at),(names[e.action]||[e.action,e.action])[isEnglish?1:0],e.target_current||e.target_name||"—",e.detail,tr2("처리: ","by ")+(e.actor_name||"—")].filter(Boolean).join(" · ");auditBox.append(p);}
      }catch(err){auditBox.append(el("p","",err.message));}
    });
    root.append(auditBox);
    await refreshRegistrationAlerts((d.members||[]).map(u=>u.id));
  }

  // ---------- Member status card: suspension notice / membership request ----------
  function renderMemberStatus(user){
    let card=$("memberStatusCard");
    if(!card){card=el("section","member-status-card");card.id="memberStatusCard";document.querySelector(".workspace-identity").after(card);}
    card.replaceChildren();card.className="member-status-card";card.hidden=true;
    const role=String(user.role||"").toLowerCase();
    if(user.suspension){
      card.hidden=false;card.classList.add("is-suspended");
      card.append(el("strong","",tr2("활동이 정지된 계정입니다","Your account is suspended")));
      card.append(el("p","",(user.suspension.until?fmtDate(user.suspension.until)+tr2("까지 글쓰기, 댓글, 좋아요를 할 수 없습니다."," — until then you cannot post, comment or like."):tr2("글쓰기, 댓글, 좋아요가 영구적으로 제한되었습니다.","Posting, commenting and liking are permanently restricted."))));
      if(user.suspension.reason)card.append(el("p","member-status-reason",tr2("사유: ","Reason: ")+user.suspension.reason));
      card.append(el("p","member-status-help",tr2("이의가 있으면 홈페이지 문의하기로 연락해 주세요.","If you believe this is a mistake, contact us from the homepage.")));
      return;
    }
    if(role!=="user")return;
    card.hidden=false;
    const req=user.upgrade_request;
    if(req&&req.status==="pending"){
      card.classList.add("is-pending");
      card.append(el("strong","",tr2("멤버 승급 신청이 접수되었습니다","Membership request received")));
      card.append(el("p","",fmtDate(req.created_at)+tr2(" 신청 · 관리자 승인 후 글쓰기와 댓글을 이용할 수 있습니다."," · You can post and comment once an administrator approves it.")));
      card.append(btn(tr2("신청 취소","Cancel request"),"member-status-secondary",async e=>{e.target.disabled=true;try{await request("/api/members/upgrade-request",{method:"DELETE",headers:{"Content-Type":"application/json"},body:"{}"});await refreshSession();}catch(err){message(err.message,true);e.target.disabled=false;}}));
      return;
    }
    card.append(el("strong","",tr2("멤버가 되면 커뮤니티에 글을 쓸 수 있어요","Become a member to post in the community")));
    card.append(el("p","",tr2("지금은 연구원 등급이라 글 읽기와 북마크만 가능합니다. 관심 분야나 활동 계획을 적어 승급을 신청해 주세요.","Researchers can read and bookmark. Tell us your interests or plans to request membership.")));
    if(req&&req.status==="rejected")card.append(el("p","member-status-reason",tr2("이전 신청이 반려되었습니다","Your previous request was declined")+(req.decision_note?": "+req.decision_note:".")));
    if(!user.emailVerified){card.append(el("p","member-status-help",tr2("이메일 인증을 완료한 뒤 신청할 수 있습니다.","Verify your email address before requesting.")));return;}
    const form=el("form","member-status-form");
    const ta=el("textarea");ta.maxLength=500;ta.rows=3;ta.placeholder=tr2("예) ROS 2와 Isaac Sim을 공부 중이고, 프로젝트 기록을 공유하고 싶습니다.","e.g. I'm learning ROS 2 and Isaac Sim and want to share project notes.");
    const submit=el("button","account-submit",tr2("멤버 승급 신청","Request membership"));submit.type="submit";
    form.append(ta,submit);
    form.addEventListener("submit",async e=>{e.preventDefault();submit.disabled=true;try{await request("/api/members/upgrade-request",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({message:ta.value.trim()})});message(tr2("승급 신청이 접수되었습니다.","Your request has been sent."));await refreshSession();}catch(err){message(err.message,true);submit.disabled=false;}});
    card.append(form);
  }

  // ---------- Signed-in devices ----------
  function deviceLabel(ua){
    ua=String(ua||"");
    const os=/iPhone|iPad/.test(ua)?"iPhone/iPad":/Android/.test(ua)?"Android":/Mac OS X|Macintosh/.test(ua)?"Mac":/Windows/.test(ua)?"Windows":/Linux/.test(ua)?"Linux":tr2("알 수 없는 기기","Unknown device");
    const br=/Edg\//.test(ua)?"Edge":/SamsungBrowser/.test(ua)?"Samsung Internet":/KAKAOTALK/i.test(ua)?"KakaoTalk":/NAVER/.test(ua)?"NAVER":/Chrome\//.test(ua)?"Chrome":/Firefox\//.test(ua)?"Firefox":/Safari\//.test(ua)?"Safari":"";
    return br?os+" · "+br:os;
  }
  async function loadSessions(){
    let box=$("sessionsSection");
    if(!box){box=el("section","sessions-section");box.id="sessionsSection";$("signoutButton").before(box);}
    box.hidden=false;box.replaceChildren(el("h3","",tr2("로그인된 기기","Signed-in devices")),el("p","sessions-note",tr2("불러오는 중…","Loading…")));
    try{
      const r=await request("/api/members/sessions",{method:"GET"});
      box.querySelector(".sessions-note").textContent=tr2("한 계정은 최대 "+r.limit+"대 기기에서 동시에 로그인할 수 있습니다. 모르는 기기가 있으면 로그아웃하세요.","Up to "+r.limit+" devices can stay signed in. Sign out any device you don't recognise.");
      for(const s of r.sessions||[]){
        const row=el("div","session-row");
        const info=el("div");
        const name=el("strong","",deviceLabel(s.user_agent));if(s.current)name.append(el("span","admin-chip is-current",tr2("현재 기기","This device")));
        info.append(name,el("small","",tr2("로그인 ","Signed in ")+fmtDate(s.created_at)+" · "+tr2("최근 활동 ","Last active ")+fmtDate(s.last_active_at)));
        row.append(info);
        if(!s.current)row.append(btn(tr2("로그아웃","Sign out"),"",async e=>{e.target.disabled=true;try{await adminPost("/api/members/sessions",{id:s.id},"DELETE");await loadSessions();}catch(err){message(err.message,true);e.target.disabled=false;}}));
        box.append(row);
      }
      if((r.sessions||[]).filter(s=>!s.current).length)box.append(btn(tr2("다른 기기 모두 로그아웃","Sign out all other devices"),"sessions-all",async e=>{if(!confirm(tr2("이 기기를 제외한 모든 기기에서 로그아웃할까요?","Sign out everywhere except this device?")))return;e.target.disabled=true;try{await adminPost("/api/members/sessions",{others:true},"DELETE");await loadSessions();}catch(err){message(err.message,true);e.target.disabled=false;}}));
    }catch(err){box.querySelector(".sessions-note").textContent=err.message;}
  }
  // ---------- Dashboard: activity rows, recent feed, ID card ----------
  function activityRow(key,item){
    const postId=String(key==="posts"?item.id:item.post_id||"");
    const linkable=/^[0-9a-f-]{36}$/i.test(postId)&&item.status!=="hidden";
    const row=el(linkable?"a":"div","ws-activity-row ws-kind-"+key);
    if(linkable)row.href="/community/?post="+encodeURIComponent(postId)+(isEnglish?"&lang=en":"");
    const kind={posts:tr2("게시글","Post"),comments:tr2("댓글","Comment"),notifications:tr2("새 댓글","Reply")}[key];
    const icon=el("span","ws-activity-kind",kind);
    const main=el("span","ws-activity-main");
    const title=key==="notifications"?tr2((item.author_name||"누군가")+"님이 '"+(item.title||"")+"'에 댓글을 남겼습니다",(item.author_name||"Someone")+" replied to “"+(item.title||"")+"”"):(item.title||"");
    main.append(el("strong","",title));
    const sub=key==="comments"?String(item.body||"").replace(/\s+/g," ").slice(0,90):"";
    if(sub)main.append(el("small","",sub));
    if(item.status==="hidden")main.append(el("small","ws-activity-hidden",tr2("관리자가 숨긴 글","Hidden by an administrator")));
    row.append(icon,main,el("time","ws-activity-time",fmtDate(item.created_at)));
    return row;
  }
  function renderRecent(data){
    const root=$("wsRecent");if(!root)return;
    const toTime=v=>{let s=String(v||"");if(/^\d{4}-\d{2}-\d{2} /.test(s))s=s.replace(" ","T")+"Z";return new Date(s).getTime()||0;};
    const all=["notifications","posts","comments"].flatMap(k=>(data[k]||[]).map(item=>({k,item,t:toTime(item.created_at)})));
    all.sort((a,b)=>b.t-a.t);
    root.replaceChildren();
    if(!all.length){
      const empty=el("div","ws-empty-state");
      empty.append(el("p","",tr2("아직 활동이 없습니다. 커뮤니티에서 질문을 올리거나 다른 연구원의 글에 댓글을 남겨 보세요.","No activity yet. Ask a question in the community or reply to someone's post.")));
      const go=el("a","ws-empty-cta",tr2("커뮤니티 둘러보기","Browse the community"));go.href=isEnglish?"/community/?lang=en":"/community/";empty.append(go);
      root.append(empty);return;
    }
    all.slice(0,6).forEach(x=>root.append(activityRow(x.k,x.item)));
  }
  function renderIdCard(user){
    const role=String(user.role||"").toLowerCase();
    const level=["admin","administrator"].includes(role)?"admin":role==="member"?"member":"user";
    $("wsAvatar").textContent=(user.name||user.email||"S").trim().charAt(0).toUpperCase();
    $("wsEmail").textContent=user.email||"";
    $("wsSerial").textContent="SSS-"+String(user.id||"").replace(/[^a-z0-9]/gi,"").slice(-6).toUpperCase();
    $("wsJoined").textContent=user.createdAt?tr2("가입 ","Joined ")+fmtDate(user.createdAt).replace(/\s*(오전|오후|AM|PM).*$/,"").replace(/,\s*\d+:\d+.*$/,""):"";
    const order=["user","member","admin"],idx=order.indexOf(level);
    $("wsLevel").querySelectorAll("li").forEach((li,i)=>{li.classList.toggle("is-done",i<idx);li.classList.toggle("is-current",i===idx);if(i===idx)li.setAttribute("aria-current","step");else li.removeAttribute("aria-current");});
    $("wsLevel").setAttribute("aria-label",tr2("회원 등급","Membership level"));
    $("wsLevel").classList.toggle("is-admin",level==="admin");
    document.querySelector(".ws-idcard").dataset.level=level;
    const community=$("wsCommunityLink");if(community)community.href=isEnglish?"/community/?lang=en":"/community/";
  }
  function routeWorkspace(){
    if(!currentUser)return;
    const key=location.hash.slice(1);
    const labels={memberPosts:["내 게시글","My posts"],memberComments:["내 댓글","My comments"],memberBookmarks:["북마크","Bookmarks"],memberNotifications:["알림","Notifications"],profileForm:["프로필 수정","Edit profile"],signoutButton:["계정 설정","Account settings"]};
    const adminView=key==="adminOverview"&&String(currentUser.role).toUpperCase()==="ADMIN";
    $("adminOverview").hidden=!adminView;
    if(adminView){labels.adminOverview=["관리자 센터","Admin console"];loadAdmin();}
    const detail=Object.prototype.hasOwnProperty.call(labels,key);
    document.querySelector(".workspace-overview").hidden=detail;
    $("workspaceDetail").hidden=!detail;
    $("memberDashboard").hidden=!detail||!key.startsWith("member");
    ["memberPosts","memberComments","memberBookmarks","memberNotifications"].forEach(id=>$(id).hidden=id!==key);
    document.querySelector(".member-welcome").hidden=key!=="signoutButton";
    $("profileForm").hidden=key!=="profileForm";
    $("signoutButton").hidden=key!=="signoutButton";
    if(key==="signoutButton")loadSessions();else if($("sessionsSection"))$("sessionsSection").hidden=true;
    $("withdrawSection").hidden=key!=="signoutButton"||["admin","administrator"].includes(String(currentUser.role||"").toLowerCase());
    if(detail)$("workspaceDetailTitle").textContent=labels[key][isEnglish?1:0];
    window.scrollTo(0,0);
  }
  window.addEventListener("hashchange",routeWorkspace);
  function showMember(user) {
    currentUser = user;
    document.body.classList.add("workspace-signed-in");
    document.querySelectorAll("[data-wko]").forEach(el=>el.textContent=isEnglish?el.dataset.wen:el.dataset.wko);
    $("authPanel").hidden = true;
    $("memberPanel").hidden = false;
    const role=String(user.role||"").toLowerCase();
    const known=["admin","administrator","member","user"].includes(role);
    const admin=["admin","administrator"].includes(role);
    $("adminEntry").hidden=!admin;
    startRegistrationAlerts();
    const label=admin?(isEnglish?"ADMIN":"관리자"):role==="user"?(isEnglish?"RESEARCHER":"연구원"):(isEnglish?"MEMBER":"멤버");
    $("workspaceName").textContent=user.name||t.welcome;
    $("workspaceRole").hidden=!known;
    $("workspaceRole").textContent=known?label:"";
    $("workspaceRole").classList.toggle("is-admin",admin);
    $("workspaceEdit").setAttribute("aria-label",isEnglish?"Edit profile":"프로필 수정");
    $("memberRole").textContent=known?label:"";
    renderMemberStatus(user);
    renderIdCard(user);
    routeWorkspace();
    $("memberName").textContent = user.name || t.welcome;
    $("memberEmail").textContent = user.email || "";
    $("memberAvatar").textContent = (user.name || user.email || "S").trim().charAt(0).toUpperCase();
    $("profileName").value = user.name || "";
    $("profileBio").value = user.bio || "";
    renderTopics(Array.isArray(user.interests) ? user.interests : []);
    loadWorkspace().catch(()=>{});
  }

  async function refreshSession() {
    const data = await request("/api/members/me", { method: "GET" });
    const user = data && data.user ? data.user : null;
    if (user) {
      let interests = [];
      try {
        const parsed = typeof user.interests === "string" ? JSON.parse(user.interests) : user.interests;
        if (Array.isArray(parsed)) interests = parsed;
      } catch (_) {}
      showMember(Object.assign({}, user, { interests: interests }));
      return true;
    }
    $("authPanel").hidden = false;
    $("memberPanel").hidden = true;
    currentUser = null;
    clearInterval(registrationTimer);registrationUnread=0;paintRegistrationAlerts();
    document.body.classList.remove("workspace-signed-in");
    return false;
  }

  $("loginMode").addEventListener("click", () => setMode("login"));
  $("signupMode").addEventListener("click", () => setMode("signup"));

  $("forgotPasswordButton").addEventListener("click", async () => {
    const email = $("emailInput").value.trim();
    if (!email) {
      message(t.forgotEmail, true);
      $("emailInput").focus();
      return;
    }
    $("forgotPasswordButton").disabled = true;
    try {
      await request("/api/auth/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({
          email: email,
          redirectTo: "https://www.sssrobotics.com/account/reset-password/" + (isEnglish ? "?lang=en" : "")
        })
      });
      message(t.forgotSent);
    } catch (error) {
      message(error.message || t.genericError, true);
    } finally {
      $("forgotPasswordButton").disabled = false;
    }
  });

  $("authForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = $("emailInput").value.trim();
    const password = $("passwordInput").value;
    const name = $("nameInput").value.trim();
    if (!email || !password || (mode === "signup" && !name)) {
      message(t.fields, true);
      return;
    }
    if (mode === "signup" && !$("consentCheckbox").checked) {
      message(t.consentRequired, true);
      $("consentCheckbox").focus();
      return;
    }

    $("submitButton").disabled = true;
    message(isEnglish ? "Processing..." : "처리 중입니다.");
    try {
      const endpoint = mode === "signup" ? "/api/auth/sign-up/email" : "/api/auth/sign-in/email";
      const body = mode === "signup"
        ? {
          name: name,
          email: email,
          password: password,
          locale: isEnglish ? "en" : "ko",
          callbackURL: isEnglish ? "https://www.sssrobotics.com/account/?lang=en" : "https://www.sssrobotics.com/account/"
        }
        : { email: email, password: password, rememberMe: true };
      await request(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(body)
      });
      if (mode === "signup") rememberConsent();
      const authenticated = await refreshSession();
      message(authenticated ? (mode === "signup" ? t.signupSuccess : t.loginSuccess) : t.signupSuccess);
    } catch (error) {
      message(error.message || t.genericError, true);
    } finally {
      $("submitButton").disabled = false;
    }
  });

  $("googleButton").addEventListener("click", async () => {
    $("googleButton").disabled = true;
    message(isEnglish?"Connecting to Google…":"Google 계정에 연결하고 있습니다…");
    try {
      const data = await request("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ provider: "google", callbackURL: isEnglish ? "/account/?lang=en" : "/account/" })
      });
      if (!data.url) throw new Error(t.googleNotReady);
      rememberConsent();
      location.assign(data.url);
    } catch (error) {
      message(error.message || t.googleNotReady, true);
      $("googleButton").disabled = false;
    }
  });

  $("profileForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!currentUser) return;
    const interests = Array.from($("interestOptions").querySelectorAll("input:checked")).map((input) => input.value);
    try {
      await request("/api/members/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({
          name: $("profileName").value.trim(),
          bio: $("profileBio").value.trim(),
          interests: interests,
          locale: isEnglish ? "en" : "ko"
        })
      });
      const user = Object.assign({}, currentUser, {
        name: $("profileName").value.trim(),
        bio: $("profileBio").value.trim(),
        interests: interests
      });
      showMember(user);
      message(t.profileSaved);
    } catch (error) {
      message(error.message || t.genericError, true);
    }
  });

  $("withdrawTitle").textContent=isEnglish?"Delete account":"회원 탈퇴";
  $("withdrawDescription").textContent=isEnglish?"Your account, posts, comments and bookmarks will be deleted permanently. Comments on your deleted posts will also be removed.":"계정, 작성한 게시글과 댓글, 북마크가 영구 삭제됩니다. 삭제되는 게시글에 달린 댓글도 함께 삭제됩니다.";
  $("withdrawButton").textContent=isEnglish?"Delete my account":"탈퇴하기";
  $("withdrawButton").addEventListener("click",async()=>{
    if(!currentUser||["admin","administrator"].includes(String(currentUser.role||"").toLowerCase()))return;
    const word=isEnglish?"DELETE":"탈퇴";
    const answer=prompt(isEnglish?"This action cannot be undone. Type DELETE to confirm.":"탈퇴하면 복구할 수 없습니다. 계속하려면 '탈퇴'를 입력해 주세요.");
    if(answer!==word)return;
    const button=$("withdrawButton");button.disabled=true;
    try{
      const data=await request("/api/auth/delete-user",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({})});
      if(data.success!==true)throw new Error(isEnglish?"Account deletion could not be confirmed.":"계정 삭제를 확인하지 못했습니다.");
      currentUser=null;clearInterval(registrationTimer);registrationUnread=0;
      const next=new URL(isEnglish?"/account/?lang=en":"/account/",location.origin);next.searchParams.set("withdrawn","1");location.replace(next.href);
    }catch(error){message(isEnglish?"Could not delete your account. Please sign in again if your session is older than 10 minutes, then retry.":"탈퇴하지 못했습니다. 로그인한 지 10분이 지났다면 다시 로그인한 후 시도해 주세요.",true);button.disabled=false;}
  });

  $("signoutButton").addEventListener("click", async () => {
    try {
      await request("/api/auth/sign-out", { method: "POST" });
      $("authPanel").hidden = false;
      $("memberPanel").hidden = true;
      currentUser = null;
    clearInterval(registrationTimer);registrationUnread=0;paintRegistrationAlerts();
    document.body.classList.remove("workspace-signed-in");
      setMode("login");
      message(t.logoutSuccess);
      const navAccount = document.querySelector("[data-member-auth-link]");
      if (navAccount) navAccount.textContent = isEnglish ? "SIGN IN" : "로그인";
    } catch (error) {
      message(error.message || t.genericError, true);
    }
  });

  async function initialize() {
    setMode("login");
    $("authConfigNote").textContent=isEnglish?"Checking your session…":"로그인 상태를 확인하고 있습니다…";
    try {if(await refreshSession()){$("authConfigNote").textContent="";return;}} catch(error){message(error.message,true);}
    try {
      const config = await request("/api/members/config", { method: "GET" });
      const emailEnabled = Boolean(config.emailPasswordEnabled);
      const googleEnabled = Boolean(config.googleEnabled);
      $("magicForm").hidden = true;
      $("emailToggle").disabled=!config.magicLinkEnabled;
      $("emailNote").hidden=!!config.magicLinkEnabled;
      $("emailNote").textContent=isEnglish?"Email sign-in is coming soon.":"이메일 인증은 준비 중입니다.";
      $("legacyDetails").hidden = !emailEnabled;
      $("googleButton").hidden = !googleEnabled;

      $("googleButton").disabled = !googleEnabled;
      $("loginMode").disabled = false;
      $("signupMode").disabled = false;
      $("emailInput").disabled = !emailEnabled;
      $("passwordInput").disabled = !emailEnabled;
      $("nameInput").disabled = !emailEnabled;
      $("submitButton").disabled = !emailEnabled;
      $("forgotPasswordButton").hidden = mode==="signup"||!emailEnabled;

      const note = $("authConfigNote");
      if (!emailEnabled && !googleEnabled && !config.magicLinkEnabled) {
        note.textContent = t.bothUnavailable;
      } else {
        note.textContent = "";
      }
    } catch (error) {
      $("googleButton").disabled = true;
      $("loginMode").disabled = false;
      $("signupMode").disabled = false;
      $("emailToggle").disabled=true;
      $("emailInput").disabled = true;
      $("passwordInput").disabled = true;
      $("nameInput").disabled = true;
      $("submitButton").disabled = true;
      $("forgotPasswordButton").hidden = true;
      $("authConfigNote").textContent = error.message || t.authNotReady;
      const retry=document.createElement("button");retry.type="button";retry.className="account-submit";retry.textContent=isEnglish?"Retry connection":"다시 연결";retry.onclick=()=>{retry.remove();initialize();};$("authConfigNote").append(" ",retry);
    }


  }

  initialize().finally(()=>{if(new URLSearchParams(location.search).get("withdrawn")==="1"&&!currentUser){message(isEnglish?"Your account has been deleted.":"회원 탈퇴가 완료되었습니다.");const next=new URL(location.href);next.searchParams.delete("withdrawn");history.replaceState(history.state,"",next);}
if(new URLSearchParams(location.search).get("session")==="ended"&&!currentUser){message(isEnglish?"Your session has ended. Please sign in again.":"로그인 세션이 종료되었습니다. 다시 로그인해 주세요.",true);const url=new URL(location.href);url.searchParams.delete("session");history.replaceState(history.state,"",url);}});
})();
