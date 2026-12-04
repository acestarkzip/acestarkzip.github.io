(() => {
  "use strict";
  const nav = document.querySelector(".primary-nav");
  if (!nav || nav.querySelector("[data-member-auth-link]")) return;

  const isEnglish = (document.documentElement.lang || "ko").toLowerCase().startsWith("en");
  const link = document.createElement("a");
  link.href = isEnglish ? "/account/?lang=en" : "/account/";
  link.className = "member-auth-nav-link";
  link.dataset.memberAuthLink = "true";
  link.textContent = isEnglish ? "SIGN IN" : "로그인";
  const languageSwitch = nav.querySelector(".language-switch");
  nav.insertBefore(link, languageSwitch || null);

  fetch("/api/members/me", {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Accept": "application/json" }
  }).then((response) => response.ok ? response.json() : null)
    .then((data) => {
      if (data && data.authenticated) {
        link.textContent = isEnglish ? "MY ACCOUNT" : "내 계정";
      }
    })
    .catch(() => {
      // Public navigation remains usable when the membership API is not deployed yet.
    });
})();
