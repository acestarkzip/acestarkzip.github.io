/* SSS Robotics — album pages: the same save/drag limits as the gallery (admin setting; photos are watermarked copies). */
(() => {
  "use strict";
  const doc = document, root = doc.documentElement;
  const protect = { contextmenu: false, longpress: false, drag: false };
  let lastPointer = "mouse";
  const guarded = (e) => e.target instanceof Element && !!e.target.closest(".gx-card-media");
  doc.addEventListener("pointerdown", (e) => { lastPointer = e.pointerType; }, { passive: true, capture: true });
  doc.addEventListener("contextmenu", (e) => { if (guarded(e) && (protect.contextmenu || (protect.longpress && lastPointer !== "mouse"))) e.preventDefault(); });
  doc.addEventListener("dragstart", (e) => { if (protect.drag && guarded(e)) e.preventDefault(); });
  // A video links to its own page (for search and sharing), but a plain tap plays it in the viewer.
  doc.addEventListener("click", (e) => {
    const link = e.target instanceof Element && e.target.closest("a[data-viewer]");
    if (!link || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    location.assign(link.dataset.viewer);
  });
  fetch("/api/gallery/config").then((r) => (r.ok ? r.json() : null)).then((c) => {
    const p = c && c.protect;
    if (!p || p.enabled !== true) return;
    protect.contextmenu = p.contextmenu === true; protect.longpress = p.longpress === true; protect.drag = p.drag === true;
    root.classList.toggle("gx-protect-callout", protect.longpress);
    root.classList.toggle("gx-protect-shield", protect.longpress || protect.contextmenu);
  }).catch(() => {});
})();
