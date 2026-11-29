/* SSS Robotics floating FAQ + email inquiry assistant
 * Static FAQ responses run locally. Email delivery is handled by Web3Forms
 * after a verified access key is added to sss-assistant-config.js.
 */
(function () {
  "use strict";

  if (window.__SSS_ROBOTICS_ASSISTANT_LOADED__) return;
  window.__SSS_ROBOTICS_ASSISTANT_LOADED__ = true;

  const CONFIG = window.SSS_ROBOTICS_ASSISTANT_CONFIG || {};
  const ACCESS_KEY = String(CONFIG.web3formsAccessKey || "").trim();
  const KEY_READY = ACCESS_KEY && ACCESS_KEY !== "YOUR_WEB3FORMS_ACCESS_KEY";
  const ROOT_ID = "sss-robotics-assistant";
  const STYLE_ID = "sss-robotics-assistant-css";

  const FAQ = [
    {
      id: "about",
      label: "연구소 소개",
      keywords: ["연구소", "소개", "sss robotics", "sssrobotics", "무엇", "누구", "어떤 곳"],
      answer: "S급 로봇 연구소는 로봇 시뮬레이션과 Physical AI를 탐구하고, 학습·실험·프로젝트 과정을 기록하는 기술 연구 공간입니다. OpenUSD, NVIDIA Isaac Sim·Isaac Lab, ROS 2를 중심으로 콘텐츠를 공유합니다."
    },
    {
      id: "isaac",
      label: "Isaac Sim / Lab",
      keywords: ["isaac", "아이작", "시뮬레이션", "시뮬", "강화학습", "로봇 학습"],
      answer: "NVIDIA Isaac Sim은 로봇과 센서, 가상 환경을 시뮬레이션하는 데 활용하고, Isaac Lab은 시뮬레이션 기반 로봇 학습과 강화학습 실험에 활용합니다. 실제 실습 과정과 시행착오는 블로그에 기록하고 있습니다."
    },
    {
      id: "usd",
      label: "OpenUSD",
      keywords: ["openusd", "usd", "usda", "usdc", "usdz", "3d", "씬", "레이어"],
      answer: "OpenUSD는 3D 장면과 자산을 구성하고 교환하기 위한 개방형 기술 생태계입니다. S급 로봇 연구소에서는 USD 구조, 파일 형식, Stage·Prim·Layer, Omniverse 연계 등을 학습 노트로 다룹니다."
    },
    {
      id: "ros",
      label: "ROS 2",
      keywords: ["ros", "ros2", "ros 2", "로스", "토픽", "노드", "센서"],
      answer: "ROS 2는 로봇 소프트웨어 구성 요소가 메시지를 주고받고 센서·제어 기능을 연결하도록 돕는 로봇 미들웨어입니다. 관련 실습과 시뮬레이션 연동 내용을 블로그에서 확인하실 수 있습니다."
    },
    {
      id: "physical-ai",
      label: "Physical AI",
      keywords: ["physical ai", "피지컬 ai", "피지컬", "sim2real", "sim-to-real", "월드 모델", "vla"],
      answer: "Physical AI는 AI가 물리 세계를 인식하고, 추론하며, 로봇과 같은 물리 시스템을 통해 행동하도록 만드는 분야입니다. 시뮬레이션, 로봇 학습, 실제 로봇 적용과 연결되는 주제를 다룹니다."
    },
    {
      id: "blog",
      label: "블로그 / 학습 기록",
      keywords: ["블로그", "게시글", "글", "학습", "기록", "자료", "콘텐츠", "노트"],
      answer: "상단 메뉴의 BLOG 또는 홈페이지의 'EXPLORE THE BLOG'를 누르면 전체 학습 기록을 볼 수 있습니다. OpenUSD, 로봇 시뮬레이션, ROS 2, Physical AI 관련 실습과 프로젝트 기록을 정리하고 있습니다."
    },
    {
      id: "collab",
      label: "협업 / 프로젝트",
      keywords: ["협업", "제휴", "프로젝트", "같이", "함께", "파트너", "강연", "교육", "의뢰"],
      answer: "기술 협업, 프로젝트 제안, 콘텐츠·교육 관련 문의를 환영합니다. 문의 남기기를 선택해 성함, 회신 이메일, 문의 내용을 보내주시면 확인 후 회신드리겠습니다."
    }
  ];

  const QUICK_ACTIONS = ["연구소 소개", "Isaac Sim / Lab", "OpenUSD", "ROS 2", "Physical AI", "협업 문의"];

  const CSS_HREF = "/css/sss-assistant.css?v=20261129-v1";

  function addStylesheet() {
    if (document.getElementById(STYLE_ID)) return;
    const link = document.createElement("link");
    link.id = STYLE_ID;
    link.rel = "stylesheet";
    link.href = CSS_HREF;
    document.head.appendChild(link);
  }

  function normalize(value) {
    return String(value || "").toLocaleLowerCase("ko-KR").replace(/[\s\p{P}\p{S}]+/gu, "");
  }

  function findAnswer(question) {
    const query = normalize(question);
    if (!query) return null;
    let best = null;
    let bestScore = 0;
    for (const item of FAQ) {
      let score = 0;
      for (const keyword of item.keywords) {
        const normalizedKeyword = normalize(keyword);
        if (normalizedKeyword && query.includes(normalizedKeyword)) {
          score += normalizedKeyword.length > 2 ? 2 : 1;
        }
      }
      if (score > bestScore) {
        best = item;
        bestScore = score;
      }
    }
    return bestScore ? best : null;
  }

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function boot() {
    if (!document.body || document.getElementById(ROOT_ID)) return;
    addStylesheet();

    const root = createElement("div", "sss-assistant-root");
    root.id = ROOT_ID;

    const launcher = createElement("button", "sss-assistant-launcher");
    launcher.type = "button";
    launcher.setAttribute("aria-label", "SSS Robotics 문의 도우미 열기");
    launcher.setAttribute("aria-expanded", "false");
    launcher.setAttribute("aria-controls", "sss-assistant-panel");
    launcher.innerHTML = '<span class="sss-assistant-launcher-halo" aria-hidden="true"></span><img src="/images/sss-robotics-logo.png" alt="" class="sss-assistant-launcher-logo"><span class="sss-assistant-launcher-dot" aria-hidden="true"></span>';

    const launcherLabel = createElement("span", "sss-assistant-launcher-label", "궁금한 점이 있나요?");
    launcherLabel.setAttribute("aria-hidden", "true");

    const panel = createElement("section", "sss-assistant-panel");
    panel.id = "sss-assistant-panel";
    panel.setAttribute("aria-label", "SSS Robotics FAQ 및 문의창");
    panel.hidden = true;
    panel.innerHTML = `
      <header class="sss-assistant-header">
        <div class="sss-assistant-brand-mark"><img src="/images/sss-robotics-logo.png" alt=""></div>
        <div class="sss-assistant-header-copy">
          <div class="sss-assistant-brand-title">SSS ROBOTICS <span>ASSISTANT</span></div>
          <div class="sss-assistant-status"><i aria-hidden="true"></i> FAQ · CONTACT</div>
        </div>
        <button type="button" class="sss-assistant-close" aria-label="문의창 닫기">×</button>
      </header>
      <div class="sss-assistant-content">
        <div class="sss-assistant-messages" role="log" aria-live="polite" aria-relevant="additions text"></div>
        <div class="sss-assistant-contact-view" hidden></div>
      </div>
      <div class="sss-assistant-quickbar" aria-label="자주 묻는 질문"></div>
      <form class="sss-assistant-composer" autocomplete="off">
        <label class="sss-assistant-sr-only" for="sss-assistant-question">질문 입력</label>
        <input id="sss-assistant-question" type="text" maxlength="500" placeholder="궁금한 내용을 입력해 주세요" autocomplete="off">
        <button type="submit" aria-label="질문 보내기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 21 3l-5.8 18-3.5-7.2L3 11.5Z"/><path d="m11.7 13.8 4.2-4.2"/></svg></button>
      </form>
      <div class="sss-assistant-footnote">일반 안내는 FAQ로 답변하며, 상세 문의는 이메일로 전달됩니다.</div>
    `;

    root.append(launcherLabel, launcher, panel);
    document.body.appendChild(root);

    const closeButton = panel.querySelector(".sss-assistant-close");
    const messages = panel.querySelector(".sss-assistant-messages");
    const contactView = panel.querySelector(".sss-assistant-contact-view");
    const quickbar = panel.querySelector(".sss-assistant-quickbar");
    const composer = panel.querySelector(".sss-assistant-composer");
    const questionInput = panel.querySelector("#sss-assistant-question");

    function scrollMessages() {
      messages.scrollTop = messages.scrollHeight;
    }

    function addMessage(text, who) {
      const row = createElement("div", `sss-assistant-message-row is-${who}`);
      if (who === "bot") {
        const avatar = createElement("div", "sss-assistant-mini-logo");
        const image = document.createElement("img");
        image.src = "/images/sss-robotics-logo.png";
        image.alt = "";
        avatar.appendChild(image);
        row.appendChild(avatar);
      }
      const bubble = createElement("div", "sss-assistant-bubble", text);
      row.appendChild(bubble);
      messages.appendChild(row);
      scrollMessages();
      return row;
    }

    function addQuickActions() {
      quickbar.replaceChildren();
      QUICK_ACTIONS.forEach((label) => {
        const button = createElement("button", "sss-assistant-chip", label);
        button.type = "button";
        button.addEventListener("click", () => {
          if (label === "협업 문의") {
            addMessage(label, "user");
            addMessage("협업이나 프로젝트에 관한 문의를 남기실 수 있도록 문의 양식을 열겠습니다.", "bot");
            showContactForm();
            return;
          }
          ask(label);
        });
        quickbar.appendChild(button);
      });
      const contactButton = createElement("button", "sss-assistant-chip is-contact", "✉ 문의 남기기");
      contactButton.type = "button";
      contactButton.addEventListener("click", () => {
        addMessage("문의 남기기", "user");
        showContactForm();
      });
      quickbar.appendChild(contactButton);
    }

    function ask(question) {
      const cleanQuestion = String(question || "").trim();
      if (!cleanQuestion) return;
      addMessage(cleanQuestion, "user");
      const answer = findAnswer(cleanQuestion);
      if (answer) {
        addMessage(answer.answer, "bot");
        if (answer.id === "collab") {
          addMessage("문의 내용을 이메일로 남기시겠어요? 아래 '문의 남기기'를 눌러주세요.", "bot");
        } else {
          addMessage("더 구체적인 답변이나 협업 문의가 필요하시면 '문의 남기기'를 이용해 주세요.", "bot");
        }
      } else {
        addMessage("질문을 확인했습니다. 현재 이 도우미는 연구소 소개와 주요 기술 주제에 대한 FAQ를 안내합니다. 개별 오류나 상세한 기술 질문은 문의 양식에 남겨주시면 확인 후 답변드리겠습니다.", "bot");
      }
    }

    function showWelcome() {
      messages.replaceChildren();
      addMessage("안녕하세요! S급 로봇 연구소입니다. 🤖\n로봇 시뮬레이션, OpenUSD, Physical AI 관련 안내를 도와드릴게요. 궁금한 주제를 선택하거나 질문을 입력해 주세요.", "bot");
      contactView.hidden = true;
      messages.hidden = false;
      composer.hidden = false;
      quickbar.hidden = false;
      addQuickActions();
    }

    function makeField(labelText, inputName, inputType, placeholder, required) {
      const wrapper = createElement("label", "sss-assistant-field");
      const label = createElement("span", "sss-assistant-field-label", labelText + (required ? " *" : ""));
      const input = inputType === "textarea" ? document.createElement("textarea") : document.createElement("input");
      input.name = inputName;
      input.placeholder = placeholder || "";
      if (inputType !== "textarea") input.type = inputType;
      if (required) input.required = true;
      if (inputType === "textarea") {
        input.rows = 4;
        input.maxLength = 5000;
      } else {
        input.maxLength = inputName === "name" ? 80 : 254;
      }
      wrapper.append(label, input);
      return wrapper;
    }

    function showContactForm() {
      messages.hidden = true;
      composer.hidden = true;
      quickbar.hidden = true;
      contactView.hidden = false;
      contactView.replaceChildren();

      const top = createElement("div", "sss-assistant-contact-top");
      const back = createElement("button", "sss-assistant-back", "← 대화로 돌아가기");
      back.type = "button";
      back.addEventListener("click", () => {
        contactView.hidden = true;
        messages.hidden = false;
        composer.hidden = false;
        quickbar.hidden = false;
        questionInput.focus();
      });
      top.appendChild(back);
      contactView.appendChild(top);

      const heading = createElement("h3", "sss-assistant-contact-title", "연구소에 메시지 보내기");
      const description = createElement("p", "sss-assistant-contact-description", "내용을 남겨주시면 입력하신 이메일로 회신드릴 수 있도록 확인하겠습니다.");
      contactView.append(heading, description);

      const form = createElement("form", "sss-assistant-contact-form");
      form.noValidate = false;
      const nameField = makeField("성함", "name", "text", "이름을 입력해 주세요", true);
      const emailField = makeField("회신받을 이메일", "email", "email", "name@example.com", true);
      const categoryWrap = createElement("label", "sss-assistant-field");
      categoryWrap.appendChild(createElement("span", "sss-assistant-field-label", "문의 유형 *"));
      const category = document.createElement("select");
      category.name = "category";
      category.required = true;
      [
        ["", "문의 유형을 선택해 주세요"],
        ["기술 질문", "기술 질문"],
        ["프로젝트 협업", "프로젝트 협업"],
        ["콘텐츠·교육", "콘텐츠·교육"],
        ["기타 제안", "기타 제안"]
      ].forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        category.appendChild(option);
      });
      categoryWrap.appendChild(category);
      const messageField = makeField("문의 내용", "message", "textarea", "질문이나 제안 내용을 자세히 적어주세요", true);

      const consentLabel = createElement("label", "sss-assistant-consent");
      const consent = document.createElement("input");
      consent.type = "checkbox";
      consent.name = "consent";
      consent.required = true;
      const consentText = createElement("span", "", "문의 답변을 위해 이름, 이메일 주소 및 문의 내용이 이메일 서비스로 전달되는 것에 동의합니다.");
      consentLabel.append(consent, consentText);

      const honeypot = document.createElement("input");
      honeypot.type = "checkbox";
      honeypot.name = "botcheck";
      honeypot.tabIndex = -1;
      honeypot.autocomplete = "off";
      honeypot.setAttribute("aria-hidden", "true");
      honeypot.className = "sss-assistant-honeypot";

      const notice = createElement(
        "p",
        `sss-assistant-form-notice${KEY_READY ? "" : " is-pending"}`,
        KEY_READY
          ? "문의 내용은 보안 연결을 통해 이메일로 전달됩니다."
          : "이메일 접수 연결이 아직 완료되지 않았습니다. FAQ는 이용할 수 있지만 문의 전송은 설정 완료 후 활성화됩니다."
      );
      notice.setAttribute("aria-live", "polite");

      const submit = createElement("button", "sss-assistant-submit", KEY_READY ? "메시지 보내기" : "이메일 연결 대기 중");
      submit.type = "submit";
      submit.disabled = !KEY_READY;

      form.append(nameField, emailField, categoryWrap, messageField, consentLabel, honeypot, notice, submit);
      contactView.appendChild(form);

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!KEY_READY) return;
        if (!form.reportValidity()) return;
        if (honeypot.checked) return;

        submit.disabled = true;
        submit.textContent = "전송 중...";
        notice.classList.remove("is-error", "is-success");
        notice.textContent = "문의 내용을 안전하게 전송하고 있습니다.";

        const data = new FormData(form);
        data.set("access_key", ACCESS_KEY);
        data.set("subject", `SSS Robotics 홈페이지 문의 - ${category.value}`);
        data.set("from_name", "SSS Robotics Website Assistant");
        data.set("replyto", String(data.get("email") || ""));
        data.set("website_page", window.location.href);
        data.set("consent", "동의함");

        try {
          const response = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            body: data,
            headers: { Accept: "application/json" }
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok || result.success !== true) {
            const detail = result.message || result.body?.message || `전송에 실패했습니다. (HTTP ${response.status})`;
            throw new Error(detail);
          }
          form.replaceChildren();
          const success = createElement("div", "sss-assistant-form-result is-success");
          success.innerHTML = '<span class="sss-assistant-result-icon" aria-hidden="true">✓</span>';
          success.appendChild(createElement("h3", "", "메시지를 전달했습니다."));
          success.appendChild(createElement("p", "", "문의해 주셔서 감사합니다. 확인 후 입력하신 이메일로 회신드리겠습니다."));
          const backToChat = createElement("button", "sss-assistant-submit", "대화로 돌아가기");
          backToChat.type = "button";
          backToChat.addEventListener("click", () => showWelcome());
          success.appendChild(backToChat);
          form.appendChild(success);
        } catch (error) {
          notice.classList.add("is-error");
          notice.textContent = `${error.message || "전송 중 오류가 발생했습니다."} 잠시 후 다시 시도하거나 다른 방법으로 문의해 주세요.`;
          submit.disabled = false;
          submit.textContent = "다시 보내기";
        }
      });
    }

    function openPanel() {
      panel.hidden = false;
      launcher.setAttribute("aria-expanded", "true");
      launcher.classList.add("is-open");
      launcherLabel.classList.add("is-hidden");
      questionInput.focus();
    }

    function closePanel() {
      panel.hidden = true;
      launcher.setAttribute("aria-expanded", "false");
      launcher.classList.remove("is-open");
    }

    launcher.addEventListener("click", () => panel.hidden ? openPanel() : closePanel());
    closeButton.addEventListener("click", closePanel);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !panel.hidden) closePanel();
    });
    composer.addEventListener("submit", (event) => {
      event.preventDefault();
      const value = questionInput.value.trim();
      if (!value) return;
      ask(value);
      questionInput.value = "";
    });

    showWelcome();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
