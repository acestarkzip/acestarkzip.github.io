// Plays the phone-control clip only while it is on screen. The native controls stay available.
(() => {
  "use strict";
  const video = document.querySelector("[data-bk-video]");
  if (!video || !("IntersectionObserver" in window)) return;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = false, own = false;
  // A visitor who pauses the clip keeps it paused.
  video.addEventListener("pause", () => { if (!own) paused = true; own = false; });
  video.addEventListener("play", () => { paused = false; });
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !paused && !motion.matches && navigator.connection?.saveData !== true) video.play().catch(() => {});
    else if (!entry.isIntersecting && !video.paused) { own = true; video.pause(); }
  }, { threshold: 0.4 }).observe(video);
})();
