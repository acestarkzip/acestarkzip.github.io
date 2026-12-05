(() => {
  "use strict";
  const nav = document.querySelector(".primary-nav");


  const isMemberPage = /^\/(account|community)(\/|$)/.test(location.pathname);
  const isEnglish = isMemberPage ? new URLSearchParams(location.search).get("lang") === "en" : /^\/en(\/|$)/.test(location.pathname);
  const languageSwitch = nav?.querySelector(".language-switch");

  if (nav && !nav.querySelector("[data-community-link]")) {
    const community = document.createElement("a");
    community.href = isEnglish ? "/community/?lang=en" : "/community/";
    community.dataset.communityLink = "true";
    community.textContent = isEnglish ? "COMMUNITY" : "커뮤니티";
    nav.insertBefore(community, languageSwitch || null);
  }

  let accountLink = nav?.querySelector("[data-member-auth-link]");
  if (nav && !accountLink) {
    accountLink = document.createElement("a");
    accountLink.href = isEnglish ? "/account/?lang=en" : "/account/";
    accountLink.className = "member-auth-nav-link";
    accountLink.dataset.memberAuthLink = "true";
    accountLink.textContent = isEnglish ? "SIGN IN" : "로그인";
    nav.insertBefore(accountLink, languageSwitch || null);
  }


  const tr=(ko,en)=>isEnglish?en:ko;
  const accountURL=isEnglish?"/account/?lang=en":"/account/";
  let dialog, trigger, authenticated=false, mode="login", config=null, busy=false;
  const api=async(path,body)=>{
    const response=await fetch(path,{credentials:"same-origin",cache:"no-store",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
    if(!response.ok)throw new Error(tr("요청을 처리하지 못했습니다. 다시 시도해 주세요.","Unable to complete the request. Please try again."));
    return response.json();
  };
  if(nav&&accountLink){
    accountLink.dataset.authMode="login";
    const communityLink = nav.querySelector("[data-community-link]");
    nav.prepend(accountLink);
    if (communityLink) accountLink.after(communityLink);
  }
  if(nav && document.body.matches(".member-account-page, .member-community-page")){
    const home=isEnglish?"/en/":"/";
    const labels={about:["소개","ABOUT"],domains:["연구분야","DOMAINS"],projects:["프로젝트","PROJECTS"],archive:["아카이브","ARCHIVE"],contact:["문의","CONTACT"]};
    nav.querySelectorAll("[data-member-section]").forEach(a=>{
      const key=a.dataset.memberSection;
      a.href=home+"#"+(key==="archive"?(isEnglish?"library":"blog"):key);
      a.textContent=labels[key][isEnglish?1:0];
    });
    const brand=document.querySelector(".header-brand");
    brand.href=home;
    brand.querySelector(".brand-name").textContent=tr("S급 로봇 연구소","SSS ROBOTICS");
    brand.querySelector(".brand-tagline").textContent=tr("로봇과 인간이 공존할 미래를 준비합니다.","Preparing a future where humans and robots coexist.");
    accountLink.href=accountURL;
    accountLink.textContent=tr("로그인","SIGN IN");
    const community=nav.querySelector("[data-community-link]");
    community.href=isEnglish?"/community/?lang=en":"/community/";
    community.textContent=tr("커뮤니티","COMMUNITY");
    languageSwitch.textContent=tr("ENGLISH","한국어");
    languageSwitch.lang=tr("en","ko");
    const accountPage=document.body.matches(".member-account-page");
    nav.querySelectorAll("[data-member-section]").forEach(a=>a.remove());
    const entries=accountPage?
      [["#memberDashboard","대시보드","Dashboard"],["#memberPosts","내 게시글","My posts"],["#memberComments","내 댓글","My comments"],["#memberNotifications","알림","Notifications"],["#memberBookmarks","북마크","Bookmarks"],["#profileForm","프로필","Profile"],["#signoutButton","계정 설정","Settings"]]:
      [["#feedTitle","전체 게시글","All posts"],["#popular","인기 토론","Popular discussions"],["#qa","기술 Q&A","Technical Q&A"],["#showcase","프로젝트 공유","Showcase"],["#composer","글쓰기","Write"]];
    entries.push([home,"홈페이지","Home"]);
    entries.forEach(([href,ko,en])=>{const a=document.createElement("a");a.href=href;a.textContent=tr(ko,en);nav.insertBefore(a,languageSwitch);});
    const toggle=document.querySelector(".menu-toggle");
    const setOpen=open=>{nav.classList.toggle("is-open",open);toggle.setAttribute("aria-expanded",String(open));toggle.setAttribute("aria-label",open?tr("메뉴 닫기","Close menu"):tr("메뉴 열기","Open menu"));};
    setOpen(false);
    toggle.addEventListener("click",()=>setOpen(!nav.classList.contains("is-open")));
    nav.addEventListener("click",e=>{if(e.target.closest("a"))setOpen(false);});
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&nav.classList.contains("is-open")){setOpen(false);toggle.focus();}});
    document.addEventListener("click",e=>{if(!e.target.closest(".site-header"))setOpen(false);});
  }
  // Responsive header: preserve mobile participation order, prioritize research on desktop.
  if (nav && accountLink) {
    const community = nav.querySelector("[data-community-link]");
    const labels = {ABOUT:"소개",INTRO:"소개",DOMAINS:"연구분야",PROJECTS:"프로젝트",ARCHIVE:"아카이브",CONTACT:"문의",COMMUNITY:"커뮤니티",LOGIN:"로그인","SIGN IN":"로그인","MY ACCOUNT":"내 계정",DASHBOARD:"대시보드","MY POSTS":"내 게시글","MY COMMENTS":"내 댓글",BOOKMARKS:"북마크",NOTIFICATIONS:"알림",PROFILE:"프로필",SETTINGS:"계정 설정",HOME:"홈페이지","ALL POSTS":"전체 게시글","POPULAR DISCUSSIONS":"인기 토론","TECHNICAL Q&A":"기술 Q&A",SHOWCASE:"프로젝트 공유",WRITE:"글쓰기"};
    if (!isEnglish) nav.querySelectorAll("a").forEach(a => {
      const label = a.textContent.trim().toUpperCase();
      if (labels[label]) a.textContent = labels[label];
    });
    if (isEnglish) accountLink.textContent = "LOGIN";
    if (languageSwitch) languageSwitch.textContent = isEnglish ? "한국어" : "ENGLISH";
    nav.classList.add("sss-unified-nav");
    const desktop = matchMedia("(min-width: 681px)");
    const layout = () => {
      if (desktop.matches) {
        if (community) nav.insertBefore(community, languageSwitch || null);
        nav.insertBefore(accountLink, languageSwitch || null);
      } else {
        nav.prepend(accountLink);
        if (community) accountLink.after(community);
      }
    };
    const style = document.createElement("style");
    style.textContent = `
      @media (min-width: 681px) {
        .site-header .header-inner { position: relative; }
        .site-header .primary-nav.sss-unified-nav { padding-top: 20px; gap: 3px; }
        html[lang] .site-header .primary-nav.sss-unified-nav > a:not(.language-switch) {
          font-family: "Pretendard Variable", Pretendard, Arial, sans-serif;
          font-size: 13px; font-weight: 600; letter-spacing: 0;
          line-height: 1.2; padding: 0 9px; min-height: 36px;
        }
        .site-header .primary-nav.sss-unified-nav > [data-community-link] {
          margin-left: 9px; position: relative;
        }
        .site-header .primary-nav.sss-unified-nav > [data-community-link]::before {
          content: ""; position: absolute; left: -7px; top: 9px; bottom: 9px;
          width: 1px; height: auto; background: rgba(190,210,180,.22);
        }
        @media (max-width: 1050px) {
          html[lang] .site-header .primary-nav.sss-unified-nav > a:not(.language-switch) {
            font-size: 11px; padding-inline: 6px;
          }
        }
        @media (min-width: 1051px) {
          html[lang^="ko"] .site-header .primary-nav.sss-unified-nav {
            gap: 8px !important;
          }
          html[lang^="ko"] .site-header .primary-nav.sss-unified-nav > a:not(.language-switch) {
            font-size: 15px !important;
            font-weight: 600;
            padding-inline: 13px !important;
          }
        }
        .site-header .primary-nav.sss-unified-nav .language-switch {
          position: absolute; top: 5px; right: 0; margin: 0;
          padding: 0 4px; min-height: 18px; border: 0;
          background: transparent; font-size: 10px; color: #a8b7aa;
        }
        .site-header .primary-nav.sss-unified-nav .language-switch::before {
          content: "◎"; position: static; width: auto; height: auto;
          background: none; margin-right: 5px;
        }
        .site-header .primary-nav.sss-unified-nav .language-switch::after { content: none; }
      }
    `;
    document.head.append(style);
    layout();
    desktop.addEventListener("change", layout);
  }

  if(languageSwitch){
    const mobile=matchMedia("(max-width: 680px)");
    const original=languageSwitch.getAttribute("href");
    const group=document.createElement("span");group.className="sss-language-pair";
    const current=document.createElement("a"),other=document.createElement("a");
    current.href=location.pathname+location.search+location.hash;current.textContent=tr("한국어","ENGLISH");current.setAttribute("aria-current","page");
    other.href=original;other.textContent=tr("ENGLISH","한국어");
    group.append(...(isEnglish?[other,current]:[current,other]));languageSwitch.after(group);
    const style=document.createElement("style");style.textContent=".sss-language-pair{display:none}@media(max-width:680px){.site-header .primary-nav .language-switch{display:none!important}.sss-language-pair{display:flex;justify-content:center;align-items:center;gap:12px;border-top:1px solid #304337;padding-top:10px}.site-header .primary-nav .sss-language-pair a{display:inline-flex!important;min-height:36px;padding:5px 10px!important;border:0!important;background:none!important}.sss-language-pair a::before,.sss-language-pair a::after{content:none!important}.sss-language-pair a[aria-current=page]{color:#78dc9a!important}}";document.head.append(style);
    current.addEventListener("click",e=>e.preventDefault());
  }
  // Own mobile menu toggling synchronously during the trusted click.
  if(nav && document.querySelector(".menu-toggle")){
    const toggle=document.querySelector(".menu-toggle");
    const marker="sssMobileMenuV2";
    const marked=()=>history.state?.[marker]===true;
    const visible=()=>getComputedStyle(toggle).display!=="none";
    const setOpen=open=>{
      nav.classList.toggle("is-open",open);
      toggle.setAttribute("aria-expanded",String(open));
      toggle.setAttribute("aria-label",open?tr("메뉴 닫기","Close menu"):tr("메뉴 열기","Open menu"));
    };
    let pending=false;
    function close(){
      setOpen(false);
      if(marked()&&!pending){pending=true;history.back();}
    }
    toggle.addEventListener("click",e=>{
      if(!visible())return;
      e.preventDefault();e.stopImmediatePropagation();
      if(pending)return;
      if(nav.classList.contains("is-open")){close();return;}
      if(!marked())history.pushState({...history.state,[marker]:true},"",location.href);
      setOpen(true);
    },true);
    window.addEventListener("popstate",()=>{
      pending=false;setOpen(marked()&&visible());
    });
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&nav.classList.contains("is-open")){close();toggle.focus();}},true);
    nav.addEventListener("click",e=>{
      if(!e.target.closest("a[href]")||!marked())return;
      const state={...history.state};delete state[marker];history.replaceState(state,"",location.href);setOpen(false);
    },true);
    new MutationObserver(()=>{if(!nav.classList.contains("is-open")&&marked()&&!pending)close();}).observe(nav,{attributes:true,attributeFilter:["class"]});
    // Dismiss the mobile menu on outside taps and intentional vertical swipes.
    const isOpen=()=>visible()&&nav.classList.contains("is-open");
    document.addEventListener("click",e=>{
      if(isOpen()&&!nav.contains(e.target)&&!toggle.contains(e.target)){
        e.preventDefault();e.stopImmediatePropagation();close();
      }
    },true);
    let gesture=null;
    document.addEventListener("touchstart",e=>{
      gesture=isOpen()&&e.touches.length===1?
        {x:e.touches[0].clientX,y:e.touches[0].clientY}:null;
    },{passive:true,capture:true});
    document.addEventListener("touchmove",e=>{
      if(!gesture||!isOpen()||e.touches.length!==1)return;
      const t=e.touches[0],dx=Math.abs(t.clientX-gesture.x),dy=Math.abs(t.clientY-gesture.y);
      if(dy>=24&&dy>dx){gesture=null;close();}
    },{passive:true,capture:true});
    const resetGesture=()=>{gesture=null;};
    document.addEventListener("touchend",resetGesture,{passive:true});
    document.addEventListener("touchcancel",resetGesture,{passive:true});
    window.addEventListener("resize",()=>{if(!visible()&&marked())close();});
    if(marked())setOpen(visible());
  }

  const session=api("/api/members/me").then(data=>{
    authenticated=!!data.authenticated;
    if(authenticated){if(accountLink)accountLink.textContent=tr("내 계정","MY ACCOUNT");}
  }).catch(()=>{});
  const googleIcon='<svg viewBox="0 0 48 48" width="19" height="19" aria-hidden="true"><path fill="#4285F4" d="M43 24c0-1.4-.1-2.8-.4-4H24v8h10.6a9 9 0 0 1-4 5.9v5.2h6.8C41 35.8 43 30.4 43 24Z"/><path fill="#34A853" d="M24 44c5.4 0 10-1.8 13.4-4.9l-6.8-5.2c-1.8 1.2-3.9 1.9-6.6 1.9-5.2 0-9.6-3.5-11.2-8.2h-7v5.4A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.8 27.6a12 12 0 0 1 0-7.2V15h-7a20 20 0 0 0 0 18Z"/><path fill="#EA4335" d="M24 12.2c3 0 5.5 1 7.6 3l5.9-5.9A19.4 19.4 0 0 0 24 4 20 20 0 0 0 6 15l7 5.4c1.6-4.7 6-8.2 11-8.2Z"/></svg>';
  const mailIcon='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg>';
  const q=s=>dialog.querySelector(s);
  const callback=()=>isEnglish?"/account/?lang=en":"/account/";
  function render(next){
    mode=next==="signup"?"signup":"login";
    q(".sss-title").textContent=mode==="signup"?tr("S급로봇연구소에 가입하기.","Join SSSRobotics."):tr("시작하기","Welcome back");
    q(".sss-description").textContent=mode==="signup"?tr("로보틱스 연구와 기술을 함께 나누세요.","Share your robotics research and experience."):tr("가입한 방법으로 로그인해 주세요.","Sign in using your preferred method.");
    q(".sss-switch-copy").textContent=mode==="signup"?tr("이미 계정이 있으신가요? ","Already have an account? "):tr("아직 계정이 없으신가요? ","New to SSSRobotics? ");
    q(".sss-switch").textContent=mode==="signup"?tr("로그인","Sign in"):tr("가입하기","Join");
    q(".sss-email-label").textContent=mode==="signup"?tr("이메일로 계속하기","Continue with email"):tr("이메일로 로그인하기","Sign in with email");
    q(".sss-magic").hidden=true;q(".sss-email-toggle").hidden=false;q(".sss-status").textContent="";
    q(".sss-legacy").hidden=mode!=="login"||!config?.emailPasswordEnabled;
    q(".sss-google").disabled=busy||!config?.googleEnabled;
    q(".sss-email-toggle").disabled=busy||!config?.magicLinkEnabled;
    q(".sss-email-note").hidden=!config||!!config.magicLinkEnabled;
  }
  function create(){
    const style=document.createElement("style");
    style.textContent=`
      dialog.sss-auth-dialog{box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(380px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;padding:0;border:1px solid #343434;border-radius:24px;background:#202020;color:#f5f5f5;box-shadow:0 24px 90px #0009;font:14px/1.55 system-ui,-apple-system,BlinkMacSystemFont,sans-serif;letter-spacing:normal;text-align:left}
      .sss-auth-dialog::backdrop{background:rgba(0,0,0,.72);backdrop-filter:blur(2px)}
      .sss-auth-dialog[open]{animation:sss-auth-in .18s ease-out}
      @keyframes sss-auth-in{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}
      @media(prefers-reduced-motion:reduce){.sss-auth-dialog[open]{animation:none}}
      .sss-auth-dialog [hidden]{display:none!important}
      .sss-auth-dialog .sss-body{padding:24px}
      .sss-auth-dialog .sss-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}
      .sss-auth-dialog .sss-logo{width:54px;height:54px;object-fit:contain;background:#292929;border-radius:16px;padding:5px;box-sizing:border-box}
      .sss-auth-dialog h2.sss-title{font-size:21px;font-weight:700;letter-spacing:-.045em;line-height:1.3;margin:0 0 7px;color:#f5f5f5}
      .sss-auth-dialog p{margin:0;color:#b8b8b8;font-size:13px;line-height:1.65}
      .sss-auth-dialog .sss-actions{display:grid;gap:9px;margin-top:22px}
      .sss-auth-dialog button,.sss-auth-dialog input{box-sizing:border-box;font:inherit;letter-spacing:normal}
      .sss-auth-dialog button{cursor:pointer}
      .sss-auth-dialog button:disabled{cursor:not-allowed;opacity:.55}
      .sss-auth-dialog .sss-close{display:grid;place-items:center;width:38px;height:38px;border:0;border-radius:50%;background:transparent;color:#bdbdbd}
      .sss-auth-dialog .sss-close:hover{background:#333}
      .sss-auth-dialog .sss-action{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:46px;border-radius:10px;font-size:14px;font-weight:600;line-height:1.3}
      .sss-auth-dialog .sss-google,.sss-auth-dialog .sss-send{background:#f4f4f4;color:#202124;border:1px solid #f4f4f4}
      .sss-auth-dialog .sss-google:enabled:hover,.sss-auth-dialog .sss-send:enabled:hover{background:#dedede}
      .sss-auth-dialog .sss-email-toggle{border:1px solid #606060;background:transparent;color:#e8e8e8}
      .sss-auth-dialog .sss-email-toggle:enabled:hover{background:#303030}
      .sss-auth-dialog .sss-magic label{display:block;color:#d4d4d4;font-size:12px}
      .sss-auth-dialog .sss-email{display:block;width:100%;min-height:46px;margin:6px 0 10px;padding:0 13px;background:#191919;color:#fff;border:1px solid #555;border-radius:10px}
      .sss-auth-dialog .sss-status:not(:empty),.sss-auth-dialog .sss-email-note{margin-top:10px;font-size:12px}
      .sss-auth-dialog .sss-status:empty{display:none}
      .sss-auth-dialog .sss-switch-row{text-align:center;margin-top:18px;font-size:12px}
      .sss-auth-dialog .sss-switch{border:0;background:none;color:#f2f2f2;text-decoration:underline;text-underline-offset:3px;padding:4px;font-size:12px}
      .sss-auth-dialog .sss-legal{border-top:1px solid #363636;padding:16px 24px 18px;text-align:center;font-size:11.5px;color:#a9a9a9;line-height:1.8}
      .sss-auth-dialog a{color:inherit;text-decoration:underline;text-underline-offset:3px}
      .sss-auth-dialog a::before,.sss-auth-dialog a::after{content:none!important;display:none!important}
      .sss-auth-dialog .sss-legacy{display:block;text-align:center;margin-top:10px;color:#bdbdbd;font-size:12px}
      .sss-auth-dialog :focus-visible{outline:2px solid #a3e635;outline-offset:3px}
    `;
    document.head.append(style);
    dialog=document.createElement("dialog");dialog.className="sss-auth-dialog";dialog.setAttribute("aria-labelledby","sss-auth-title");
    dialog.innerHTML='<div class="sss-body"><div class="sss-top"><img class="sss-logo" src="/images/optimized/sss-robotics-logo-96.webp" alt="" width="54" height="54"><button class="sss-close" type="button" aria-label="'+tr("닫기","Close")+'"><svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="1.7" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><h2 id="sss-auth-title" class="sss-title"></h2><p class="sss-description"></p><div class="sss-actions"><button type="button" class="sss-action sss-google" disabled>'+googleIcon+tr("Google 계정으로 계속하기","Continue with Google")+'</button><button type="button" class="sss-action sss-email-toggle" disabled>'+mailIcon+'<span class="sss-email-label"></span></button><form class="sss-magic" hidden><label>'+tr("이메일","Email")+'<input class="sss-email" type="email" autocomplete="email" maxlength="254" required placeholder="name@example.com"></label><button class="sss-action sss-send" type="submit">'+tr("인증 링크 받기","Send sign-in link")+'</button></form></div><p class="sss-email-note" hidden>'+tr("이메일 인증은 준비 중입니다.","Email sign-in is coming soon.")+'</p><p class="sss-status" role="status" aria-live="polite"></p><p class="sss-switch-row"><span class="sss-switch-copy"></span><button type="button" class="sss-switch"></button></p><a class="sss-legacy" hidden href="'+accountURL+'">'+tr("기존 비밀번호로 로그인","Use an existing password")+'</a></div><p class="sss-legal">'+(isEnglish?'By continuing, you agree to the SSSRobotics <a href="/en/terms/" target="_blank" rel="noopener">Terms of Use</a> and <a href="/en/privacy/" target="_blank" rel="noopener">Privacy Policy</a>.':'계속 진행하면 S급로봇연구소의 <a href="/terms/" target="_blank" rel="noopener">이용약관</a>과 <a href="/privacy/" target="_blank" rel="noopener">개인정보처리방침</a>에 동의하게 됩니다.')+'</p>';
    document.body.append(dialog);
    q(".sss-close").onclick=()=>dialog.close();
    dialog.addEventListener("click",e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
    dialog.addEventListener("close",()=>trigger?.focus());
    q(".sss-switch").onclick=()=>{if(!busy)render(mode==="signup"?"login":"signup");};
    q(".sss-email-toggle").onclick=()=>{q(".sss-email-toggle").hidden=true;q(".sss-magic").hidden=false;q(".sss-email").focus();};
    q(".sss-google").onclick=async()=>{busy=true;q(".sss-google").disabled=true;q(".sss-email-toggle").disabled=true;try{const data=await api("/api/auth/sign-in/social",{provider:"google",callbackURL:callback()});if(!data.url)throw new Error(tr("인증 주소를 확인할 수 없습니다.","Sign-in URL unavailable."));location.assign(data.url);}catch(e){busy=false;render(mode);q(".sss-status").textContent=e.message;}};
    q(".sss-magic").onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;const b=q(".sss-send");b.disabled=true;q(".sss-google").disabled=true;try{await api("/api/auth/sign-in/magic-link",{email:q(".sss-email").value.trim(),callbackURL:callback()});q(".sss-status").textContent=tr("이메일로 전송된 인증 링크를 확인해 주세요.","Check your inbox for a sign-in link.");}catch(e){q(".sss-status").textContent=e.message;}finally{busy=false;b.disabled=false;q(".sss-google").disabled=!config?.googleEnabled;}};
  }
  async function openModal(next="login"){
    if(dialog?.open)return;
    trigger=document.activeElement;
    if(!dialog)create();
    config=null;render(next);dialog.showModal();
    try{config=await api("/api/members/config");render(mode);if(!config.googleEnabled&&!config.magicLinkEnabled&&!config.emailPasswordEnabled)q(".sss-status").textContent=tr("인증 서비스 준비 중입니다.","Sign-in is not configured yet.");}catch(e){q(".sss-status").textContent=e.message;}
  }
  window.sssOpenMemberLogin=openModal;
  document.addEventListener("click",async e=>{
    const a=e.target.closest?.("a[href]");
    if(!a||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.closest(".sss-auth-dialog")||location.pathname.startsWith("/account/"))return;
    const u=new URL(a.href,location.href);
    if(u.origin!==location.origin||u.pathname!=="/account/")return;
    e.preventDefault();await session;
    if(authenticated){location.assign(u.href);return;}
    openModal(a.dataset.authMode==="signup"||a.id==="joinLink"?"signup":"login");
  });
})();

/* Shared homepage card carousel (KO / EN). */
(()=>{
  const init=()=>{
    const grids=document.querySelectorAll("#domains .focus-grid, #domains .en-domain-grid, #projects .project-grid");
    if(!grids.length)return;
    const en=document.documentElement.lang.startsWith("en");
    const style=document.createElement("style");
    style.textContent=`
      .sss-card-controls{display:flex;align-items:center;justify-content:center;gap:12px;margin:12px 0 18px;color:#a8b7aa;font-size:12px}
      .sss-card-count{min-width:82px;text-align:center;font-variant-numeric:tabular-nums;font-size:14px;letter-spacing:.06em;color:#c6ef83}
      .sss-card-hint{text-align:center;color:#a8b7aa;font-size:11px;margin:-8px 0 16px}
      .sss-card-controls button{display:grid;place-items:center;width:42px;height:42px;border:1px solid #526b38;border-radius:9px;background:#111a13;color:#c6ef83;font-size:24px;cursor:pointer}
      .sss-card-controls button:disabled{opacity:.32;cursor:default}
      .sss-card-controls button:focus-visible{outline:2px solid #a4e44c;outline-offset:2px}
      #domains .sss-card-track,#projects .sss-card-track{display:grid!important;grid-template-columns:none!important;grid-auto-flow:column;grid-auto-columns:calc((100% - 48px)/3);gap:14px!important;overflow-x:auto;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:thin;scrollbar-color:#526b38 transparent;margin-top:22px!important;padding-bottom:12px;cursor:grab;min-width:0}
      .sss-card-track>article{scroll-snap-align:start;min-width:0;max-width:none!important;margin:0!important}
      .sss-card-track.sss-dragging{scroll-snap-type:none!important;cursor:grabbing!important;user-select:none}
      @media(max-width:1000px){#domains .sss-card-track,#projects .sss-card-track{grid-auto-columns:calc((100% - 38px)/2)}}
      @media(max-width:680px){#domains .sss-card-track,#projects .sss-card-track{grid-auto-columns:85%;gap:12px!important}.sss-card-controls{margin-top:14px}}
    `;
    document.head.append(style);
    grids.forEach((grid,i)=>{
      if(grid.classList.contains("sss-card-track")||grid.children.length<2)return;
      grid.classList.add("sss-card-track");grid.id=grid.id||"sss-card-track-"+i;
      grid.tabIndex=0;grid.setAttribute("aria-label",en?"Scrollable cards":"가로 스크롤 카드");
      const controls=document.createElement("div");controls.className="sss-card-controls";
      const hint=document.createElement("span");hint.textContent=en?"Swipe or drag":"좌우로 넘기기";hint.className="sss-card-hint";
      const prev=document.createElement("button"),next=document.createElement("button");
      [[prev,"‹",en?"Previous card":"이전 카드"],[next,"›",en?"Next card":"다음 카드"]].forEach(([b,t,l])=>{b.type="button";b.textContent=t;b.setAttribute("aria-label",l);b.setAttribute("aria-controls",grid.id);});
      const count=document.createElement("span");count.className="sss-card-count";count.setAttribute("aria-live","polite");
      controls.append(prev,count,next);grid.after(controls,hint);
      const sync=()=>{
        const cards=Array.from(grid.children),left=grid.scrollLeft,max=grid.scrollWidth-grid.clientWidth;
        prev.disabled=left<=2;next.disabled=left>=max-2;
        const origin=cards[0].offsetLeft;
        let index=0;
        cards.forEach((card,i)=>{if(Math.abs(card.offsetLeft-origin-left)<Math.abs(cards[index].offsetLeft-origin-left))index=i;});
        const last=next.disabled?cards.length:Math.max(index+1,...cards.map((card,i)=>card.offsetLeft-origin+card.offsetWidth<=left+grid.clientWidth+2?i+1:0));
        const pad=n=>String(n).padStart(2,"0");
        const value=(last>index+1?pad(index+1)+"–"+pad(last):pad(index+1))+" / "+pad(cards.length);
        if(count.textContent!==value)count.textContent=value;
      };
      const step=dir=>{const a=grid.children[0],b=grid.children[1];grid.scrollBy({left:dir*Math.abs(b.offsetLeft-a.offsetLeft),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});};
      prev.onclick=()=>step(-1);next.onclick=()=>step(1);
      grid.addEventListener("scroll",sync,{passive:true});new ResizeObserver(sync).observe(grid);sync();
      let drag=null,suppress=false;
      grid.addEventListener("dragstart",e=>e.preventDefault());
      grid.addEventListener("pointerdown",e=>{if(e.pointerType!=="mouse"||e.button!==0)return;suppress=false;drag={x:e.clientX,left:grid.scrollLeft,id:e.pointerId};});
      grid.addEventListener("pointermove",e=>{if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x;if(Math.abs(dx)>6&&!suppress){suppress=true;grid.classList.add("sss-dragging");grid.setPointerCapture(e.pointerId);}if(suppress){e.preventDefault();grid.scrollLeft=drag.left-dx;}});
      const end=()=>{if(!drag)return;drag=null;grid.classList.remove("sss-dragging");};
      window.addEventListener("pointerup",end);window.addEventListener("pointercancel",end);
      grid.addEventListener("click",e=>{if(suppress){e.preventDefault();e.stopImmediatePropagation();suppress=false;}},true);
    });
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();

/* Desktop-only archive preview and account-aligned language control. */
(()=>{
  const init=()=>{
    const en=document.documentElement.lang.startsWith("en");
    const desktop=matchMedia("(min-width:681px)");
    const style=document.createElement("style");
    style.textContent=`
      .sss-desktop-archive-controls{display:none}
      @media(min-width:681px){
        .site-header .primary-nav.sss-unified-nav{position:relative;padding-top:34px}
        .site-header .primary-nav.sss-unified-nav .language-switch{display:none!important}
        .site-header .primary-nav.sss-unified-nav .sss-language-pair{display:flex;position:absolute;top:0;left:var(--sss-language-center,90%);transform:translateX(-50%);align-items:center;gap:7px;white-space:nowrap}
        .site-header .primary-nav.sss-unified-nav .sss-language-pair a{font-size:13px;min-height:28px;padding:0 4px;border:0;background:none}
        .sss-language-pair a[aria-current=page]{color:#a4e44c!important}
        .sss-language-pair a+a{border-left:1px solid #526b38!important;border-radius:0!important}
        #blog .blog-discovery{display:none}
        .sss-desktop-archive-track{display:grid!important;grid-template-columns:none!important;grid-auto-flow:column;grid-auto-columns:100%;gap:16px!important;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:thin;scrollbar-color:#526b38 transparent;padding-bottom:12px;min-width:0}
        .sss-desktop-archive-track .home-static-fallback{display:contents}
        .sss-desktop-archive-track a.post-item,.sss-desktop-archive-track a.en-article-card{display:flex!important;flex-direction:column;align-items:flex-start;justify-content:center;gap:14px;min-width:0;min-height:230px;padding:28px!important;margin:0!important;border:1px solid #394831;border-radius:10px;background:#151c13;scroll-snap-align:start;position:relative}
        .sss-desktop-archive-track .post-title{font-size:clamp(20px,2vw,30px);white-space:normal}
        .sss-desktop-archive-track .post-arrow{position:absolute;right:24px;top:24px}
        .sss-desktop-archive-track .post-memo{white-space:normal}
        .sss-desktop-archive-track .post-number{display:none}
        .sss-desktop-archive-controls{display:flex;flex-direction:column;align-items:center;gap:8px;margin:16px 0 24px}
        .sss-desktop-archive-controls .sss-card-controls{margin:0}
        .sss-desktop-archive-controls .sss-card-hint,.sss-card-hint{font-size:15px;color:#c6ef83;margin:0 0 12px;text-align:center}
        .sss-desktop-archive-controls .sss-card-count{font-size:18px}
        .sss-desktop-archive-dots{display:flex;gap:8px}
        .sss-desktop-archive-dots button{width:10px;height:10px;border:0;border-radius:10px;background:#526b38;cursor:pointer;padding:0}
        .sss-desktop-archive-dots button[aria-current=true]{width:25px;background:#a4e44c}
      }
    `;
    document.head.append(style);
    const nav=document.querySelector(".sss-unified-nav");
    const account=nav?.querySelector("[data-member-auth-link]");
    if(nav&&account){
      const align=()=>{if(desktop.matches)nav.style.setProperty("--sss-language-center",(account.getBoundingClientRect().left-nav.getBoundingClientRect().left+account.offsetWidth/2)+"px");};
      new ResizeObserver(align).observe(nav);new ResizeObserver(align).observe(account);desktop.addEventListener("change",align);align();
    }
    const grid=document.querySelector("#blog #post-list, #library .en-library-grid");
    if(!grid)return;
    grid.classList.add("sss-desktop-archive-track");
    grid.id=grid.id||"sss-home-archive-track";
    const controls=document.createElement("div");controls.className="sss-desktop-archive-controls";
    const hint=document.createElement("div");hint.className="sss-card-hint";hint.textContent=en?"Browse cards":"좌우로 넘기기";
    const row=document.createElement("div");row.className="sss-card-controls";
    const count=document.createElement("span");count.className="sss-card-count";count.setAttribute("aria-live","polite");
    const prev=document.createElement("button"),next=document.createElement("button");
    for(const [b,t,l] of [[prev,"‹",en?"Previous card":"이전 카드"],[next,"›",en?"Next card":"다음 카드"]]){b.type="button";b.textContent=t;b.setAttribute("aria-label",l);b.setAttribute("aria-controls",grid.id);}
    const dots=document.createElement("div");dots.className="sss-desktop-archive-dots";
    row.append(prev,count,next);controls.append(hint,row,dots);grid.after(controls);
    const cards=()=>Array.from(grid.querySelectorAll("a.post-item,a.en-article-card")).slice(0,5);
    const pos=card=>card.getBoundingClientRect().left-grid.getBoundingClientRect().left+grid.scrollLeft;
    let index=0;
    const go=i=>{const a=cards();if(!desktop.matches||!a.length)return;grid.scrollTo({left:pos(a[Math.max(0,Math.min(i,a.length-1))]),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});};
    const sync=()=>{
      if(!desktop.matches)return;
      const a=cards();controls.style.display=a.length?"":"none";if(!a.length)return;
      index=a.reduce((best,c,i)=>Math.abs(pos(c)-grid.scrollLeft)<Math.abs(pos(a[best])-grid.scrollLeft)?i:best,0);
      const pad=n=>String(n).padStart(2,"0");count.textContent=pad(index+1)+" / "+pad(a.length);
      prev.disabled=index===0;next.disabled=index===a.length-1;
      if(dots.children.length!==a.length){dots.replaceChildren();a.forEach((_,i)=>{const b=document.createElement("button");b.type="button";b.setAttribute("aria-label",(en?"Card ":"카드 ")+(i+1));b.onclick=()=>go(i);dots.append(b);});}
      Array.from(dots.children).forEach((b,i)=>b.setAttribute("aria-current",String(i===index)));
    };
    prev.onclick=()=>go(index-1);next.onclick=()=>go(index+1);
    grid.addEventListener("scroll",sync,{passive:true});new ResizeObserver(sync).observe(grid);
    new MutationObserver(sync).observe(grid,{childList:true,subtree:true});desktop.addEventListener("change",()=>{if(!desktop.matches){controls.style.display="";grid.scrollLeft=0;}else sync();});sync();
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();


/* Desktop homepage presentation; keep generated archive markup and mobile intact. */
(()=>{
 const init=()=>{
 const desktop=matchMedia("(min-width:681px)"),en=document.documentElement.lang.startsWith("en");
 const style=document.createElement("style");style.textContent=`
 @media(min-width:681px){
 .sss-home-footer{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;margin:16px 0 24px}
 .sss-home-footer .sss-card-controls{margin:0}
 .sss-home-footer .sss-card-hint{display:block;margin:0 0 10px;font-size:15px;color:#c6ef83}
 .sss-home-footer .sss-card-count{font-size:18px}
 .sss-home-footer .sss-desktop-archive-controls{margin:0;grid-column:2;display:flex}
 .sss-home-footer .sss-home-detail{grid-column:3;justify-self:end;color:#c6ef83;white-space:nowrap;font-size:13px;text-decoration:none}
 .sss-home-footer .sss-desktop-archive-dots{justify-content:center;margin-top:8px}
 .sss-home-footer .sss-desktop-archive-dots button{width:10px;height:10px;border:0;border-radius:10px;background:#526b38;padding:0;cursor:pointer}
 .sss-home-footer .sss-desktop-archive-dots button[aria-current=true]{width:25px;background:#a4e44c}
 #domains .sss-card-track,#projects .sss-card-track,.sss-desktop-archive-track{grid-auto-columns:calc((100% - 32px)/3)!important;gap:16px!important;scrollbar-width:none;padding-right:0;box-sizing:border-box}
 #domains .sss-card-track::after,#projects .sss-card-track::after,.sss-desktop-archive-track::after{content:'';grid-column:span 2;pointer-events:none}
 .sss-desktop-archive-track a.post-item,.sss-desktop-archive-track a.en-article-card{padding:0 0 20px!important;gap:12px;justify-content:flex-start;border-radius:0;min-height:400px;background:#101710;overflow:hidden}
 .sss-desktop-archive-track .sss-archive-visual{display:block;width:100%;aspect-ratio:2.15;object-fit:cover;margin:0}
 .sss-desktop-archive-track a.post-item>*:not(.sss-archive-visual),.sss-desktop-archive-track a.en-article-card>*:not(.sss-archive-visual){margin-left:20px!important;margin-right:20px!important;max-width:calc(100% - 40px)}
 .sss-desktop-archive-track .post-title,.sss-desktop-archive-track h3{font-size:clamp(17px,1.6vw,24px);line-height:1.25;white-space:normal}
 .sss-desktop-archive-track .post-memo,.sss-desktop-archive-track p{white-space:normal;line-height:1.6}
 .sss-desktop-archive-track .post-tags{order:10;margin-top:auto!important}
 .sss-desktop-archive-track .post-arrow{display:none}
 .sss-desktop-archive-track .post-number{display:none}
 .sss-home-original-detail{display:none!important}
 }
 @media(max-width:680px){.sss-home-footer{display:none!important}.sss-archive-visual{display:none!important}}
 `;document.head.append(style);
 const grids=document.querySelectorAll("#domains .sss-card-track,#projects .sss-card-track,.sss-desktop-archive-track");
 grids.forEach(grid=>{
 const section=grid.closest("section"),archive=grid.classList.contains("sss-desktop-archive-track");
 const original=archive?section.querySelector(".archive-cta"):section.querySelector(".project-section-footer .text-link");
 const footer=document.createElement("div");footer.className="sss-home-footer";
 const center=document.createElement("div");center.style.gridColumn="2";
 const hint=document.createElement("div");hint.className="sss-card-hint";hint.textContent=en?"Swipe or drag":"좌우로 넘기기";
 const row=document.createElement("div");row.className="sss-card-controls";
 const prev=document.createElement("button"),next=document.createElement("button"),count=document.createElement("span");count.className="sss-card-count";
 for(const [b,t,l] of [[prev,"‹",en?"Previous":"이전"],[next,"›",en?"Next":"다음"]]){b.type="button";b.textContent=t;b.setAttribute("aria-label",l);b.setAttribute("aria-controls",grid.id);}
 const dots=document.createElement("div");dots.className="sss-desktop-archive-dots";row.append(prev,count,next);center.append(hint,row,dots);footer.append(center);
 if(original){const link=document.createElement("a");link.className="sss-home-detail";link.href=original.href;link.textContent=archive?"VIEW ALL ARCHIVE ↗":en?"VIEW DETAILS ↗":"상세 보기 ↗";footer.append(link);original.classList.add("sss-home-original-detail");}
 const old=grid.nextElementSibling; if(old?.matches(".sss-card-controls,.sss-desktop-archive-controls")){old.classList.add("sss-home-original-detail");if(old.nextElementSibling?.classList.contains("sss-card-hint"))old.nextElementSibling.classList.add("sss-home-original-detail");}
 grid.after(footer); if(desktop.matches){grid.style.setProperty('--sss-tail','1');}
 const cards=()=>archive?Array.from(grid.querySelectorAll("a.post-item,a.en-article-card")).slice(0,5):Array.from(grid.children);
 const position=c=>c.getBoundingClientRect().left-grid.getBoundingClientRect().left+grid.scrollLeft;
 let index=0;
 const go=i=>{const a=cards();if(a.length)grid.scrollTo({left:position(a[Math.max(0,Math.min(i,a.length-1))]),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});};
 const sync=()=>{if(!desktop.matches)return;const a=cards();if(!a.length)return;
 if(archive)a.forEach(c=>{if(c.querySelector(".sss-archive-visual"))return;const img=document.createElement("img");img.className="sss-archive-visual";img.alt="";img.loading="lazy";const t=c.textContent.toLowerCase();img.src=/openusd|\busd\b/.test(t)?"/images/domain-openusd.webp":/ros|sensor|센서|segmentation|분할/.test(t)?"/images/domain-robot-software.webp":/physical|synthetic|합성/.test(t)?"/images/domain-physical-ai.webp":"/images/domain-simulation.webp";c.prepend(img);});
 index=a.reduce((best,c,i)=>Math.abs(position(c)-grid.scrollLeft)<Math.abs(position(a[best])-grid.scrollLeft)?i:best,0);
 const value=String(index+1).padStart(2,"0")+" / "+String(a.length).padStart(2,"0");if(count.textContent!==value)count.textContent=value;
 prev.disabled=index===0;next.disabled=index===a.length-1;
 if(dots.children.length!==a.length){dots.replaceChildren();a.forEach((_,i)=>{const b=document.createElement("button");b.type="button";b.setAttribute("aria-label",(en?"Card ":"카드 ")+(i+1));b.onclick=()=>go(i);dots.append(b);});}
 Array.from(dots.children).forEach((b,i)=>b.setAttribute("aria-current",String(i===index)));
 };
 prev.onclick=()=>go(index-1);next.onclick=()=>go(index+1);grid.addEventListener("scroll",sync,{passive:true});new ResizeObserver(sync).observe(grid);if(archive)new MutationObserver(sync).observe(grid,{childList:true,subtree:true});desktop.addEventListener("change",sync);sync();
 });
 };
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
