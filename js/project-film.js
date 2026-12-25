(() => {
  "use strict";
  const root = document.querySelector("[data-project-film]");
  if (!root) return;
  const video = root.querySelector("video");
  const stage = root.querySelector(".sss-promo-stage");
  if (!video || !stage) return;
  // Give the film a logical parent in browser history without flashing the collection on entry.
  // Only ordinary same-tab activation is intercepted; new tabs and modified clicks keep normal link behavior.
  const projectPath = document.documentElement.lang.startsWith("en") ? "/en/projects/" : "/projects/";
  const filmLink = stage.querySelector("a.sss-promo-slide");
  const restoreProject = () => {
    // A cached homepage document may be restored for the synthetic project entry.
    // Reload the actual collection at that URL without adding another history entry.
    if (location.pathname === projectPath && history.state?.sssProjectFilmParent) location.reload();
  };
  window.addEventListener("pageshow", restoreProject);
  window.addEventListener("popstate", restoreProject);
  filmLink?.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || (filmLink.target && filmLink.target !== "_self")) return;
    // href is the album page (for search engines and new tabs); a normal click opens the viewer.
    const target = new URL(filmLink.dataset.viewer || filmLink.href, location.origin);
    if (target.origin !== location.origin || !/^\/(?:en\/)?gallery\/$/.test(target.pathname) || !target.searchParams.has("album")) return;
    target.searchParams.set("entry", "project-film");
    try { history.pushState({ sssProjectFilmParent: true }, "", projectPath); }
    catch { return; } // Leave the native album link usable if history is unavailable.
    event.preventDefault();
    location.assign(target.href);
  });
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const connection = navigator.connection;
  let inView = false, active = true, request = null, focused = false;
  let ready = document.readyState === "complete";
  function sync() {
    const allowed = ready && active && inView && !document.hidden && !motion.matches &&
      connection?.saveData !== true && !focused;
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
