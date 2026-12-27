/* SSS Robotics floating FAQ + email inquiry assistant
 * Static FAQ responses run locally. Email delivery is handled by Web3Forms
 * after a verified access key is added to sss-assistant-config.js.
 */
(function () {
  "use strict";

  if (window.__SSS_ROBOTICS_ASSISTANT_LOADED__) return;
  window.__SSS_ROBOTICS_ASSISTANT_LOADED__ = true;

  // Reading pages need navigation, not the floating inquiry assistant.
  // Match canonical Korean/English article routes, but never archive indexes.
  const archiveArticleRoute = /^\/(?:en\/)?archive\/(?!index\.html(?:\/|$))[^/]+(?:\/index\.html|\/)?$/;
  if (archiveArticleRoute.test(window.location.pathname)) {
    const mountBackToTop = () => {
      const id = "sss-archive-back-to-top";
      if (!document.body || document.getElementById(id)) return;
      const label = /^en/i.test(document.documentElement.lang) ? "Back to top" : "맨 위로 이동";
      const style = document.createElement("style");
      style.id = id + "-style";
      style.textContent = `
        #sss-archive-back-to-top {
          position:fixed; right:calc(24px + env(safe-area-inset-right, 0px));
          bottom:calc(24px + env(safe-area-inset-bottom, 0px));
          z-index:100; width:48px; height:48px; box-sizing:border-box;
          display:grid; place-items:center; padding:0;
          border:1px solid #52673c; border-radius:14px;
          background:#141b14; color:#a3e635;
          box-shadow:0 6px 20px rgba(0,0,0,.28); cursor:pointer;
          opacity:0; visibility:hidden; pointer-events:none;
          transform:translateY(8px); transition:opacity .18s ease,transform .18s ease,visibility .18s,background .18s,border-color .18s;
          -webkit-tap-highlight-color:transparent; touch-action:manipulation;
        }
        #sss-archive-back-to-top.is-visible {opacity:1;visibility:visible;pointer-events:auto;transform:none}
        #sss-archive-back-to-top svg {display:block;width:22px;height:22px;pointer-events:none}
        /* Keep navigation outside the independently scrolling TOC. */
        body.post-page .article-aside.sss-top-reserved {
          box-sizing:border-box;
          max-height:var(--sss-toc-max-height,calc(100vh - 198px)) !important;
          overflow-y:auto !important; overscroll-behavior-y:contain;
        }
        #sss-archive-back-to-top.is-aside {
          position:fixed; right:var(--sss-top-right,24px);
          bottom:calc(24px + env(safe-area-inset-bottom,0px));
          margin:0; z-index:100;
        }
        @media(hover:hover) {
          #sss-archive-back-to-top:hover {background:#202b19;border-color:#a3e635;transform:translateY(-2px)}
        }
        #sss-archive-back-to-top:active {transform:scale(.95)}
        #sss-archive-back-to-top:focus-visible {outline:2px solid #a3e635;outline-offset:4px}
        @media(max-width:680px) {
          #sss-archive-back-to-top {right:calc(14px + env(safe-area-inset-right, 0px));bottom:calc(14px + env(safe-area-inset-bottom, 0px));width:44px;height:44px;border-radius:12px}
        }
        @media(prefers-reduced-motion:reduce) {
          #sss-archive-back-to-top {transition:none}
        }
      `;
      const button = document.createElement("button");
      button.id = id;
      button.type = "button";
      button.setAttribute("aria-label", label);
      button.title = label;
      button.tabIndex = -1;
      button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>';
      document.head.appendChild(style);
      document.body.appendChild(button);
      let reservedAside = null;
      const syncPlacement = () => {
        const aside = document.querySelector(".article-aside");
        const archiveLink = aside && Array.from(aside.querySelectorAll("a[href]")).find(link => {
          const url = new URL(link.href, window.location.href);
          return url.origin === window.location.origin && /^\/(?:en\/)?archive\/(?:index\.html)?$/.test(url.pathname);
        });
        const desktop = window.matchMedia("(min-width: 901px)").matches;
        const docked = !!(desktop && archiveLink && aside.getClientRects().length && window.getComputedStyle(aside).visibility !== "hidden");
        if (reservedAside && (!docked || reservedAside !== aside)) {
          reservedAside.classList.remove("sss-top-reserved");
          reservedAside.style.removeProperty("--sss-toc-max-height");
          reservedAside = null;
        }
        if (button.parentNode !== document.body) document.body.appendChild(button);
        if (docked) {
          const stickyTop = parseFloat(window.getComputedStyle(aside).top);
          const top = Math.max(0, Number.isFinite(stickyTop) ? stickyTop : 110);
          aside.style.setProperty("--sss-toc-max-height", Math.max(80, window.innerHeight - top - 88) + "px");
          aside.classList.add("sss-top-reserved");
          reservedAside = aside;
          const rect = aside.getBoundingClientRect();
          button.style.setProperty("--sss-top-right", Math.max(12, document.documentElement.clientWidth - rect.right) + "px");
        } else {
          button.style.removeProperty("--sss-top-right");
        }
        button.classList.toggle("is-aside", docked);
      };
      let pending = false;
      const sync = () => {
        pending = false;
        const visible = window.scrollY > Math.min(400, window.innerHeight * 0.65);
        button.classList.toggle("is-visible", visible);
        button.tabIndex = visible ? 0 : -1;
      };
      const schedule = () => {
        if (!pending) {
          pending = true;
          window.requestAnimationFrame(sync);
        }
      };
      button.addEventListener("click", event => {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({top:0,left:0,behavior:reduced ? "instant" : "smooth"});
        if (event.detail === 0) {
          const heading = document.querySelector("main h1, article h1, .article-title, h1");
          if (heading) {
            if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
            heading.focus({preventScroll:true});
          }
        }
      });
      window.addEventListener("scroll", schedule, {passive:true});
      const refresh = () => { syncPlacement(); schedule(); };
      window.addEventListener("resize", refresh, {passive:true});
      window.addEventListener("pageshow", refresh);
      syncPlacement();
      sync();
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", mountBackToTop, {once:true});
    } else {
      mountBackToTop();
    }
    return;
  }

  const CONFIG = window.SSS_ROBOTICS_ASSISTANT_CONFIG || {};
  const ACCESS_KEY = String(CONFIG.web3formsAccessKey || "").trim();
  const KEY_READY = ACCESS_KEY && ACCESS_KEY !== "YOUR_WEB3FORMS_ACCESS_KEY";
  const ROOT_ID = "sss-robotics-assistant";
  const STYLE_ID = "sss-robotics-assistant-css";


  const IS_EN = String(document.documentElement.lang || "").toLowerCase().startsWith("en");
  const LOCALE = IS_EN ? "en-US" : "ko-KR";

  const TEXT = IS_EN ? {
    launcherAria: "Open SSS Robotics Assistant",
    launcherHint: "Have a question?",
    panelAriaLabel: "SSS Robotics Assistant — research knowledge guide",
    closeAria: "Close assistant",
    toolsAria: "Contact and site navigation",
    contactAria: "Open the contact form",
    contactButton: "Contact the lab",
    contactButtonDetail: "Collaboration · Technical questions · General inquiries",
    quickbarAria: "Quick questions and official channels",
    questionLabel: "Enter your question",
    inputPlaceholder: "Type your question...",
    sendAria: "Send question",
    footnote: "Quick questions receive an instant FAQ response. Detailed inquiries are handled by email.",
    subheadings: ["Core research areas", "Why we document our work", "Key learning topics", "Core components", "Related research topics", "Topics covered in the archive"],
    socialIntro: "Official SSS Robotics channels. Follow us for new engineering records and updates.",
    unknownAnswer: "I couldn't find a matching answer in the current FAQ.\n\nFor detailed technical questions or collaboration proposals, use the email inquiry form below. We'll review your message and reply by email.",
    welcome: "Welcome to SSS Robotics. 🤖\n\nI can help with an introduction to our robotics simulation and Physical AI work.\nChoose a topic below or type your question.",
    backToConversation: "← Back to conversation",
    contactTitle: "Send a message to the lab",
    contactDescription: "Leave your message and we will review it and reply to the email address you provide.",
    nameLabel: "Name",
    namePlaceholder: "Enter your name",
    emailLabel: "Email address",
    categoryLabel: "Inquiry type",
    categories: [
      ["", "Select an inquiry type"],
      ["Technical question", "Technical question"],
      ["Project collaboration", "Project collaboration"],
      ["Content and education", "Content and education"],
      ["Other proposal", "Other proposal"]
    ],
    messageLabel: "Message",
    messagePlaceholder: "Describe your question or proposal...",
    consent: "I agree to the processing of my name, email address, inquiry type, message, and current page path so SSS Robotics can respond to my inquiry.",
    overseasConsent: "I agree that these details may be transferred to Web3Forms (operated from India) and its global infrastructure providers, including AWS, Cloudflare, and Hetzner. Web3Forms states a maximum retention of three years. Without this consent, I cannot submit this form, but I can continue browsing the website.",
    noticeReady: "Your inquiry will be sent by email through a secure connection.",
    noticePending: "Email inquiries are not available yet. FAQ answers are available; message submission will be enabled once setup is complete.",
    submit: "Send message",
    submitPending: "Email setup pending",
    sending: "Sending...",
    sendingNotice: "Sending your inquiry securely...",
    subjectPrefix: "SSS Robotics website inquiry",
    consentValue: "Agreed",
    genericError: "Something went wrong.",
    retry: "Please try again shortly or contact us through another channel.",
    successTitle: "Your message has been sent.",
    successText: "Thank you for contacting us. We will review your inquiry and reply to the email address you provided.",
    backToChat: "Back to chat",
    resend: "Try again",
    archiveLink: "Explore the technical archive ↗",
    projectsLink: "View featured projects ↗"
  } : {
    launcherAria: "SSS Robotics Assistant 열기",
    launcherHint: "궁금한 점이 있나요?",
    panelAriaLabel: "SSS Robotics Assistant — research knowledge guide",
    closeAria: "Assistant 닫기",
    toolsAria: "문의 및 사이트 탐색",
    contactAria: "직접 문의하기 양식 열기",
    contactButton: "직접 문의하기",
    contactButtonDetail: "협업 · 기술 질문 · 기타 문의",
    quickbarAria: "빠른 질문 및 공식 채널",
    questionLabel: "질문 입력",
    inputPlaceholder: "궁금한 내용을 입력해 주세요",
    sendAria: "질문 보내기",
    footnote: "일반 질문은 즉시 답변해 드리며, 상세 문의는 이메일로 연결됩니다.",
    subheadings: ["주요 연구 분야", "기록하는 이유", "주요 학습 주제", "핵심 구성 요소", "연구와 연결되는 주제", "블로그에서 다루는 내용"],
    socialIntro: "S급로봇연구소의 공식 채널입니다. 관심 있는 플랫폼에서 새로운 기록과 소식을 만나보세요.",
    unknownAnswer: "아직 준비된 FAQ에서 답을 찾지 못했습니다.\n\n상세한 기술 질문이나 협업 제안은 아래 이메일 문의 버튼으로 보내주시면 확인 후 회신드리겠습니다.",
    welcome: "안녕하세요. S급로봇연구소입니다. 🤖\n\n로봇 시뮬레이션과 Physical AI에 관한 기본 안내를 도와드립니다.\n아래 관심 분야를 선택하거나 궁금한 점을 편하게 입력해 주세요.",
    backToConversation: "← 대화로 돌아가기",
    contactTitle: "연구소에 메시지 보내기",
    contactDescription: "내용을 남겨주시면 입력하신 이메일로 회신드릴 수 있도록 확인하겠습니다.",
    nameLabel: "성함",
    namePlaceholder: "이름을 입력해 주세요",
    emailLabel: "회신받을 이메일",
    categoryLabel: "문의 유형",
    categories: [
      ["", "문의 유형을 선택해 주세요"],
      ["기술 질문", "기술 질문"],
      ["프로젝트 협업", "프로젝트 협업"],
      ["콘텐츠·교육", "콘텐츠·교육"],
      ["기타 제안", "기타 제안"]
    ],
    messageLabel: "문의 내용",
    messagePlaceholder: "질문이나 제안 내용을 자세히 적어주세요",
    consent: "문의 답변을 위해 이름, 이메일 주소, 문의 유형, 문의 내용 및 현재 페이지 경로를 처리하는 데 동의합니다.",
    overseasConsent: "해당 정보가 인도에서 운영되는 Web3Forms와 AWS·Cloudflare·Hetzner 등 글로벌 인프라를 통해 국외에서 처리되는 데 동의합니다. Web3Forms가 안내하는 보유기간은 최대 3년입니다. 동의하지 않으면 이 문의 양식을 제출할 수 없지만 일반적인 사이트 열람은 가능합니다.",
    noticeReady: "문의 내용은 보안 연결을 통해 이메일로 전달됩니다.",
    noticePending: "이메일 접수 연결이 아직 완료되지 않았습니다. FAQ는 이용할 수 있지만 문의 전송은 설정 완료 후 활성화됩니다.",
    submit: "메시지 보내기",
    submitPending: "이메일 연결 대기 중",
    sending: "전송 중...",
    sendingNotice: "문의 내용을 안전하게 전송하고 있습니다.",
    subjectPrefix: "SSS Robotics 홈페이지 문의",
    consentValue: "동의함",
    genericError: "전송 중 오류가 발생했습니다.",
    retry: "잠시 후 다시 시도하거나 다른 방법으로 문의해 주세요.",
    successTitle: "메시지를 전달했습니다.",
    successText: "문의해 주셔서 감사합니다. 확인 후 입력하신 이메일로 회신드리겠습니다.",
    backToChat: "대화로 돌아가기",
    resend: "다시 보내기",
    archiveLink: "기술 아카이브 보기 ↗",
    projectsLink: "프로젝트 기록 보기 ↗"
  };

  const FAQ_EN = [
    {
      id: "about",
      label: "ABOUT",
      keywords: ["sss robotics", "sssrobotics", "about", "who are you", "what is this lab", "robotics research lab"],
      answer: "SSS Robotics is an independent robotics research and engineering initiative focused on robotics simulation and Physical AI. We document implementation, testing, and reproducible workflows.\n\nCore research areas\n• Robotics simulation with NVIDIA Isaac Sim and Isaac Lab\n• OpenUSD and interoperable 3D data pipelines\n• ROS 2, robot software and control, and Sim-to-Real workflows\n\nWe publish practical technical notes and project records grounded in hands-on experimentation."
    },
    {
      id: "purpose",
      label: "Research direction",
      keywords: ["mission", "purpose", "research direction", "why document", "engineering approach", "goals"],
      answer: "Our goal is to move beyond theory by designing environments, validating ideas through experiments, and turning the results into reproducible engineering workflows.\n\nWhy we document our work\n• Build reproducible pipelines from simulation to robot control\n• Validate Sim-to-Real approaches that connect virtual environments with physical robots\n• Share practical troubleshooting notes and implementation guides\n\nSSS Robotics aims to help bring a future where robots and people coexist closer through engineering."
    },
    {
      id: "isaac",
      label: "Isaac Sim / Isaac Lab",
      keywords: ["isaac", "isaac sim", "isaac lab", "robot simulation", "physics simulation", "reinforcement learning", "robot learning"],
      answer: "NVIDIA Isaac Sim\nA robotics simulation platform for building virtual environments, configuring robots and sensors, and validating physics-based behavior.\n\nIsaac Lab\nA framework for robot learning workflows, including reinforcement-learning experiments in simulation.\n\nWe document practical exercises, implementation details, and troubleshooting in the technical archive."
    },
    {
      id: "usd",
      label: "OpenUSD",
      keywords: ["openusd", "usd", "usda", "usdc", "usdz", "stage", "prim", "layer", "3d scene", "3d assets"],
      answer: "OpenUSD is an open technology ecosystem for composing, describing, and exchanging 3D scenes and assets.\n\nKey learning topics\n• USD, USDA, USDC, and USDZ\n• Stage, Prim, and Layer structures\n• Interoperable asset workflows and Omniverse integration\n\nWe turn the related concepts and exercises into practical learning notes."
    },
    {
      id: "ros",
      label: "ROS 2",
      keywords: ["ros 2", "ros2", "robot operating system", "node", "topic", "service", "action", "sensor integration", "lidar"],
      answer: "ROS 2 is robotics middleware that helps software components exchange messages and connect sensors, applications, and control systems.\n\nCore components\n• Nodes, Topics, Services, and Actions\n• Sensor data and robot-control commands\n• Communication between simulators and physical robots\n\nRelated implementation records are available in the technical archive."
    },
    {
      id: "physical-ai",
      label: "Physical AI",
      keywords: ["physical ai", "sim2real", "sim-to-real", "world model", "vla", "embodied ai", "robot intelligence"],
      answer: "Physical AI focuses on AI systems that perceive and reason about the physical world and take actions through robots and other physical systems.\n\nRelated research topics\n• Simulation-based robot learning\n• Vision-Language-Action (VLA) models and World Models\n• Sim-to-Real workflows and deployment on physical robots\n\nWe continue to document related learning activities and experiments."
    },
    {
      id: "gallery",
      label: "Research gallery",
      keywords: ["gallery", "research gallery", "photos", "pictures", "videos", "research media", "youtube"],
      answer: "The Research Gallery brings together photos and videos of robotics research, simulation and engineering experiments. Use the gallery to explore albums and filter by research area or media type."
    },
    {
      id: "blog",
      label: "Technical archive",
      keywords: ["archive", "technical archive", "blog", "articles", "documentation", "learning records", "technical notes"],
      answer: "The technical archive collects learning records, implementation guides, troubleshooting notes, and project documentation.\n\nTopics covered in the archive\n• OpenUSD and interoperable 3D data\n• NVIDIA Isaac Sim and Isaac Lab\n• ROS 2 and robot control\n• Physical AI and engineering projects\n\nNew technical notes are added as we learn and validate workflows."
    },
    {
      id: "collab",
      label: "Collaboration and projects",
      keywords: ["collaboration", "partnership", "project proposal", "education", "training", "consulting", "inquiry", "contact"],
      answer: "We welcome technical collaboration, project proposals, and inquiries about educational or technical content.\n\nPlease include the following in the inquiry form\n• Your name and reply email address\n• The type of inquiry\n• A clear description of your question or proposal\n\nWe will review your message and reply to the email address you provide."
    }
  ];

  const FAQ_KO = [
    {
      id: "about",
      label: "소개",
      keywords: ["연구소", "소개", "sss robotics", "sssrobotics", "무엇", "누구", "어떤 곳"],
      answer: "S급로봇연구소는 로봇 시뮬레이션과 Physical AI 기술을 연구하고, 실제 구현과 검증 과정을 축적하는 기술 아카이브입니다.\n\n주요 연구 분야\n• NVIDIA Isaac Sim · Isaac Lab 기반 시뮬레이션\n• OpenUSD 및 3D 데이터 파이프라인\n• ROS 2, 로봇 제어 및 Sim-to-Real 구현\n\n현장 중심의 기술 노트와 프로젝트 결과물을 꾸준히 공개합니다."
    },
    {
      id: "purpose",
      label: "운영 목적",
      keywords: ["운영 목적", "목적", "기록하는 이유", "연구 방향", "운영 방향"],
      answer: "이론을 정리하는 데서 멈추지 않고, 직접 환경을 설계하고 실험으로 검증해 재현 가능한 기술로 만드는 것이 목표입니다.\n\n기록하는 이유\n• 시뮬레이션부터 제어까지 재현 가능한 파이프라인 구축\n• 가상 환경과 실제 로봇을 잇는 Sim-to-Real 기술 검증\n• 실전 트러블슈팅과 해결 과정을 축적해 실질적인 기술 가이드 제공\n\n로봇과 인간이 공존할 미래를 기술로 앞당기는 것이 SSS Robotics의 방향입니다."
    },
    {
      id: "isaac",
      label: "Isaac Sim / Lab",
      keywords: ["isaac", "아이작", "시뮬레이션", "시뮬", "강화학습", "로봇 학습"],
      answer: "NVIDIA Isaac Sim\n로봇, 센서, 가상 환경을 구성하고 물리 기반 시뮬레이션을 수행하는 플랫폼입니다.\n\nIsaac Lab\n시뮬레이션 환경에서 로봇 학습과 강화학습 실험을 진행할 때 활용합니다.\n\n실제 실습 과정과 시행착오는 블로그에 기록하고 있습니다."
    },
    {
      id: "usd",
      label: "OpenUSD",
      keywords: ["openusd", "usd", "usda", "usdc", "usdz", "3d", "씬", "레이어"],
      answer: "OpenUSD는 3D 장면과 자산을 구성하고 교환하기 위한 개방형 기술 생태계입니다.\n\n주요 학습 주제\n• USD · USDA · USDC · USDZ\n• Stage · Prim · Layer\n• Omniverse 연계와 활용\n\n관련 개념과 실습을 학습 노트로 정리합니다."
    },
    {
      id: "ros",
      label: "ROS 2",
      keywords: ["ros", "ros2", "ros 2", "로스", "토픽", "노드", "센서"],
      answer: "ROS 2는 로봇 소프트웨어 구성 요소가 메시지를 주고받고 센서·제어 기능을 연결하도록 돕는 로봇 미들웨어입니다.\n\n핵심 구성 요소\n• Node · Topic · Service · Action\n• 센서 데이터와 제어 명령 연결\n• 시뮬레이터와 실제 로봇 연동\n\n관련 실습 기록은 블로그에서 확인하실 수 있습니다."
    },
    {
      id: "physical-ai",
      label: "Physical AI",
      keywords: ["physical ai", "피지컬 ai", "피지컬", "sim2real", "sim-to-real", "월드 모델", "vla"],
      answer: "Physical AI는 AI가 물리 세계를 인식하고 추론하며, 로봇과 같은 물리 시스템을 통해 행동하도록 만드는 분야입니다.\n\n연구와 연결되는 주제\n• 시뮬레이션 기반 로봇 학습\n• VLA와 World Model\n• Sim-to-Real 및 실제 로봇 적용\n\n관련 학습과 실험 과정을 계속 기록하고 있습니다."
    },
    {
      id: "gallery",
      label: "연구 갤러리",
      keywords: ["갤러리", "연구 갤러리", "사진", "영상", "동영상", "앨범", "유튜브", "gallery"],
      answer: "연구 갤러리는 로봇 연구, 시뮬레이션 및 구현 실험의 사진과 영상을 모아보는 공간입니다. 앨범별로 탐색하고 연구 분야와 미디어 유형으로 필터링할 수 있습니다."
    },
    {
      id: "blog",
      label: "블로그 / 학습 기록",
      keywords: ["블로그", "게시글", "글", "학습", "기록", "자료", "콘텐츠", "노트"],
      answer: "전체 학습 기록은 상단 메뉴의 BLOG에서 확인하실 수 있습니다.\n\n블로그에서 다루는 내용\n• OpenUSD와 3D 데이터\n• NVIDIA Isaac Sim · Isaac Lab\n• ROS 2와 로봇 제어\n• Physical AI와 프로젝트 기록\n\n학습한 내용과 실습 과정을 꾸준히 업데이트합니다."
    },
    {
      id: "collab",
      label: "협업 / 프로젝트",
      keywords: ["협업", "제휴", "프로젝트", "같이", "함께", "파트너", "강연", "교육", "의뢰"],
      answer: "기술 협업, 프로젝트 제안, 콘텐츠·교육 관련 문의를 환영합니다.\n\n문의 양식에 아래 내용을 남겨주세요.\n• 성함과 회신받을 이메일\n• 문의 유형\n• 제안 또는 문의 내용\n\n내용을 확인한 뒤 입력하신 이메일로 회신드리겠습니다."
    }
  ];

  const FAQ = IS_EN ? FAQ_EN : FAQ_KO;
  const QUICK_ACTIONS = IS_EN
    ? ["ABOUT", "Research direction", "Official channels"]
    : ["소개", "운영 목적", "공식 채널"];


  const CSS_HREF = "/css/sss-assistant.css?v=20261226-english-thinking-v1";

  function addStylesheet() {
    if (document.getElementById(STYLE_ID)) return;
    const link = document.createElement("link");
    link.id = STYLE_ID;
    link.rel = "stylesheet";
    link.href = CSS_HREF;
    document.head.appendChild(link);
  }

  // Hide the launcher invitation synchronously before the asynchronously loaded
  // stylesheet can paint. This prevents a one-frame flash on the first visit.
  function addLauncherHintCriticalStyles() {
    const criticalStyleId = "sss-assistant-hint-critical-style";
    if (document.getElementById(criticalStyleId)) return;
    const style = document.createElement("style");
    style.id = criticalStyleId;
    style.textContent = `
      #${ROOT_ID} .sss-assistant-launcher-label {
        opacity: 0 !important;
        visibility: hidden !important;
        transform: translate3d(16px, 7px, 0) scale(.955) !important;
        transform-origin: right center;
        pointer-events: none !important;
        transition: opacity 2800ms cubic-bezier(.4, 0, .2, 1) 120ms,
                    transform 3100ms cubic-bezier(.4, 0, .2, 1) 80ms,
                    visibility 0s linear 0s !important;
        will-change: opacity, transform;
      }
      #${ROOT_ID} .sss-assistant-launcher-label:not(.is-hidden) {
        opacity: 1 !important;
        visibility: visible !important;
        transform: translate3d(0, 0, 0) scale(1) !important;
        transition: opacity 2800ms cubic-bezier(.4, 0, .2, 1) 120ms,
                    transform 3100ms cubic-bezier(.4, 0, .2, 1) 80ms,
                    visibility 0s linear 0s !important;
      }
      #${ROOT_ID} .sss-assistant-launcher-label.is-hidden {
        opacity: 0 !important;
        visibility: hidden !important;
        transform: translate3d(12px, 5px, 0) scale(.97) !important;
        transition: opacity 1100ms cubic-bezier(.4, 0, .2, 1),
                    transform 1200ms cubic-bezier(.4, 0, .2, 1),
                    visibility 0s linear 1250ms !important;
      }
      @media (prefers-reduced-motion: reduce) {
        #${ROOT_ID} .sss-assistant-launcher-label,
        #${ROOT_ID} .sss-assistant-launcher-label.is-hidden {
          transition: none !important; transform: none !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function normalize(value) {
    return String(value || "").toLocaleLowerCase(LOCALE).replace(/[\s\p{P}\p{S}]+/gu, "");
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

  function renderMessageBody(container, text) {
    const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
    let paragraph = [];
    let list = null;

    function flushParagraph() {
      if (!paragraph.length) return;
      const p = createElement("p", "", "");
      paragraph.forEach((line, index) => {
        if (index) p.appendChild(document.createElement("br"));
        p.appendChild(document.createTextNode(line));
      });
      container.appendChild(p);
      paragraph = [];
    }

    function flushList() {
      if (list) {
        container.appendChild(list);
        list = null;
      }
    }

    lines.forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) {
        flushParagraph();
        flushList();
        return;
      }
      // Brand identity is already visible in the header; suppress legacy answer kickers.
      if (trimmed.toUpperCase() === "SSS ROBOTICS") {
        flushParagraph();
        flushList();
        return;
      }
      if (TEXT.subheadings.includes(trimmed)) {
        flushParagraph();
        flushList();
        container.appendChild(createElement("div", "sss-assistant-message-subheading", trimmed));
        return;
      }
      const bullet = trimmed.match(/^[•·–-]\s+(.+)$/);
      if (bullet) {
        flushParagraph();
        if (!list) list = createElement("ul", "sss-assistant-message-list");
        list.appendChild(createElement("li", "", bullet[1]));
      } else {
        flushList();
        paragraph.push(line);
      }
    });

    flushParagraph();
    flushList();
  }

  function boot() {
    if (!document.body || document.getElementById(ROOT_ID)) return;
    addStylesheet();
    addLauncherHintCriticalStyles();

    const root = createElement("div", "sss-assistant-root");
    root.id = ROOT_ID;
    root.lang = IS_EN ? "en" : "ko";
    // Keep dynamic FAQ and welcome copy out of search-result snippets.
    root.setAttribute("data-nosnippet", "");

    const launcher = createElement("button", "sss-assistant-launcher");
    launcher.type = "button";
    launcher.setAttribute("aria-label", TEXT.launcherAria);
    launcher.setAttribute("aria-expanded", "false");
    launcher.setAttribute("aria-controls", "sss-assistant-panel");
    launcher.innerHTML = '<span class="sss-assistant-launcher-halo" aria-hidden="true"></span><img src="/images/optimized/sss-robotics-logo-96.webp" alt="" class="sss-assistant-launcher-logo"><span class="sss-assistant-launcher-dot" aria-hidden="true"></span>';

    const launcherLabel = createElement("span", "sss-assistant-launcher-label is-hidden", TEXT.launcherHint);
    launcherLabel.setAttribute("aria-hidden", "true");

    const panel = createElement("section", "sss-assistant-panel");
    panel.id = "sss-assistant-panel";
    panel.setAttribute("aria-label", TEXT.panelAriaLabel);
    panel.lang = IS_EN ? "en" : "ko";
    panel.hidden = true;
    panel.innerHTML = `
      <header class="sss-assistant-header">
        <div class="sss-assistant-brand-mark"><img src="/images/optimized/sss-robotics-logo-96.webp" alt=""></div>
        <div class="sss-assistant-header-copy">
          <div class="sss-assistant-brand-title"><i aria-hidden="true"></i>SSS ROBOTICS</div>
          <div class="sss-assistant-status">${IS_EN ? "Robotics Research Assistant" : "로봇 연구 지원 어시스턴트"}</div>
        </div>
        <button type="button" class="sss-assistant-close" aria-label="${TEXT.closeAria}">×</button>
      </header>
      <div class="sss-assistant-content">
        <div class="sss-assistant-messages" role="log" aria-live="polite" aria-relevant="additions text"></div>
        <div class="sss-assistant-contact-view" hidden></div>
      </div>
      <section class="sss-assistant-tools" aria-label="${TEXT.toolsAria}">
        <div class="sss-assistant-contact-shortcut">
          <button type="button" class="sss-assistant-contact-cta" aria-label="${TEXT.contactAria}">
            <span class="sss-assistant-contact-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3.5 6.5h17v11h-17z"/><path d="m4 7 8 6 8-6"/></svg></span>
            <span class="sss-assistant-contact-copy"><strong>${TEXT.contactButton}</strong><small>${TEXT.contactButtonDetail}</small></span>
            <span class="sss-assistant-contact-arrow" aria-hidden="true">↗</span>
          </button>
        </div>
        <div class="sss-assistant-quickbar" aria-label="${TEXT.quickbarAria}"></div>
      </section>
      <form class="sss-assistant-composer" autocomplete="off">
        <label class="sss-assistant-sr-only" for="sss-assistant-question">${TEXT.questionLabel}</label>
        <textarea id="sss-assistant-question" rows="1" wrap="off" maxlength="500" placeholder="${TEXT.inputPlaceholder}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"></textarea>
        <button type="submit" aria-label="${TEXT.sendAria}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 21 3l-5.8 18-3.5-7.2L3 11.5Z"/><path d="m11.7 13.8 4.2-4.2"/></svg></button>
      </form>
      <div class="sss-assistant-footnote">${TEXT.footnote}</div>
    `;

    root.append(launcherLabel, launcher, panel);
    document.body.appendChild(root);

    const closeButton = panel.querySelector(".sss-assistant-close");
    const messages = panel.querySelector(".sss-assistant-messages");
    const contactView = panel.querySelector(".sss-assistant-contact-view");
    const tools = panel.querySelector(".sss-assistant-tools");
    const quickbar = panel.querySelector(".sss-assistant-quickbar");
    const contactShortcut = panel.querySelector(".sss-assistant-contact-shortcut");
    const contactShortcutButton = panel.querySelector(".sss-assistant-contact-cta");
    const composer = panel.querySelector(".sss-assistant-composer");
    const footnote = panel.querySelector(".sss-assistant-footnote");
    const questionInput = panel.querySelector("#sss-assistant-question");
    questionInput.setAttribute("inputmode", "text");
    questionInput.setAttribute("autocomplete", "off");
    questionInput.setAttribute("autocorrect", "off");
    questionInput.setAttribute("autocapitalize", "off");
    questionInput.setAttribute("spellcheck", "false");
    questionInput.setAttribute("enterkeyhint", "send");
    questionInput.setAttribute("data-form-type", "other");
    questionInput.setAttribute("data-1p-ignore", "true");
    questionInput.setAttribute("data-lpignore", "true");

    // v13: Keep the assistant's composer above the on-screen keyboard.
    // iOS Safari may report the VisualViewport resize only after the keyboard
    // animation (and its predictive-text row) has finished. Android may resize
    // only the visual viewport. We therefore combine focus state, VisualViewport
    // events, and a short stability poll instead of relying on one early resize.
    const visualViewport = window.visualViewport || null;
    const mobileViewportQuery = window.matchMedia("(max-width: 700px)");
    const homeIdleScope = ["/", "/index.html", "/en/", "/en/index.html"].includes(location.pathname);
    let viewportReferenceWidth = window.innerWidth;
    let viewportReferenceHeight = Math.max(
      window.innerHeight,
      document.documentElement.clientHeight || 0,
      visualViewport ? visualViewport.height : 0
    );
    let activeTextField = false;
    let keyboardOpen = false;
    let keyboardPollTimer = null;
    let blurSettleTimer = null;
    let keyboardFocusStartedAt = 0;
    let lastVisibleHeight = visualViewport ? visualViewport.height : window.innerHeight;
    let lastViewportSignature = "";
    let stableViewportSamples = 0;
    let focusedCorrectionFrame = 0;
    let panelCloseTimer = null;
    let assistantHistoryEntry = false;
    let assistantContactHistoryEntry = false;
    let ignoredPopstateEvents = 0;
    let pendingResetConversation = false;
    let assistantScrollSnapshot = null;
    let previousScrollRestoration = null;
    let scrollRestoreTimer = null;
    let menuNavigationTimer = 0;
    let pendingMenuSection = null;
    let scrollRestoreToken = 0;
    let launcherHintTimer = null;
    let pendingTypingTimers = new Set();

    function getVisibleViewport() {
      const vv = visualViewport;
      const height = vv && Number.isFinite(vv.height) && vv.height > 0
        ? vv.height
        : (window.innerHeight || document.documentElement.clientHeight || 1);
      const top = vv && Number.isFinite(vv.offsetTop) ? Math.max(0, vv.offsetTop) : 0;
      const left = vv && Number.isFinite(vv.offsetLeft) ? Math.max(0, vv.offsetLeft) : 0;
      return { height, top, left, bottom: top + height, width: vv ? vv.width : window.innerWidth };
    }

    function writeViewportVariables(visible) {
      // Use the current VisualViewport as the single source of truth. Do not
      // subtract an additional predictive-text reserve: that double-counted
      // keyboard space and caused the panel to jump too high after reopening.
      const layoutHeight = window.innerHeight || document.documentElement.clientHeight || visible.height;
      const usableHeight = activeTextField && mobileViewportQuery.matches
        ? Math.min(visible.height, layoutHeight)
        : visible.height;
      const panelHeight = Math.max(190, usableHeight);
      const panelBottom = visible.top + panelHeight;
      root.style.setProperty("--sss-assistant-visible-height", `${panelHeight}px`);
      root.style.setProperty("--sss-assistant-visible-top", `${visible.top}px`);
      root.style.setProperty("--sss-assistant-visible-left", `${visible.left}px`);
      root.style.setProperty("--sss-assistant-visible-bottom", `${panelBottom}px`);
      root.style.setProperty("--sss-assistant-keyboard-reserve", "0px");
      root.style.setProperty("--sss-assistant-keyboard-extra-reserve", "0px");
    }

    function isEditableField(element) {
      return element instanceof HTMLElement && element.matches(
        'input:not([type="checkbox"]):not([type="hidden"]):not([type="submit"]), textarea'
      );
    }

    function updateKeyboardLayout() {
      const visible = getVisibleViewport();
      const layoutHeight = window.innerHeight || document.documentElement.clientHeight || visible.height;
      const widthChanged = Math.abs(window.innerWidth - viewportReferenceWidth) > 80;
      if (widthChanged && !activeTextField) {
        viewportReferenceWidth = window.innerWidth;
        viewportReferenceHeight = Math.max(layoutHeight, visible.height);
      }

      if (activeTextField && mobileViewportQuery.matches) {
        // Focus arrives before the first keyboard resize on iOS. Do not move
        // the panel until the visible viewport actually shrinks; this avoids
        // applying a stale full-screen height on the first keyboard opening.
        const visualViewportReduced = viewportReferenceHeight - visible.height > 90;
        const layoutViewportReduced = viewportReferenceHeight - layoutHeight > 90;
        if (visualViewportReduced || layoutViewportReduced) {
          keyboardOpen = true;
          root.classList.add("is-keyboard-open");
        } else {
          keyboardOpen = false;
          root.classList.remove("is-keyboard-open");
        }
      } else if (!activeTextField) {
        const viewportRestored = visible.height >= viewportReferenceHeight - 70 || layoutHeight >= viewportReferenceHeight - 70;
        if (viewportRestored) {
          keyboardOpen = false;
          root.classList.remove("is-keyboard-open");
          root.style.setProperty("--sss-assistant-keyboard-extra-reserve", "0px");
          viewportReferenceHeight = Math.max(layoutHeight, visible.height);
        }
      }

      writeViewportVariables(visible);
      lastVisibleHeight = visible.height;
      return visible;
    }

    function keepFocusedFieldVisible() {
      if (!activeTextField || !mobileViewportQuery.matches) return;
      const visible = getVisibleViewport();
      const target = document.activeElement;
      if (!isEditableField(target) || !panel.contains(target)) return;

      // Refresh the viewport CSS variables before measuring. This removes stale
      // dimensions from the previous keyboard cycle before any correction.
      writeViewportVariables(visible);

      if (contactView.contains(target)) {
        requestAnimationFrame(() => {
          const rect = target.getBoundingClientRect();
          const currentViewport = getVisibleViewport();
          const topLimit = currentViewport.top + 60;
          const bottomLimit = currentViewport.bottom - 12;
          if (rect.bottom > bottomLimit) {
            contactView.scrollTop += rect.bottom - bottomLimit;
          } else if (rect.top < topLimit) {
            contactView.scrollTop -= topLimit - rect.top;
          }
        });
      } else if (target === questionInput) {
        // The panel now follows the actual visible viewport; no synthetic
        // 48px reserve or accumulated per-focus offset is needed.
        messages.scrollTop = messages.scrollHeight;
      }

      // Restore only the page behind the fixed assistant, never its own scroller.
      if (assistantScrollSnapshot && Math.abs((window.scrollY || 0) - assistantScrollSnapshot.y) > 2) {
        window.scrollTo(assistantScrollSnapshot.x, assistantScrollSnapshot.y);
      }
    }

    function queueFocusedFieldCorrection() {
      if (focusedCorrectionFrame) return;
      focusedCorrectionFrame = window.requestAnimationFrame(() => {
        focusedCorrectionFrame = 0;
        updateKeyboardLayout();
        keepFocusedFieldVisible();
      });
    }

    function startKeyboardViewportWatch() {
      window.clearTimeout(keyboardPollTimer);
      keyboardFocusStartedAt = Date.now();
      lastViewportSignature = "";
      stableViewportSamples = 0;
      const startedAt = Date.now();
      const maxWatchDuration = 10000;

      const poll = () => {
        const visible = updateKeyboardLayout();
        keepFocusedFieldVisible();
        const signature = [
          Math.round(visible.height),
          Math.round(visible.top),
          Math.round(visible.left),
          Math.round(window.innerHeight)
        ].join(":");
        if (signature === lastViewportSignature) stableViewportSamples += 1;
        else stableViewportSamples = 0;
        lastViewportSignature = signature;

        const elapsed = Date.now() - startedAt;
        // Poll for at least 2.2 seconds to cover delayed iOS Safari viewport
        // updates; stop earlier only after a stable final geometry is observed.
        const stableLongEnough = elapsed >= 4200 && stableViewportSamples >= 24;
        const reachedLimit = elapsed >= maxWatchDuration;
        if (activeTextField && !stableLongEnough && !reachedLimit) {
          keyboardPollTimer = window.setTimeout(poll, 60);
        }
      };
      poll();
    }

    panel.addEventListener("focusin", (event) => {
      if (!isEditableField(event.target)) return;
      if (!activeTextField) {
        viewportReferenceHeight = Math.max(
          window.innerHeight,
          document.documentElement.clientHeight || 0,
          visualViewport ? visualViewport.height : 0,
          lastVisibleHeight
        );
      }
      activeTextField = true;
      keyboardOpen = false;
      root.classList.remove("is-keyboard-open");
      root.style.setProperty("--sss-assistant-keyboard-extra-reserve", "0px");
      window.clearTimeout(blurSettleTimer);
      updateKeyboardLayout();
      startKeyboardViewportWatch();
      // iOS may update the predictive-text row after its first viewport event.
      // Re-measure at several points during the keyboard's settle animation.
      [80, 180, 320, 520, 800, 1150, 1600, 2200, 3000, 4200, 5600].forEach((delay) => {
        window.setTimeout(() => {
          if (!activeTextField || !panel.contains(document.activeElement)) return;
          updateKeyboardLayout();
          keepFocusedFieldVisible();
        }, delay);
      });
    });

    panel.addEventListener("focusout", (event) => {
      if (!isEditableField(event.target)) return;
      window.setTimeout(() => {
        const focused = document.activeElement;
        activeTextField = panel.contains(focused) && isEditableField(focused);
        if (activeTextField) {
          startKeyboardViewportWatch();
          return;
        }
        window.clearTimeout(keyboardPollTimer);
        const settleStarted = Date.now();
        const settle = () => {
          const visible = updateKeyboardLayout();
          const viewportRestored = visible.height >= viewportReferenceHeight - 70;
          if (!viewportRestored && Date.now() - settleStarted < 2600) {
            blurSettleTimer = window.setTimeout(settle, 90);
            return;
          }
          activeTextField = false;
          keyboardOpen = false;
          root.classList.remove("is-keyboard-open");
          viewportReferenceHeight = Math.max(window.innerHeight, visible.height);
          writeViewportVariables({ ...visible, top: 0, bottom: visible.height });
        };
        blurSettleTimer = window.setTimeout(settle, 100);
      }, 80);
    });

    if (visualViewport) {
      const onViewportScroll = () => {
        if (homeIdleScope && panel.hidden && !activeTextField) return;
        queueFocusedFieldCorrection();
      };
      visualViewport.addEventListener("resize", queueFocusedFieldCorrection, { passive: true });
      visualViewport.addEventListener("scroll", onViewportScroll, { passive: true });
      if ("onscrollend" in visualViewport) {
        visualViewport.addEventListener("scrollend", onViewportScroll, { passive: true });
      }
    }
    window.addEventListener("resize", queueFocusedFieldCorrection, { passive: true });
    // A closed homepage panel has no focused field to correct. openPanel()
    // refreshes its viewport synchronously before showing it.
    const onPageScroll = () => {
      if (homeIdleScope && panel.hidden && !activeTextField) return;
      queueFocusedFieldCorrection();
    };
    window.addEventListener("scroll", onPageScroll, { passive: true, capture: true });
    panel.addEventListener("input", (event) => {
      if (!isEditableField(event.target)) return;
      queueFocusedFieldCorrection();
      window.setTimeout(() => {
        updateKeyboardLayout();
        keepFocusedFieldVisible();
      }, 90);
    }, true);
    window.addEventListener("orientationchange", () => {
      window.setTimeout(() => {
        const visible = getVisibleViewport();
        viewportReferenceWidth = window.innerWidth;
        if (!activeTextField) viewportReferenceHeight = Math.max(window.innerHeight, visible.height);
        queueFocusedFieldCorrection();
      }, 300);
    }, { passive: true });

    let scrollCorrectionTimer = null;
    function scrollMessages() {
      // Wait for message/link layout and any in-progress keyboard resize before
      // positioning the transcript. Never scroll the document behind the panel.
      const alignTranscript = () => {
        messages.scrollTop = messages.scrollHeight;
      };
      window.requestAnimationFrame(() => {
        alignTranscript();
        window.requestAnimationFrame(alignTranscript);
      });
      window.clearTimeout(scrollCorrectionTimer);
      scrollCorrectionTimer = window.setTimeout(alignTranscript, keyboardOpen ? 260 : 140);
    }

    function addMessage(text, who) {
      const row = createElement("div", `sss-assistant-message-row is-${who} is-entering`);
      if (who === "bot") {
        const avatar = createElement("div", "sss-assistant-mini-logo");
        const image = document.createElement("img");
        image.src = "/images/optimized/sss-robotics-logo-96.webp";
        image.alt = "";
        avatar.appendChild(image);
        row.appendChild(avatar);
      }
      const bubble = createElement("div", "sss-assistant-bubble");
      const meta = createElement("div", "sss-assistant-message-meta", who === "bot" ? "ASSISTANT" : "YOU");
      const body = createElement("div", "sss-assistant-message-text");
      renderMessageBody(body, text);
      bubble.append(meta, body);
      row.appendChild(bubble);
      messages.appendChild(row);
      scrollMessages();
      return row;
    }

    function addThinkingMessage() {
      const row = addMessage("", "bot");
      row.classList.add("is-thinking");
      const body = row.querySelector(".sss-assistant-message-text");
      const indicator = createElement("span", "sss-assistant-thinking-indicator");
      indicator.setAttribute("role", "status");
      indicator.setAttribute("aria-label", IS_EN ? "Preparing a response" : "답변을 준비하고 있습니다");
      indicator.innerHTML = '<i></i><i></i><i></i>';
      body.appendChild(indicator);
      scrollMessages();
      return row;
    }

    function resolveThinkingMessage(row, text) {
      if (!row || !row.isConnected) return row;
      const body = row.querySelector(".sss-assistant-message-text");
      if (!body) return row;
      body.replaceChildren();
      renderMessageBody(body, text);
      row.classList.remove("is-thinking");
      scrollMessages();
      return row;
    }

    function respondWithThinking(question, answer, afterResolve) {
      // Give the visitor's message a clear visual lead before the assistant
      // reacts. The thinking bubble is a separate later event, not simultaneous.
      addMessage(question, "user");
      let thinkingRow = null;
      const reactionPause = 300 + Math.floor(Math.random() * 140);
      const reactionTimer = window.setTimeout(() => {
        pendingTypingTimers.delete(reactionTimer);
        thinkingRow = addThinkingMessage();
        const thinkingPause = 720 + Math.floor(Math.random() * 430);
        const answerTimer = window.setTimeout(() => {
          pendingTypingTimers.delete(answerTimer);
          const answerRow = resolveThinkingMessage(thinkingRow, answer);
          if (typeof afterResolve === "function") afterResolve(answerRow);
        }, thinkingPause);
        pendingTypingTimers.add(answerTimer);
      }, reactionPause);
      pendingTypingTimers.add(reactionTimer);
      return null;
    }

    function appendMessageLink(row, label, href, external = false) {
      const body = row.querySelector(".sss-assistant-message-text");
      const link = createElement("a", "sss-assistant-inline-link", label);
      link.href = href[0] === "#" ? home + href : href;
      if (href[0] === "#") link.addEventListener("click", event => openHomeSection(event, href.slice(1)));
      if (external) {
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }
      body.appendChild(link);
      scrollMessages();
      return link;
    }

    function addSocialLinks(existingRow = null) {
      const row = existingRow || addMessage(TEXT.socialIntro, "bot");
      const body = row.querySelector(".sss-assistant-message-text");
      const list = createElement("div", "sss-assistant-social-links");
      const channels = [
        ["YouTube", "@sssrobotics", "https://www.youtube.com/@sssrobotics"],
        ["GitHub", "@acestarkzip", "https://github.com/acestarkzip"],
        ["Instagram", "@sssrobotics_global", "https://www.instagram.com/sssrobotics_global/"],
        ["Threads", "@sssrobotics_global", "https://www.threads.net/@sssrobotics_global"],
        ["X", "@sssrobotics", "https://x.com/sssrobotics"],
        ["TikTok", "@sssrobotics", "https://www.tiktok.com/@sssrobotics"]
      ];
      channels.forEach(([name, handle, href]) => {
        const link = createElement("a", "sss-assistant-social-link");
        link.href = href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        const title = createElement("strong", "", name);
        const account = createElement("span", "", handle);
        const arrow = createElement("span", "sss-assistant-social-arrow", "↗");
        link.append(title, account, arrow);
        list.appendChild(link);
      });
      body.appendChild(list);
      scrollMessages();
    }

    function addQuickActions() {
      quickbar.replaceChildren();

      const actions = [
        {
          label: QUICK_ACTIONS[0],
          run: () => {
            const answer = FAQ.find((item) => item.id === "about");
            respondWithThinking(
              QUICK_ACTIONS[0],
              answer.answer,
              (row) => appendMessageLink(row, TEXT.archiveLink, IS_EN ? "/en/archive/" : "#archive")
            );
          }
        },
        {
          label: QUICK_ACTIONS[1],
          run: () => {
            const answer = FAQ.find((item) => item.id === "purpose");
            respondWithThinking(
              QUICK_ACTIONS[1],
              answer.answer,
              (row) => appendMessageLink(row, TEXT.projectsLink, "#projects")
            );
          }
        },
        {
          label: QUICK_ACTIONS[2],
          run: () => respondWithThinking(QUICK_ACTIONS[2], TEXT.socialIntro, (row) => addSocialLinks(row))
        }
      ];

      actions.forEach(({ label, run }) => {
        const button = createElement("button", "sss-assistant-chip", label);
        button.type = "button";
        button.addEventListener("click", () => {
          button.disabled = true;
          window.setTimeout(() => { button.disabled = false; }, 900);
          run();
        });
        quickbar.appendChild(button);
      });
    }

    function isContactIntent(question) {
      const query = normalize(question);
      const contactTerms = IS_EN
        ? ["email", "contact", "contact us", "get in touch", "inquiry", "enquiry", "collaboration", "send a message", "message the lab"]
        : ["이메일", "메일", "문의", "문의하기", "문의남기기", "메일보내기", "메시지보내기", "연락하기", "상담신청", "contact", "getintouch"];
      return contactTerms.some((term) => query.includes(normalize(term)));
    }

    function ask(question) {
      const cleanQuestion = String(question || "").trim();
      if (!cleanQuestion) return;

      if (isContactIntent(cleanQuestion)) {
        addMessage(cleanQuestion, "user");
        showContactForm();
        return;
      }

      const answer = findAnswer(cleanQuestion);
      const response = answer
        ? answer.answer
        : TEXT.unknownAnswer;
      respondWithThinking(cleanQuestion, response, answer?.id === "gallery"
        ? (row) => { if (row?.isConnected) appendMessageLink(row, IS_EN ? "View research gallery" : "갤러리 전체보기", IS_EN ? "/en/gallery/" : "/gallery/"); }
        : undefined);
    }

    function showWelcome() {
      leaveMenu();
      messages.replaceChildren();
      addMessage(TEXT.welcome, "bot");
      contactView.hidden = true;
      messages.hidden = false;
      composer.hidden = false;
      tools.hidden = false;
      quickbar.hidden = false;
      contactShortcut.hidden = false;
      footnote.hidden = false;
      addQuickActions();
    }

    function makeField(labelText, inputName, inputType, placeholder, required) {
      const wrapper = createElement("label", "sss-assistant-field");
      const label = createElement("span", "sss-assistant-field-label", labelText + (required ? " *" : ""));
      const input = inputType === "textarea" ? document.createElement("textarea") : document.createElement("input");
      input.name = inputName;
      input.placeholder = placeholder || "";
      input.setAttribute("autocomplete", "off");
      input.setAttribute("autocorrect", "off");
      input.setAttribute("autocapitalize", "none");
      input.setAttribute("spellcheck", "false");
      input.setAttribute("data-1p-ignore", "true");
      input.setAttribute("data-lpignore", "true");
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

    function showConversationView() {
      leaveMenu();
      if (isEditableField(document.activeElement) && panel.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      contactView.hidden = true;
      messages.hidden = false;
      composer.hidden = false;
      tools.hidden = false;
      quickbar.hidden = false;
      contactShortcut.hidden = false;
      footnote.hidden = false;
      activeTextField = false;
      keyboardOpen = false;
      root.classList.remove("is-keyboard-open");
      root.style.setProperty("--sss-assistant-keyboard-extra-reserve", "0px");
      updateKeyboardLayout();
      scrollMessages();
    }

    function returnToConversation(options = {}) {
      if (options.reset) pendingResetConversation = true;
      if (assistantContactHistoryEntry && !options.fromPopState) {
        history.back();
        return;
      }
      assistantContactHistoryEntry = false;
      if (pendingResetConversation) {
        pendingResetConversation = false;
        showWelcome();
        return;
      }
      showConversationView();
    }

    function pushContactHistoryEntry() {
      if (assistantContactHistoryEntry) return;
      try {
        const state = history.state && typeof history.state === "object" ? history.state : {};
        history.pushState({ ...state, __sssAssistantPanelOpen: true, __sssAssistantContactOpen: true }, "", window.location.href);
        assistantContactHistoryEntry = true;
      } catch (error) {
        assistantContactHistoryEntry = false;
      }
    }

    async function showContactForm(options = {}) {
      if (!options.fromPopState) pushContactHistoryEntry();
      messages.hidden = true;
      composer.hidden = true;
      tools.hidden = true;
      quickbar.hidden = true;
      contactShortcut.hidden = true;
      footnote.hidden = true;
      contactView.hidden = false;
      contactView.replaceChildren();

      const top = createElement("div", "sss-assistant-contact-top");
      const back = createElement("button", "sss-assistant-back", TEXT.backToConversation);
      back.type = "button";
      back.addEventListener("click", () => returnToConversation());
      top.appendChild(back);
      contactView.appendChild(top);

      const heading = createElement("h3", "sss-assistant-contact-title", TEXT.contactTitle);
      const description = createElement("p", "sss-assistant-contact-description", TEXT.contactDescription);
      contactView.append(heading, description);
      const loading=createElement("p","sss-assistant-form-notice",IS_EN?"Checking inquiry service…":"문의 서비스 확인 중…");
      contactView.append(loading);
      let ownService=false,structuredFeedback=false,feedbackDetailsEnabled=false;
      try{const res=await fetch("/api/support/inquiries",{cache:"no-store",signal:AbortSignal.timeout(5000)});const config=await res.json();ownService=res.ok&&config.available===true;structuredFeedback=ownService&&config.structuredFeedback===true;feedbackDetailsEnabled=ownService&&config.feedbackDetails===true;}catch(_){}
      if(!contactView.contains(loading)||contactView.hidden)return;
      loading.remove();
      const ready=ownService||KEY_READY;
      let mode="reply";
      if(ownService)description.textContent=IS_EN?"Leave feedback without contact details, or include an email if you would like a reply.":"답변이 필요 없으면 연락처 없이 의견을 남기고, 회신을 원하시면 이메일을 입력해 주세요.";
      const form = createElement("form", "sss-assistant-contact-form");
      form.noValidate = false;
      const nameField = makeField(ownService?(IS_EN?"Name (optional)":"성함 (선택)"):TEXT.nameLabel, "name", "text", TEXT.namePlaceholder, !ownService);
      const emailField = makeField(ownService?(IS_EN?"Email (optional, for replies)":"이메일 (선택, 회신용)"):TEXT.emailLabel, "email", "email", "name@example.com", !ownService);
      const categoryWrap = createElement("label", "sss-assistant-field");
      categoryWrap.appendChild(createElement("span", "sss-assistant-field-label", `${TEXT.categoryLabel} *`));
      const category = document.createElement("select");
      category.name = "category";
      category.required = true;
      category.setAttribute("autocomplete", "off");
      TEXT.categories.forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        category.appendChild(option);
      });
      categoryWrap.appendChild(category);
      const messageField = makeField(TEXT.messageLabel, "message", "textarea", TEXT.messagePlaceholder, true);
      messageField.classList.add("sss-assistant-field-message");
      if(ownService){messageField.querySelector("textarea").maxLength=4000;nameField.querySelector("input").maxLength=100;emailField.querySelector("input").maxLength=254;}

      const consentLabel = createElement("label", "sss-assistant-consent");
      const consent = document.createElement("input");
      consent.type = "checkbox";
      consent.name = "consent";
      consent.required = true;
      const ownConsent=IS_EN?"I agree to processing my optional name/email, inquiry type and message for inquiry handling, with retention for up to 90 days.":"문의 처리를 위해 선택 입력한 이름·이메일, 문의 유형·내용을 최대 90일간 처리하는 데 동의합니다.";
      const consentText = createElement("span", "", ownService?ownConsent:TEXT.consent);
      const privacyPolicyLink = createElement("a", "sss-assistant-privacy-link", IS_EN ? "Privacy Policy" : "개인정보처리방침");
      privacyPolicyLink.href = IS_EN ? "/en/privacy/" : "/privacy/";
      privacyPolicyLink.target = "_blank";
      privacyPolicyLink.rel = "noopener noreferrer";
      consentText.appendChild(document.createTextNode(" "));
      consentText.appendChild(privacyPolicyLink);
      consentLabel.append(consent, consentText);

      const overseasConsentLabel = createElement("label", "sss-assistant-consent");
      const overseasConsent = document.createElement("input");
      overseasConsent.type = "checkbox";
      overseasConsent.name = "overseas_transfer_consent";
      overseasConsent.required = true;
      const ownOverseas=IS_EN?"I agree to overseas processing by Cloudflare (Workers and D1) for inquiry handling. See the privacy policy for details. You may decline, but cannot submit this form.":"문의 접수를 위한 Cloudflare(Workers·D1)의 국외 처리에 동의합니다. 자세한 내용은 개인정보처리방침을 확인해 주세요. 거부할 수 있으나 양식 제출은 제한됩니다.";
      const overseasConsentText = createElement("span", "", ownService?ownOverseas:TEXT.overseasConsent);
      overseasConsentLabel.append(overseasConsent, overseasConsentText);

      const honeypot = document.createElement("input");
      honeypot.type = "checkbox";
      honeypot.name = "botcheck";
      honeypot.tabIndex = -1;
      honeypot.autocomplete = "off";
      honeypot.setAttribute("aria-hidden", "true");
      honeypot.className = "sss-assistant-honeypot";

      const notice = createElement(
        "p",
        `sss-assistant-form-notice${ready ? "" : " is-pending"}`,
        ownService?(IS_EN?"Do not include passwords or sensitive personal information.":"비밀번호나 민감한 개인정보는 입력하지 마세요."):ready ? TEXT.noticeReady : TEXT.noticePending
      );
      notice.setAttribute("aria-live", "polite");

      const submit = createElement("button", "sss-assistant-submit", ready ? TEXT.submit : TEXT.submitPending);
      submit.type = "submit";
      submit.disabled = !ready;

      form.append(nameField, emailField, categoryWrap, messageField, consentLabel, overseasConsentLabel, honeypot, notice, submit);
      if(structuredFeedback){
        const choiceGroup=createElement("div","sss-assistant-mode-choice");
        choiceGroup.style.cssText="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 14px";
        const feedbackBtn=createElement("button","sss-assistant-submit",IS_EN?"Quick feedback":"익명 피드백");
        const replyBtn=createElement("button","sss-assistant-submit",IS_EN?"Request a reply":"답변이 필요한 문의");
        const feedbackField=createElement("label","sss-assistant-field");
        feedbackField.appendChild(createElement("span","sss-assistant-field-label",IS_EN?"Feedback topic":"피드백 유형"));
        const feedbackSelect=document.createElement("select");feedbackSelect.name="feedback";
        const rows=[["useful","콘텐츠가 유용합니다.","The content is useful.",[["articles","기술 아카이브","Technical articles"],["examples","코드 예제","Code examples"],["explanations","개념 설명","Concept explanations"]]],["more-tutorials","기술 자료가 더 필요합니다.","More tutorials are needed.",[["simulation","Isaac Sim 및 시뮬레이션","Isaac Sim / simulation"],["openusd","OpenUSD","OpenUSD"],["ros","ROS 2","ROS 2"],["physical","Physical AI 및 강화학습","Physical AI / reinforcement learning"]]],["navigation","메뉴 및 탐색 개선이 필요합니다.","Navigation needs improvement.",[["menu","메뉴 구성","Menu structure"],["search","검색 기능","Search"],["archive","아카이브 탐색","Archive navigation"]]],["mobile","모바일 화면 개선이 필요합니다.","The mobile layout needs improvement.",[["layout","화면 배치 및 간격","Layout and spacing"],["keyboard","키보드 및 입력창","Keyboard and input"],["readability","텍스트 가독성","Text readability"]]],["bug","홈페이지 오류 개선이 필요합니다.","A website issue needs attention.",[["links","링크 오류","Broken links"],["login","로그인 및 계정","Login or account"],["community","커뮤니티","Community"],["contact","문의 양식","Inquiry form"]]],["performance","성능 개선이 필요합니다.","Performance needs improvement.",[["loading","첫 페이지 로딩","Initial page load"],["scroll","스크롤 및 애니메이션","Scrolling and animations"],["images","이미지 로딩","Image loading"],["assistant","챗봇 실행 및 응답","Assistant response or opening"],["archive","아카이브 로딩","Archive loading"]]]];
        for(const [id,ko,en] of [["","유형을 선택해 주세요","Select a topic"],...rows]){
          const opt=document.createElement("option");opt.value=id;opt.textContent=IS_EN?en:ko;feedbackSelect.append(opt);
        }
        const detailField=createElement("label","sss-assistant-field");
        detailField.append(createElement("span","sss-assistant-field-label",IS_EN?"Specific area (optional)":"세부 항목 (선택)"));
        const detailSelect=document.createElement("select");detailSelect.name="detail";detailField.append(detailSelect);
        function updateDetail(){
          const options=rows.find(row=>row[0]===feedbackSelect.value)?.[3]||[];
          const show=feedbackDetailsEnabled&&mode==="feedback"&&options.length>0;
          detailField.hidden=!show;detailField.style.display=show?"":"none";detailSelect.disabled=!show;
          detailSelect.replaceChildren(new Option(IS_EN?"Select an area":"세부 항목을 선택해 주세요",""));
          for(const [id,ko,en] of options)detailSelect.add(new Option(IS_EN?en:ko,id));
        }
        feedbackSelect.addEventListener("change",updateDetail);
        feedbackField.append(feedbackSelect);form.prepend(feedbackField,detailField);
        const privacyHint=createElement("p","sss-assistant-form-notice");
        privacyHint.append(document.createTextNode(IS_EN?"No name, email or free text is collected in this mode. Network/security processing may still occur. ":"이 방식은 이름·이메일·자유 입력 내용을 받지 않습니다. 네트워크 및 보안 처리는 발생할 수 있습니다. "),privacyPolicyLink.cloneNode(true));
        form.insertBefore(privacyHint,notice);
        const fields=[nameField,emailField,categoryWrap,messageField,consentLabel,overseasConsentLabel];
        function setInquiryMode(next){
          mode=next;const feedback=next==="feedback";
          for(const field of fields){field.hidden=feedback;field.style.display=feedback?"none":"";for(const el of field.querySelectorAll("input,textarea,select"))el.disabled=feedback;}
          feedbackField.hidden=!feedback;feedbackField.style.display=feedback?"":"none";feedbackSelect.disabled=!feedback;feedbackSelect.required=feedback;updateDetail();
          privacyHint.hidden=!feedback;privacyHint.style.display=feedback?"":"none";
          emailField.querySelector("input").required=!feedback;
          notice.textContent=feedback?(IS_EN?"Select one topic and send. No individual reply is provided.":"유형을 선택해 전송해 주세요. 개별 답변은 제공되지 않습니다."):(IS_EN?"Do not include passwords or sensitive information.":"비밀번호나 민감한 개인정보는 입력하지 마세요.");
          description.textContent=feedback?(IS_EN?"Send quick feedback without contact information.":"연락처 없이 간편하게 개선 의견을 전달합니다."):(IS_EN?"Enter your email to receive a reply.":"회신받을 이메일과 문의 내용을 입력해 주세요.");
          for(const [btn,active] of [[feedbackBtn,feedback],[replyBtn,!feedback]]){btn.setAttribute("aria-pressed",String(active));btn.style.cssText=active?"min-height:42px;padding:7px;font-size:14px;white-space:normal":"min-height:42px;padding:7px;font-size:14px;white-space:normal;background:#17221a;color:#b9c7b9;border:1px solid #354539";}
        }
        for(const [btn,next] of [[feedbackBtn,"feedback"],[replyBtn,"reply"]]){btn.type="button";btn.addEventListener("click",()=>setInquiryMode(next));choiceGroup.append(btn);}
        contactView.append(choiceGroup);setInquiryMode("feedback");
      }
      contactView.appendChild(form);
      contactView.scrollTop = 0;

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!ready) return;
        if (!form.reportValidity()) return;
        if (honeypot.checked) return;

        submit.disabled = true;
        submit.textContent = TEXT.sending;
        notice.classList.remove("is-error", "is-success");
        notice.textContent = TEXT.sendingNotice;

        const data = new FormData(form);
        data.set("access_key", ACCESS_KEY);
        data.set("subject", `${TEXT.subjectPrefix} - ${category.value}`);
        data.set("from_name", "SSS Robotics Website Assistant");
        data.set("replyto", String(data.get("email") || ""));
        data.set("website_page", window.location.origin + window.location.pathname);
        data.set("consent", TEXT.consentValue + " / " + TEXT.consent);
        data.set("overseas_transfer_consent", TEXT.consentValue + " / " + TEXT.overseasConsent);

        try {
          const response = ownService ? await fetch("/api/support/inquiries",{
            method:"POST",credentials:mode==="feedback"?"omit":"same-origin",headers:{"Content-Type":"application/json","Accept":"application/json"},
            body:JSON.stringify(mode==="feedback"?{mode:"feedback",feedback:String(data.get("feedback")||""),botcheck:honeypot.checked,...(feedbackDetailsEnabled&&data.get("detail")?{detail:String(data.get("detail"))}:{})}:{name:String(data.get("name")||""),email:String(data.get("email")||""),category:category.value,message:String(data.get("message")||""),consent:consent.checked,overseasConsent:overseasConsent.checked,botcheck:honeypot.checked})
          }) : await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            body: data,
            headers: { Accept: "application/json" }
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok || result.success !== true) {
            const detail = result.message || result.body?.message || (IS_EN ? `Email submission failed (HTTP ${response.status})` : `전송에 실패했습니다. (HTTP ${response.status})`);
            throw new Error(detail);
          }
          form.replaceChildren();
          const success = createElement("div", "sss-assistant-form-result is-success");
          success.innerHTML = '<span class="sss-assistant-result-icon" aria-hidden="true">✓</span>';
          success.appendChild(createElement("h3", "", TEXT.successTitle));
          success.appendChild(createElement("p", "", mode==="feedback"?(IS_EN?"Thank you. Your feedback has been received.":"감사합니다. 개선 의견이 접수되었습니다."):ownService?(IS_EN?"Your inquiry has been received. If you provided an email, we can reply there.":"문의가 접수되었습니다. 이메일을 입력하신 경우 해당 주소로 회신드릴 수 있습니다."):TEXT.successText));
          const backToChat = createElement("button", "sss-assistant-submit", TEXT.backToChat);
          backToChat.type = "button";
          backToChat.addEventListener("click", () => returnToConversation({ reset: true }));
          success.appendChild(backToChat);
          form.appendChild(success);
        } catch (error) {
          notice.classList.add("is-error");
          notice.textContent = `${error.message || TEXT.genericError} ${TEXT.retry}`;
          submit.disabled = false;
          submit.textContent = TEXT.resend;
        }
      });
    }

    const LAUNCHER_HINT_IDLE_MS = 3000; // Keep the calm idle pause; the reveal itself now takes about 3 seconds.

    function hideLauncherHint() {
      window.clearTimeout(launcherHintTimer);
      launcherLabel.classList.add("is-hidden");
    }

    function scheduleLauncherHint() {
      window.clearTimeout(launcherHintTimer);
      launcherLabel.classList.add("is-hidden");
      if (!panel.hidden || document.hidden) return;
      launcherHintTimer = window.setTimeout(() => {
        if (panel.hidden && !document.hidden && !root.classList.contains("is-open")) {
          launcherLabel.classList.remove("is-hidden");
        }
      }, LAUNCHER_HINT_IDLE_MS);
    }

    function handlePageActivity() {
      if (panel.hidden) scheduleLauncherHint();
      else hideLauncherHint();
    }

    function captureAssistantPagePosition() {
      window.clearTimeout(scrollRestoreTimer);
      scrollRestoreTimer = null;
      scrollRestoreToken += 1;
      // Preserve the original browser setting if the panel is reopened before
      // a previous close has completed its deferred scroll restoration.
      if (!assistantScrollSnapshot) {
        previousScrollRestoration = "scrollRestoration" in history ? history.scrollRestoration : null;
      }
      assistantScrollSnapshot = { x: window.scrollX || 0, y: window.scrollY || 0 };
      if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    }

    function restoreAssistantPagePosition() {
      window.clearTimeout(scrollRestoreTimer);
      scrollRestoreToken += 1;
      assistantScrollSnapshot = null;
      scrollRestoreTimer = null;
      if (previousScrollRestoration && "scrollRestoration" in history) history.scrollRestoration = previousScrollRestoration;
      previousScrollRestoration = null;
    }

    function pushAssistantHistoryEntry() {
      if (assistantHistoryEntry) return;
      try {
        captureAssistantPagePosition();
        const currentState = history.state && typeof history.state === "object" ? history.state : {};
        history.pushState({ ...currentState, __sssAssistantPanelOpen: true }, "", window.location.href);
        assistantHistoryEntry = true;
      } catch (error) {
        // History interception is optional; restore the browser setting if it fails.
        assistantHistoryEntry = false;
        restoreAssistantPagePosition();
      }
    }

    function finishPanelClose() {
      window.clearTimeout(panelCloseTimer);
      panel.hidden = true;
      panel.classList.remove("is-closing", "is-opening", "is-visible");
      root.classList.remove("is-open", "is-closing");
      launcher.setAttribute("aria-expanded", "false");
      launcher.classList.remove("is-open");
      restoreAssistantPagePosition();
      scheduleLauncherHint();
      if (pendingMenuSection) {
        const target = pendingMenuSection;
        pendingMenuSection = null;
        window.clearTimeout(menuNavigationTimer);
        // Keep a short gap after the close paint and same-page history traversal.
        menuNavigationTimer = window.setTimeout(() => {
          menuNavigationTimer = 0;
          if (panel.hidden && target.isConnected) navigateHomeSection(target);
        }, 90);
      }
    }

    function openPanel() {
      window.clearTimeout(menuNavigationTimer);
      menuNavigationTimer = 0;
      pendingMenuSection = null;
      window.clearTimeout(panelCloseTimer);
      if (!panel.hidden && !panel.classList.contains("is-closing")) return;

      // Establish the final open geometry while the panel is still visually
      // hidden. This prevents the panel from jumping as its height/bottom and
      // the launcher size change at the same time as the entrance motion.
      showMenu();
      panel.hidden = false;
      panel.classList.remove("is-closing", "is-opening", "is-visible");
      root.classList.remove("is-closing");
      root.classList.add("is-open");
      launcher.setAttribute("aria-expanded", "true");
      launcher.classList.add("is-open");
      hideLauncherHint();
      updateKeyboardLayout();
      pushAssistantHistoryEntry();

      // v17: Paint the compact entrance state first, then transition to the
      // settled panel on the next frame for a crisp, single-pass motion.
      panel.classList.add("is-opening");
      void panel.offsetHeight;
      window.requestAnimationFrame(() => {
        if (!panel.hidden && !panel.classList.contains("is-closing")) {
          panel.classList.remove("is-opening");
          panel.classList.add("is-visible");
        }
      });
      // No autofocus: the mobile keyboard stays closed until the visitor taps.
    }

    function closePanel(options = {}) {
      if (panel.hidden || panel.classList.contains("is-closing")) return;
      if (panel.contains(document.activeElement) && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      activeTextField = false;
      keyboardOpen = false;
      root.classList.remove("is-keyboard-open");
      root.style.setProperty("--sss-assistant-keyboard-extra-reserve", "0px");
      root.style.setProperty("--sss-assistant-visible-top", "0px");
      root.style.setProperty("--sss-assistant-visible-height", `${window.innerHeight}px`);
      window.clearTimeout(keyboardPollTimer);
      window.clearTimeout(blurSettleTimer);
      if (!options.fromPopState && (assistantHistoryEntry || assistantContactHistoryEntry)) {
        const entriesToRemove = (assistantHistoryEntry ? 1 : 0) + (assistantContactHistoryEntry ? 1 : 0);
        assistantHistoryEntry = false;
        assistantContactHistoryEntry = false;
        // If the inquiry view is open, remove both its nested entry and the
        // assistant entry so the next Back action belongs to the page again.
        if (entriesToRemove > 0) {
          // history.go(-N) emits one popstate for the destination entry,
          // even when it skips multiple same-page assistant entries.
          ignoredPopstateEvents += 1;
          history.go(-entriesToRemove);
        }
      }

      // v17: Keep the panel mounted until the compact exit transition completes.
      panel.classList.remove("is-opening", "is-visible");
      panel.classList.add("is-closing");
      root.classList.add("is-closing");
      window.clearTimeout(panelCloseTimer);
      const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      panelCloseTimer = window.setTimeout(finishPanelClose, reduceMotion ? 40 : 310);
    }

    panel.addEventListener("transitionend", (event) => {
      if (event.target === panel && event.propertyName === "transform" && panel.classList.contains("is-closing")) {
        finishPanelClose();
      }
    });

    window.addEventListener("popstate", () => {
      if (ignoredPopstateEvents > 0) {
        ignoredPopstateEvents -= 1;
        return;
      }
      if (assistantContactHistoryEntry && !panel.hidden) {
        // First Back from the inquiry form returns to the existing conversation
        // without closing the assistant or navigating away from the page.
        assistantContactHistoryEntry = false;
        if (pendingResetConversation) {
          pendingResetConversation = false;
          showWelcome();
        } else {
          showConversationView();
        }
        return;
      }
      if (assistantHistoryEntry && !panel.hidden) {
        assistantHistoryEntry = false;
        restoreAssistantPagePosition();
        closePanel({ fromPopState: true });
      }
    });

    ["scroll", "wheel", "touchstart", "pointerdown", "keydown"].forEach((eventName) => {
      window.addEventListener(eventName, handlePageActivity, { passive: eventName !== "keydown", capture: true });
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) hideLauncherHint();
      else if (panel.hidden) scheduleLauncherHint();
    });

    contactShortcutButton.addEventListener("click", showContactForm);
    launcher.addEventListener("click", () => panel.hidden ? openPanel() : closePanel());
    closeButton.addEventListener("click", closePanel);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !panel.hidden) closePanel();
    });
    questionInput.addEventListener("keydown", (event) => {
      if(event.key==="Enter"&&!event.isComposing&&event.keyCode!==229){
        event.preventDefault();
        if(!event.repeat)composer.requestSubmit();
      }
    });
    composer.addEventListener("submit", (event) => {
      event.preventDefault();
      const value = questionInput.value.trim();
      if (!value) return;
      ask(value);
      questionInput.value = "";
    });


    const menu = createElement("nav", "sss-assistant-menu");
    menu.setAttribute("aria-label", IS_EN ? "Quick navigation" : "빠른 메뉴");
    menu.style.cssText = "";
    const menuTitle = createElement("strong", "", IS_EN ? "How can we help?" : "무엇을 도와드릴까요?");
    menuTitle.className = "sss-menu-title";
    menu.append(menuTitle);
    const backMenu = createElement("button", "", IS_EN ? "← Menu" : "← 메뉴");
    backMenu.type = "button";
    backMenu.style.cssText = "background:transparent;color:inherit;border:0;cursor:pointer;padding:8px";
    closeButton.before(backMenu);
    const home = IS_EN ? "/en/" : "/";
    function navigateHomeSection(target) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const rect = target.getBoundingClientRect();
      const margin = Number.parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
      const padding = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      const max = Math.max(0, document.documentElement.scrollHeight - innerHeight);
      const destination = Math.max(0, Math.min(max, scrollY + rect.top - margin - padding));
      const distance = Math.abs(destination - scrollY);
      // Avoid sweeping through several animated homepage sections on a menu shortcut.
      // Preserve native short-distance motion, anchor spacing and reduced-motion behavior.
      const behavior = reduced ? "instant" : "smooth";
      document.dispatchEvent(new CustomEvent("sss:section-scroll", { detail: target.id })); // stat-countup.js counts on arrival
      target.scrollIntoView({ behavior, block: "start" });
    }
    // Close the panel, then scroll to a homepage section. Elsewhere the link opens the homepage as usual.
    function openHomeSection(event, id) {
      const target = document.getElementById(id);
      if (!target || (location.pathname !== home && location.pathname !== home+"index.html") || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      window.clearTimeout(scrollRestoreTimer);
      scrollRestoreToken += 1;
      assistantScrollSnapshot = null;
      // Keep manual restoration through the same-page history traversal.
      // finishPanelClose restores the original browser setting.
      pendingMenuSection = target;
      closePanel();
    }
    const items = IS_EN ? [["ABOUT","about"],["RESEARCH","domains"],["PROJECTS","projects"],["GALLERY","gallery"],["ARCHIVE","archive"],["CONTACT","contact"],["COMMUNITY","community"]] : [["소개","about"],["연구분야","domains"],["프로젝트","projects"],["갤러리","gallery"],["아카이브","archive"],["문의","contact"],["커뮤니티","community"]];
    function showMenu() {
      if (panel.contains(document.activeElement) && isEditableField(document.activeElement)) document.activeElement.blur();
      panel.classList.add("is-menu-view");
      menu.hidden = false;
      menu.style.display = "grid";
      syncMenuLocation();
      backMenu.hidden = true;
      messages.hidden = contactView.hidden = composer.hidden = tools.hidden = footnote.hidden = true;
      panel.querySelector(".sss-assistant-content").hidden = true;
    }
    function leaveMenu() {
      panel.classList.remove("is-menu-view");
      menu.hidden = true;
      menu.style.display = "none";
      backMenu.hidden = false;
      panel.querySelector(".sss-assistant-content").hidden = false;
    }
    for (const [label,id] of items) {
      const a = createElement("a", "sss-menu-link");
      const symbols = {about:"⌂",domains:"◈",projects:"▦",gallery:"▧",archive:"▤",approach:"◎",future:"↗",community:"♧",contact:"✉"};
      const mark = createElement("span", "sss-menu-icon", symbols[id]);
      mark.setAttribute("aria-hidden","true");
      a.append(createElement("span","",label));
      a.dataset.menuSection = id;
      a.href = id === "community" ? "/community/" + (IS_EN ? "?lang=en" : "") : home + "#" + id;

      a.addEventListener("click", event => {
        openHomeSection(event, id);
      });
      menu.append(a);
    }
    const chat = createElement("button", "", IS_EN ? "Chat with Assistant" : "챗봇과 대화하기");
    chat.type = "button";
    chat.className = "sss-menu-chat";
    chat.addEventListener("click", showConversationView);
    menu.append(chat);
    const login = createElement("button", "sss-menu-link sss-menu-login", IS_EN ? "Login" : "로그인");
    login.type = "button";
    login.addEventListener("click", () => {
      closePanel();
      window.setTimeout(() => {
        const account = document.querySelector("[data-member-auth-link]");
        if (account) account.click();
        else if (typeof window.sssOpenMemberLogin === "function") window.sssOpenMemberLogin("login");
      }, 400);
    });
    menu.append(login);
    login.dataset.menuSection = "account";
    function syncMenuLocation() {
      const route = location.pathname.replace(/^\/en(?=\/|$)/,"").replace(/index\.html$/,"").replace(/\/$/,"") || "/";
      let active = "";
      if (/^\/community(\/|$)/.test(route)) active = "community";
      else if (/^\/gallery(\/|$)/.test(route)) active = "gallery";
      else if (/^\/(account|login|register|signup)(\/|$)/.test(route)) active = "account";
      else if (/^\/(archive|posts|articles)(\/|$)/.test(route) || document.body.classList.contains("archive-page")) active = "archive";
      else if (route === "/") {
        const sections = items.map(([,id])=>({id,el:document.getElementById(id)})).filter(x=>x.el).sort((a,b)=>a.el.getBoundingClientRect().top-b.el.getBoundingClientRect().top);
        active = sections[0]?.id || "about";
        for (const x of sections) if(x.el.getBoundingClientRect().top <= Math.min(160,innerHeight*.25)) active=x.id;
        if(innerHeight+scrollY>=document.documentElement.scrollHeight-4 && sections.length) active=sections[sections.length-1].id;
      } else if (/^\/projects(\/|$)/.test(route)) active="projects";
      const account=document.querySelector("[data-member-auth-link]");
      const signed=account && /^(내 계정|MY ACCOUNT)$/i.test(account.textContent.trim());
      login.textContent=signed?(IS_EN?"My account":"내 계정"):(IS_EN?"Login":"로그인");
      for(const link of menu.querySelectorAll("[data-menu-section]")){
        const selected=link.dataset.menuSection===active;
        link.classList.toggle("sss-menu-current",selected);
        if(selected)link.setAttribute("aria-current",route==="/"?"location":"page");else link.removeAttribute("aria-current");
      }
    }
    let locationQueued=false;
    const scheduleLocation=()=>{
      if(homeIdleScope&&(panel.hidden||menu.hidden))return;
      if(!locationQueued){locationQueued=true;requestAnimationFrame(()=>{locationQueued=false;if(!menu.hidden&&(!homeIdleScope||!panel.hidden))syncMenuLocation();});}
    };
    window.addEventListener("scroll",scheduleLocation,{passive:true});
    window.addEventListener("hashchange",scheduleLocation);
    window.addEventListener("pageshow",scheduleLocation);
    window.addEventListener("resize",scheduleLocation);
    const menuStyle = createElement("style");
    menuStyle.textContent = `
      #${ROOT_ID} .sss-assistant-panel.is-menu-view {height:auto!important;min-height:0!important;max-height:calc(100dvh - 88px)!important;width:min(264px,calc(100vw - 32px))!important;left:auto!important;right:0!important;top:auto!important;}
      #${ROOT_ID} .sss-assistant-menu {padding:10px;overflow:auto;min-height:0;flex:0 1 auto;grid-template-columns:minmax(0,1fr);gap:6px;overscroll-behavior:contain;}
      #${ROOT_ID} .sss-menu-title {grid-column:1/-1;font-size:18px;margin:2px 0 5px;font-weight:700;text-align:center;}
      #${ROOT_ID} .sss-menu-link {display:flex;align-items:center;justify-content:center;text-align:center;min-height:38px;box-sizing:border-box;gap:7px;min-width:0;padding:8px 10px;border:1px solid var(--sss-line);border-radius:9px;background:var(--sss-panel-soft);color:var(--sss-text);text-decoration:none;font-size:14px;font-weight:600;line-height:1.3;}
      #${ROOT_ID} .sss-assistant-header-copy {padding-left:12px;min-width:0;}
      #${ROOT_ID} .sss-assistant-brand-title {position:relative;letter-spacing:.025em;line-height:1.3;}
      #${ROOT_ID} .sss-assistant-brand-title i {position:absolute;left:-12px;top:50%;transform:translateY(-50%);width:6px;height:6px;border-radius:50%;background:var(--sss-accent);box-shadow:0 0 9px var(--sss-accent);}
      #${ROOT_ID} .sss-assistant-status {display:block;font-family:inherit;font-size:11px;line-height:1.4;letter-spacing:0;margin-top:4px;color:#aebdb1;overflow-wrap:normal;}
      #${ROOT_ID} .sss-menu-link.sss-menu-current {position:relative;color:var(--sss-accent);background:#26341c;border-color:#607e34;padding-inline:24px;}
      #${ROOT_ID} .sss-menu-link.sss-menu-current::before {content:"";position:absolute;left:13px;top:50%;transform:translateY(-50%);width:6px;height:6px;border-radius:50%;background:var(--sss-accent);box-shadow:0 0 9px var(--sss-accent);}
      #${ROOT_ID} .sss-menu-link:hover,#${ROOT_ID} .sss-menu-link:focus-visible {border-color:var(--sss-accent);background:#202b19;}
      #${ROOT_ID} .sss-menu-icon {display:grid;place-items:center;flex:0 0 25px;height:25px;border-radius:6px;background:rgba(145,228,0,.09);color:var(--sss-accent);font-size:16px;}
      #${ROOT_ID} .sss-menu-arrow {margin-left:auto;color:var(--sss-muted);}
      #${ROOT_ID} .sss-menu-chat {grid-column:1/-1;padding:11px;border:0;border-radius:9px;background:var(--sss-accent);color:#101608;font-size:14px;font-weight:750;cursor:pointer;margin-top:3px;}
      #${ROOT_ID} .sss-menu-login {width:100%;cursor:pointer;font-family:inherit;border-color:var(--sss-accent);color:var(--sss-accent);background:transparent;}
      #${ROOT_ID} .sss-menu-chat {text-align:center;min-height:40px;}
      @media(max-width:360px){#${ROOT_ID} .sss-menu-link{padding:7px 5px;font-size:14px;}}
    `;
    document.head.append(menuStyle);
    panel.querySelector(".sss-assistant-content").before(menu);
    backMenu.addEventListener("click", () => {
      if (assistantContactHistoryEntry) { returnToConversation(); return; }
      showMenu();
    });
    function dismissMenuOnOutside(event) {
      if (panel.hidden || !panel.classList.contains("is-menu-view") || panel.classList.contains("is-closing")) return;
      if (event.target instanceof Node && root.contains(event.target)) return;
      closePanel();
    }
    document.addEventListener("click", event => { if (event.isTrusted) dismissMenuOnOutside(event); }, true);
    document.addEventListener("wheel", event => {
      if (event.isTrusted && Math.abs(event.deltaY) > Math.abs(event.deltaX)) dismissMenuOnOutside(event);
    }, {capture:true,passive:true});
    let menuGesture = null;
    document.addEventListener("touchstart", event => {
      menuGesture = event.isTrusted && event.touches.length === 1 && !root.contains(event.target) ?
        {x:event.touches[0].clientX,y:event.touches[0].clientY} : null;
    }, {capture:true,passive:true});
    document.addEventListener("touchmove", event => {
      if (!menuGesture || !event.isTrusted || event.touches.length !== 1) return;
      const t=event.touches[0], dx=Math.abs(t.clientX-menuGesture.x), dy=Math.abs(t.clientY-menuGesture.y);
      if (dy >= 24 && dy > dx) { menuGesture=null; dismissMenuOnOutside(event); }
    }, {capture:true,passive:true});
    for (const type of ["touchend","touchcancel"]) document.addEventListener(type,()=>{menuGesture=null;},{passive:true});
    document.addEventListener("keydown", event => {
      if (event.isTrusted && !isEditableField(event.target) && ["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(event.key)) dismissMenuOnOutside(event);
    }, true);
    leaveMenu();

    showWelcome();
    // Start with the invitation hidden, then reveal it after the initial idle delay.
    scheduleLauncherHint();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
