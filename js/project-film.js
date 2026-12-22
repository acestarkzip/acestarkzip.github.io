(() => {
  "use strict";
  const root = document.querySelector("[data-project-film]");
  if (!root) return;
  const video = root.querySelector("video");
  const stage = root.querySelector(".sss-promo-stage");
  if (!video || !stage) return;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const connection = navigator.connection;
  let inView = false, active = true, request = null, hover = false, focused = false;
  let ready = document.readyState === "complete";
  function sync() {
    const allowed = ready && active && inView && !document.hidden && !motion.matches &&
      connection?.saveData !== true && !hover && !focused;
    if (!allowed) {
      request = null;
      video.pause();
      return;
    }
    if (!video.getAttribute("src")) video.src = video.dataset.src;
    if (video.paused && !request) {
      const pending = Promise.resolve(video.play());
      request = pending;
      const settle = () => { if (request === pending) request = null; };
      pending.then(settle, settle);
    }
  }
  video.addEventListener("playing", () => video.classList.add("is-playing"));
  video.addEventListener("error", () => video.classList.remove("is-playing"));
  stage.addEventListener("pointerenter", ev => { if (ev.pointerType === "mouse") { hover = true; sync(); } });
  stage.addEventListener("pointerleave", () => { hover = false; sync(); });
  root.addEventListener("focusin", () => { focused = true; sync(); });
  root.addEventListener("focusout", ev => { focused = root.contains(ev.relatedTarget); sync(); });
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", () => { active = false; sync(); });
  window.addEventListener("pageshow", () => { active = true; sync(); });
  motion.addEventListener("change", sync);
  connection?.addEventListener?.("change", sync);
  if (!ready) window.addEventListener("load", () => { ready = true; sync(); }, {once:true});
  if ("IntersectionObserver" in window) new IntersectionObserver(entries => {
    inView = entries[0].isIntersecting && entries[0].intersectionRatio >= .25;
    sync();
  }, {threshold:.25}).observe(stage);
  else inView = true;
  sync();
})();
