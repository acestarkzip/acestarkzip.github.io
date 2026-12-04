(() => {
  "use strict";
  const nav = document.querySelector(".primary-nav");
  if (!nav) return;

  const isEnglish = (document.documentElement.lang || "ko").toLowerCase().startsWith("en");
  const languageSwitch = nav.querySelector(".language-switch");

  if (!nav.querySelector("[data-community-link]")) {
    const community = document.createElement("a");
    community.href = isEnglish ? "/community/?lang=en" : "/community/";
    community.dataset.communityLink = "true";
    community.textContent = isEnglish ? "COMMUNITY" : "커뮤니티";
    nav.insertBefore(community, languageSwitch || null);
  }

  let accountLink = nav.querySelector("[data-member-auth-link]");
  if (!accountLink) {
    accountLink = document.createElement("a");
    accountLink.href = isEnglish ? "/account/?lang=en" : "/account/";
    accountLink.className = "member-auth-nav-link";
    accountLink.dataset.memberAuthLink = "true";
    accountLink.textContent = isEnglish ? "SIGN IN" : "로그인";
    nav.insertBefore(accountLink, languageSwitch || null);
  }

  fetch("/api/members/me", {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Accept": "application/json" }
  }).then((response) => response.ok ? response.json() : null)
    .then((data) => {
      if (data && data.authenticated) {
        accountLink.textContent = isEnglish ? "MY ACCOUNT" : "내 계정";
      }
    })
    .catch(() => {
      // Public navigation remains usable before the member API is deployed.
    });
})();
