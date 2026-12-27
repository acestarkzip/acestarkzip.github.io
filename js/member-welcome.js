/* First sign-in: asks a new member for a public nickname. Loaded on the account and community pages.
   The server marks new accounts (welcome_pending) until they save a name. */
(() => {
  "use strict";
  const isEnglish = new URLSearchParams(location.search).get("lang") === "en";
  const tr = (ko, en) => isEnglish ? en : ko;
  const TOPICS = ["Physical AI", "Robot Simulation", "NVIDIA Isaac Sim", "ROS 2", "OpenUSD / Omniverse", "Humanoid Robotics", "Robot Vision / AI", "Reinforcement Learning"];
  const communityUrl = (write) => "/community/" + (isEnglish ? "?lang=en" + (write ? "&write=1" : "") : write ? "?write=1" : "");
  const make = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  };

  function addStyle() {
    const style = make("style");
    style.textContent = `
      dialog.sss-welcome{box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(440px,calc(100vw - 28px));max-height:calc(100dvh - 28px);overflow:auto;padding:26px 24px;border:1px solid #4d6634;border-radius:22px;background:#151917;color:#f3f6f2;box-shadow:0 24px 90px #0009;font:14px/1.6 "Pretendard Variable",Pretendard,system-ui,sans-serif;letter-spacing:normal;text-align:left;word-break:keep-all}
      .sss-welcome::backdrop{background:rgba(0,0,0,.72)}
      .sss-welcome *{box-sizing:border-box}
      .sss-welcome [hidden]{display:none!important}
      .sss-welcome h2{margin:0 0 8px;font-size:23px;font-weight:700;line-height:1.35;letter-spacing:-.03em;color:#f3f6f2}
      .sss-welcome h2:focus{outline:none}
      .sss-welcome p{margin:0;color:#b1bdb2;font-size:14px}
      .sss-welcome label.sss-nick{display:block;margin-top:22px;font-size:13px;font-weight:600;color:#dbe4dc}
      .sss-welcome input[type=text]{display:block;width:100%;min-height:48px;margin-top:7px;padding:0 14px;border:1px solid #4a584d;border-radius:11px;background:#0f1310;color:#fff;font:inherit;font-size:16px;font-weight:400}
      .sss-welcome .sss-hint{margin-top:7px;font-size:12.5px;color:#9ba89d}
      .sss-welcome fieldset{margin:20px 0 0;padding:0;border:0;min-width:0}
      .sss-welcome legend{padding:0;margin-bottom:9px;font-size:13px;font-weight:600;color:#dbe4dc}
      .sss-welcome .sss-topics{display:flex;flex-wrap:wrap;gap:7px}
      .sss-welcome .sss-topics label{position:relative;display:inline-flex;align-items:center;min-height:36px;padding:0 12px;border:1px solid #3d4a40;border-radius:9px;color:#b9c4ba;font-size:13px;cursor:pointer}
      .sss-welcome .sss-topics input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
      .sss-welcome .sss-topics label:has(:checked){border-color:#86b84a;background:#26371a;color:#dbf5b2}
      .sss-welcome .sss-topics label:has(:focus-visible){outline:2px solid #a3e635;outline-offset:2px}
      .sss-welcome .sss-error{margin-top:14px;color:#f3aaa3;font-size:13px}
      .sss-welcome .sss-error:empty{display:none}
      .sss-welcome .sss-buttons{display:grid;gap:9px;margin-top:22px}
      .sss-welcome .sss-buttons button,.sss-welcome .sss-buttons a{display:flex;align-items:center;justify-content:center;min-height:48px;padding:0 16px;border:1px solid #465448;border-radius:11px;background:transparent;color:#e4ebe4;font:inherit;font-weight:600;text-decoration:none;cursor:pointer}
      .sss-welcome .sss-buttons .is-primary{border-color:#a4d94e;background:#a4d94e;color:#11160f}
      .sss-welcome .sss-buttons button:disabled{opacity:.55;cursor:wait}
      .sss-welcome :focus-visible{outline:2px solid #a3e635;outline-offset:3px}
    `;
    document.head.append(style);
  }

  async function save(name, interests) {
    const body = { name, locale: tr("ko", "en") };
    if (interests.length) body.interests = interests;
    let response, data = {};
    try {
      response = await fetch("/api/members/profile", { method: "PATCH", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) });
      data = await response.json();
    } catch (_) { /* handled below */ }
    if (response?.ok) return;
    if (data.error === "reserved_name") throw new Error(tr("관리자, 운영자, 연구소 이름이 들어간 닉네임은 사용할 수 없습니다.", "This nickname is reserved. Please choose another one."));
    if (data.error === "invalid_name") throw new Error(tr("닉네임을 입력해 주세요.", "Please enter a nickname."));
    const failure = new Error(tr("저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", "Could not save. Please try again."));
    failure.retry = true;
    throw failure;
  }

  function open() {
    addStyle();
    let saved = false;
    const dialog = make("dialog", "sss-welcome");
    dialog.setAttribute("aria-labelledby", "sssWelcomeTitle");
    const title = make("h2", "", tr("S급로봇연구소에 오신 것을 환영합니다.", "Welcome to SSS Robotics."));
    title.id = "sssWelcomeTitle";
    title.tabIndex = -1;
    const lead = make("p", "", tr("커뮤니티에서 사용할 닉네임을 정하면 가입이 끝납니다.", "Choose a nickname for the community to finish signing up."));

    const form = make("form");
    form.noValidate = true;
    const nickname = make("label", "sss-nick", tr("닉네임", "Nickname"));
    const input = make("input");
    Object.assign(input, { type: "text", maxLength: 30, autocomplete: "nickname", required: true, name: "nickname" });
    input.setAttribute("aria-describedby", "sssNickHint");
    nickname.append(input);
    const hint = make("p", "sss-hint", tr("글과 댓글에 공개되는 이름입니다. 나중에 내 계정에서 바꿀 수 있습니다.", "Shown publicly on your posts and comments. You can change it later in My account."));
    hint.id = "sssNickHint";
    const fieldset = make("fieldset");
    fieldset.append(make("legend", "", tr("관심 분야 (선택)", "Interests (optional)")));
    const topics = make("div", "sss-topics");
    TOPICS.forEach((topic) => {
      const label = make("label", "", topic);
      const box = make("input");
      box.type = "checkbox";
      box.value = topic;
      label.append(box);
      topics.append(label);
    });
    fieldset.append(topics);
    const error = make("p", "sss-error");
    error.setAttribute("role", "alert");
    const buttons = make("div", "sss-buttons");
    const submit = make("button", "is-primary", tr("가입 완료", "Finish"));
    submit.type = "submit";
    const later = make("button", "", tr("나중에 하기", "Later"));
    later.type = "button";
    later.hidden = true; // only offered when saving fails
    later.addEventListener("click", () => dialog.close());
    buttons.append(submit, later);
    form.append(nickname, hint, fieldset, error, buttons);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = input.value.trim();
      error.textContent = "";
      if (!name) { error.textContent = tr("닉네임을 입력해 주세요.", "Please enter a nickname."); input.focus(); return; }
      submit.disabled = true;
      try {
        await save(name, [...topics.querySelectorAll("input:checked")].map((box) => box.value));
        saved = true;
        title.textContent = tr("가입이 완료되었습니다.", "You are all set.");
        lead.textContent = tr(name + " 님은 이제 S급로봇연구소의 연구원입니다. 글쓰기와 댓글을 바로 이용할 수 있습니다.", name + ", you are now a researcher at SSS Robotics. You can post and comment right away.");
        const done = make("div", "sss-buttons");
        const browse = make("a", "is-primary", tr("커뮤니티 둘러보기", "Browse the community"));
        browse.href = communityUrl(false);
        const write = make("a", "", tr("첫 글 쓰기", "Write your first post"));
        write.href = communityUrl(true);
        done.append(browse, write);
        form.replaceWith(done);
        title.focus();
      } catch (failure) {
        error.textContent = failure.message;
        later.hidden = !failure.retry;
      } finally { submit.disabled = false; }
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (saved) location.reload(); // show the new name on the page behind
    });
    dialog.append(title, lead, form);
    document.body.append(dialog);
    dialog.showModal();
    input.focus();
  }

  fetch("/api/members/me", { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } })
    .then((response) => response.ok ? response.json() : null)
    .then((data) => { if (data?.authenticated && data.user?.welcome_pending) open(); })
    .catch(() => {});
})();
