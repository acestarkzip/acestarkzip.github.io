/* Book covers for archive posts in the project collection. The homepage and /projects/ share this
   file so a post keeps the same cover on both pages and between visits. */
(() => {
  "use strict";
  const NAMES = ["ivory", "graphite", "cobalt", "sage", "burgundy"];
  const BASE = "/images/optimized/archive-covers/";
  const hash = (text) => {
    let value = 2166136261;
    for (const char of String(text)) value = Math.imul(value ^ char.codePointAt(0), 16777619) >>> 0;
    return (value ^ (value >>> 15)) >>> 0;
  };
  /* Picks one cover per post from its id. Going oldest to newest, a post never repeats the cover of
     the post added just before it, and adding a new post does not change earlier ones. */
  const assign = (items) => {
    const covers = new Map();
    let previous = -1;
    items.filter((item) => item.type === "archive").sort((a, b) => a.addedAt - b.addedAt || a.id.localeCompare(b.id)).forEach((item) => {
      let index = hash(item.id) % NAMES.length;
      if (index === previous) index = (index + 1) % NAMES.length;
      previous = index;
      covers.set(item.id, NAMES[index]);
    });
    return covers;
  };
  const apply = (image, name) => {
    image.sizes = "(max-width: 600px) 85vw, 480px";
    image.srcset = [480, 640, 960].map((width) => BASE + name + "-" + width + ".webp?v=20261214-responsive-v31 " + width + "w").join(", ");
    image.src = BASE + name + ".webp";
  };
  window.SSSProjectCovers = Object.freeze({ assign, apply });
})();
