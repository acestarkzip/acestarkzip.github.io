/* SSS Robotics — every page: no image saving by right-click, long press or drag.
   Archive articles: photos open in a viewer that closes with the button, Esc, an outside click or Back.
   This only removes the browser's own save menus; the real protection is the watermark in the photo file. */
(() => {
  "use strict";
  if (window.__sssImageGuard) return;
  window.__sssImageGuard = true;
  const doc = document;
  const MEDIA = "img,picture,video,canvas";
  const GALLERY = ".gx-media,.gx-card-media,.gx-thumb"; // the gallery follows its own switch in the admin centre
  const FIELD = "input,textarea,select,[contenteditable]:not([contenteditable=false])";
  const CONTROL = "a[href],button";
  const elementOf = (event) => (event.target instanceof Element ? event.target : null);

  const style = doc.createElement("style");
  style.textContent = [
    ":is(img,video,canvas):not(:is(" + GALLERY + ") *){-webkit-touch-callout:none;-webkit-user-drag:none;-webkit-user-select:none;user-select:none}",
    ".sss-photo{display:block;position:relative;cursor:zoom-in;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}.sss-photo>img{pointer-events:none}.sss-photo:focus-visible{outline:2px solid #a3e635;outline-offset:3px}",
    "#sss-photo-viewer{position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:none;overflow:hidden}",
    "#sss-photo-viewer .sss-pv-body{position:relative;display:grid;grid-template:minmax(0,1fr) auto/minmax(0,1fr);width:100%;height:100%;background:rgba(5,8,6,.96);color:#eef2ec}#sss-photo-viewer::backdrop{background:rgba(3,6,4,.8)}",
    "#sss-photo-viewer .sss-pv-stage{display:grid;min-width:0;min-height:0;padding:72px max(16px,env(safe-area-inset-right)) 16px max(16px,env(safe-area-inset-left));overflow:hidden;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}",
    "#sss-photo-viewer .sss-pv-frame{margin:auto;cursor:zoom-in}#sss-photo-viewer .sss-pv-frame.is-fixed{cursor:default}#sss-photo-viewer .sss-pv-frame img{display:block;width:100%;height:100%;margin:0;border:0;border-radius:6px;pointer-events:none}",
    "#sss-photo-viewer.is-zoomed .sss-pv-stage{overflow:auto;overscroll-behavior:contain}#sss-photo-viewer.is-zoomed .sss-pv-frame{cursor:zoom-out}",
    "#sss-photo-viewer .sss-pv-tools{position:absolute;z-index:2;top:max(14px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right));display:flex;gap:10px}#sss-photo-viewer .sss-pv-tools button{display:grid;place-items:center;width:48px;height:48px;padding:0;border:1px solid #52673c;border-radius:50%;background:rgba(20,30,22,.92);color:#eef2ec;cursor:pointer}#sss-photo-viewer .sss-pv-tools button:hover{background:#26391a;border-color:#a3e635}#sss-photo-viewer .sss-pv-tools button:focus-visible{outline:2px solid #a3e635;outline-offset:2px}",
    "#sss-photo-viewer .sss-pv-tools svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}",
    "#sss-photo-viewer .sss-pv-caption{margin:0;max-height:24vh;overflow:auto;padding:12px 20px max(16px,env(safe-area-inset-bottom));color:#c3d0be;font-size:14px;line-height:1.6;text-align:center;word-break:keep-all;overflow-wrap:anywhere}#sss-photo-viewer .sss-pv-caption:empty{display:none}",
    // A phone turned sideways: the photo takes the whole height, without margins or caption.
    "@media(orientation:landscape) and (max-height:600px){#sss-photo-viewer .sss-pv-body{background:#000}#sss-photo-viewer .sss-pv-stage{padding:0}#sss-photo-viewer .sss-pv-frame img{border-radius:0}#sss-photo-viewer .sss-pv-caption{display:none}}",
    // The full screen button gives the same photo-only layout on any screen.
    "#sss-photo-viewer.is-full .sss-pv-body{background:#000}#sss-photo-viewer.is-full .sss-pv-stage{padding:0}#sss-photo-viewer.is-full .sss-pv-frame img{border-radius:0}#sss-photo-viewer.is-full .sss-pv-caption{display:none}",
    "html.sss-photo-open{overflow:hidden}"
  ].join("\n");
  doc.head.append(style);

  /* ---------- saving ---------- */
  const mediaAt = (event) => {
    const target = elementOf(event);
    if (!target || target.closest(GALLERY) || target.closest(FIELD)) return false;
    if (target.closest(MEDIA) || target.closest(".sss-photo,#sss-photo-viewer .sss-pv-stage")) return true;
    // An image can sit under a transparent layer. Links and buttons drawn on top of one keep their own menu.
    const control = target.closest(CONTROL);
    return doc.elementsFromPoint(event.clientX, event.clientY).some((el) => el.matches(MEDIA) && (!control || control.contains(el)));
  };
  doc.addEventListener("contextmenu", (event) => { if (mediaAt(event)) event.preventDefault(); }, true);
  doc.addEventListener("dragstart", (event) => {
    const target = elementOf(event);
    if (!target || target.closest(GALLERY) || target.closest("[draggable=true]")) return;
    if (target.closest(MEDIA) || target.querySelector(MEDIA)) event.preventDefault();
  }, true);

  /* ---------- archive photo viewer ---------- */
  const article = doc.body.classList.contains("post-page") && doc.querySelector(".markdown-body");
  if (!article || typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) return;
  const english = /^en/i.test(doc.documentElement.lang);
  const t = english ? { open: "Enlarge photo", close: "Close", full: "Full screen", unfull: "Exit full screen", view: "Photo viewer" } : { open: "사진 크게 보기", close: "닫기", full: "전체 화면", unfull: "전체 화면 종료", view: "사진 뷰어" };
  const make = (tag, className) => { const el = doc.createElement(tag); if (className) el.className = className; return el; };
  const IMAGE_FILE = /\.(?:webp|png|jpe?g|gif|avif)$/i;

  const dialog = make("dialog"), body = make("div", "sss-pv-body"), stage = make("div", "sss-pv-stage"), frame = make("div", "sss-pv-frame"), close = make("button", "sss-pv-close"), fullButton = make("button", "sss-pv-full"), tools = make("div", "sss-pv-tools"), caption = make("p", "sss-pv-caption");
  dialog.id = "sss-photo-viewer";
  dialog.setAttribute("aria-label", t.view);
  close.type = "button"; close.title = t.close; close.setAttribute("aria-label", t.close);
  close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';
  fullButton.type = "button";
  fullButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/></svg>';
  tools.append(fullButton, close);
  stage.append(frame); body.append(tools, stage, caption); dialog.append(body); doc.body.append(dialog);
  const sideways = matchMedia("(orientation:landscape) and (max-height:600px)"), touch = matchMedia("(pointer:coarse)");

  let opener = null, photo = null, ownsEntry = false, fitted = 0, full = 0;
  const layout = () => {
    if (!photo) return;
    const css = getComputedStyle(stage), W = photo.naturalWidth || Number(photo.dataset.w) || 1, H = photo.naturalHeight || Number(photo.dataset.h) || 1;
    const room = { w: stage.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight), h: stage.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) };
    fitted = Math.max(1, Math.min(room.w, room.h * W / H, sideways.matches || dialog.classList.contains("is-full") ? Infinity : W * 2)); // upright, small clips grow only to twice their size
    full = Math.max(W, fitted);
    const zoomable = full > fitted * 1.05, width = dialog.classList.contains("is-zoomed") && zoomable ? full : fitted;
    frame.classList.toggle("is-fixed", !zoomable);
    if (!zoomable) dialog.classList.remove("is-zoomed");
    frame.style.width = width + "px"; frame.style.height = width * H / W + "px";
  };
  // Browsers that allow it also hide the address bar while the phone is sideways (iPhone Safari does not).
  const inFull = () => doc.fullscreenElement === body;
  const leaveFull = () => { if (inFull()) doc.exitFullscreen().catch(() => {}); };
  // Full screen button (same as the gallery): fills the screen and turns the phone's screen sideways for wide photos.
  const setFull = (on) => {
    dialog.classList.toggle("is-full", on);
    dialog.classList.remove("is-zoomed");
    labelFull();
    layout();
  };
  const labelFull = () => {
    const on = inFull() || dialog.classList.contains("is-full");
    fullButton.title = on ? t.unfull : t.full;
    fullButton.setAttribute("aria-label", fullButton.title);
    fullButton.setAttribute("aria-pressed", String(on));
  };
  labelFull();
  fullButton.addEventListener("click", () => {
    if (inFull()) { leaveFull(); return; }
    if (dialog.classList.contains("is-full")) { setFull(false); return; }
    if (!doc.fullscreenEnabled || !body.requestFullscreen) { setFull(true); return; } // iPhone Safari
    body.requestFullscreen({ navigationUI: "hide" }).then(() => {
      setFull(true);
      if (photo && photo.naturalWidth >= photo.naturalHeight) screen.orientation?.lock?.("landscape").catch(() => {});
    }).catch(() => setFull(true));
  });
  doc.addEventListener("fullscreenchange", () => {
    if (inFull()) { labelFull(); return; }
    try { screen.orientation?.unlock?.(); } catch (_) {}
    setFull(false);
  });
  const followRotation = () => {
    if (!dialog.open || !touch.matches) return;
    dialog.classList.remove("is-zoomed");
    layout();
    if (!/^landscape/.test(screen.orientation?.type || "")) leaveFull();
    else if (!inFull() && body.requestFullscreen) body.requestFullscreen({ navigationUI: "hide" }).then(() => { if (!dialog.open) leaveFull(); }).catch(() => {});
  };
  screen.orientation?.addEventListener?.("change", followRotation);
  const show = (img, from) => {
    if (dialog.open) return;
    opener = from;
    photo = make("img"); photo.alt = img.alt; photo.draggable = false; photo.decoding = "async";
    photo.dataset.w = img.getAttribute("width") || img.naturalWidth; photo.dataset.h = img.getAttribute("height") || img.naturalHeight;
    photo.addEventListener("load", layout);
    photo.src = img.src;
    frame.replaceChildren(photo);
    const note = from.closest("figure")?.querySelector("figcaption") || from.closest(".notion-image")?.nextElementSibling;
    caption.textContent = note && note.matches("figcaption,.image-caption") ? note.textContent.trim() : img.alt;
    dialog.classList.remove("is-zoomed");
    history.pushState({ ...history.state, sssPhoto: true }, "", location.href); // so Back closes the photo, not the article
    ownsEntry = true;
    dialog.showModal();
    doc.documentElement.classList.add("sss-photo-open");
    layout();
    followRotation();
    close.focus({ preventScroll: true });
  };
  dialog.addEventListener("close", () => {
    leaveFull();
    setFull(false);
    doc.documentElement.classList.remove("sss-photo-open");
    frame.replaceChildren(); photo = null;
    if (ownsEntry) { ownsEntry = false; if (history.state?.sssPhoto) history.back(); }
    opener?.focus({ preventScroll: true });
  });
  window.addEventListener("popstate", () => { if (dialog.open) { ownsEntry = false; dialog.close(); } });
  new ResizeObserver(layout).observe(stage);
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("keydown", (event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); dialog.close(); } });
  stage.addEventListener("click", (event) => {
    if (!frame.contains(event.target)) { dialog.close(); return; }
    if (frame.classList.contains("is-fixed")) return;
    const box = frame.getBoundingClientRect(), x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
    dialog.classList.toggle("is-zoomed");
    layout();
    stage.scrollTo(frame.offsetLeft + x * frame.offsetWidth - stage.clientWidth / 2, frame.offsetTop + y * frame.offsetHeight - stage.clientHeight / 2);
  });

  article.querySelectorAll("img").forEach((img) => {
    const link = img.closest("a[href]");
    if (link) {
      if (!IMAGE_FILE.test(new URL(link.href, location.href).pathname)) return; // a real link to another page
      link.replaceWith(...link.childNodes); // the bare image file has no way to close it
    }
    const open = make("span", "sss-photo"), css = getComputedStyle(img);
    if (css.display === "inline") open.style.display = "inline-block";
    // The clickable area takes over the photo's own box, so the layout does not move.
    open.style.maxWidth = css.maxWidth;
    open.style.margin = img.style.margin || (css.marginTop + " auto " + css.marginBottom);
    open.tabIndex = 0;
    open.setAttribute("role", "button");
    open.setAttribute("aria-label", t.open + (img.alt ? ": " + img.alt : ""));
    img.replaceWith(open);
    img.style.margin = "0"; img.style.maxWidth = "100%";
    open.append(img);
    open.addEventListener("click", () => show(img, open));
    open.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); show(img, open); } });
  });
})();
