(() => {
  "use strict";
  // Static sections survive the homepage's dynamically generated card controls.
  if (!("IntersectionObserver" in window)) return;
  const sections = Array.from(document.querySelectorAll("#about,#approach,#community,#projects,#gallery,#blog,#library"));
  if (!sections.length) return;
  const visible = new Map(sections.map(section => [section, true]));
  const update = section => {
    section.toggleAttribute("data-sss-perf-paused", document.hidden || !visible.get(section));
  };
  const observer = new window.IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!visible.has(entry.target)) continue;
      visible.set(entry.target, entry.isIntersecting);
      update(entry.target);
    }
  }, { rootMargin: "0px", threshold: 0 });
  for (const section of sections) {
    update(section);
    observer.observe(section);
  }
  document.addEventListener("visibilitychange", () => sections.forEach(update));
})();
