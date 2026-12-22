(() => {
  "use strict";
  const root = document.querySelector("[data-project-film]");
  if (!root) return;
  const video = root.querySelector("video");
  const button = root.querySelector("[data-film-toggle]");
  const controls = root.querySelector(".sss-promo-controls");
  if (!video || !button || !controls) return;
  const en = document.documentElement.lang.startsWith("en");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const connection = navigator.connection;
  let inView = false, active = true, userPaused = false, userPlay = false, request = null;
  let ready = document.readyState === "complete";
  function update() {
    const playing = !video.paused && !video.ended;
    button.textContent = playing ? (en ? "Ⅱ  Pause" : "Ⅱ  일시정지") : (en ? "▶  Play" : "▶  재생");
    button.setAttribute("aria-label", playing ? (en ? "Pause BAEKGU video" : "백구 영상 일시정지") : (en ? "Play BAEKGU video" : "백구 영상 재생"));
  }
  function sync() {
    const allowed = ready && active && inView && !document.hidden && !userPaused &&
      (userPlay || (!motion.matches && connection?.saveData !== true));
    if (!allowed) {
      request = null;
      video.pause();
      update();
      return;
    }
    if (!video.getAttribute("src")) video.src = video.dataset.src;
    if (video.paused && !request) {
      const pending = Promise.resolve(video.play());
      request = pending;
      const settle = () => { if (request === pending) request = null; update(); };
      pending.then(settle, settle);
    }
  }
  video.addEventListener("playing", () => { video.classList.add("is-playing"); update(); });
  video.addEventListener("pause", update);
  video.addEventListener("error", () => { video.classList.remove("is-playing"); update(); });
  button.addEventListener("click", () => {
    if (!video.paused) { userPaused = true; userPlay = false; }
    else { userPaused = false; userPlay = true; }
    sync();
  });
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", () => { active = false; sync(); });
  window.addEventListener("pageshow", () => { active = true; sync(); });
  motion.addEventListener("change", sync);
  connection?.addEventListener?.("change", sync);
  if (!ready) window.addEventListener("load", () => { ready = true; sync(); }, {once:true});
  if ("IntersectionObserver" in window) new IntersectionObserver(entries => {
    inView = entries[0].isIntersecting && entries[0].intersectionRatio >= .25;
    sync();
  }, {threshold:.25}).observe(root.querySelector(".sss-promo-stage"));
  else inView = true;
  controls.hidden = false;
  update();
  sync();
})();