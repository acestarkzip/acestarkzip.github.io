(() => {
  "use strict";
  const KEY = "sss-study-v1";
  const $ = (id) => document.getElementById(id);

  let data = null;
  let state = { done: {}, memo: {}, track: "all" };
  let storageOk = true;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === "object") {
          state.done = p.done && typeof p.done === "object" ? p.done : {};
          state.memo = p.memo && typeof p.memo === "object" ? p.memo : {};
          state.track = typeof p.track === "string" ? p.track : "all";
        }
      }
    } catch (e) { storageOk = false; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { storageOk = false; }
  }

  function el(tag, props, children) {
    const n = document.createElement(tag);
    if (props) for (const k of Object.keys(props)) {
      if (k === "text") n.textContent = props[k];
      else if (k === "class") n.className = props[k];
      else n.setAttribute(k, props[k]);
    }
    (children || []).forEach((c) => c && n.appendChild(c));
    return n;
  }
  function safeUrl(u) {
    try { const x = new URL(u, location.origin); return (x.protocol === "https:" || x.origin === location.origin) ? x.href : "#"; } catch (e) { return "#"; }
  }

  function sorted() {
    const trackIndex = {};
    data.tracks.forEach((t, i) => { trackIndex[t.id] = i; });
    return data.courses.slice().sort((a, b) => (trackIndex[a.track] - trackIndex[b.track]) || (a.order - b.order));
  }

  function renderProgress() {
    const all = data.courses;
    const done = all.filter((c) => state.done[c.id]).length;
    const pct = all.length ? Math.round((done / all.length) * 100) : 0;
    $("progressText").textContent = done + " / " + all.length + " 완료";
    $("progressPercent").textContent = pct + "%";
    $("progressFill").style.width = pct + "%";
    $("progressBar").setAttribute("aria-valuenow", String(pct));
    const next = sorted().find((c) => !state.done[c.id] && c.track !== "cert");
    const box = $("nextBox");
    if (next) {
      box.hidden = false;
      const a = $("nextLink");
      a.textContent = next.title + " ↗";
      a.href = safeUrl(next.url);
    } else {
      box.hidden = true;
    }
  }

  function renderFilters() {
    const wrap = $("filters");
    wrap.textContent = "";
    const items = [{ id: "all", title: "전체" }].concat(data.tracks);
    items.forEach((t) => {
      const b = el("button", { type: "button", role: "tab", "aria-selected": String(state.track === t.id), text: t.title });
      b.addEventListener("click", () => { state.track = t.id; save(); renderFilters(); renderList(); });
      wrap.appendChild(b);
    });
  }

  function card(c) {
    const isDone = !!state.done[c.id];
    const cb = el("input", { type: "checkbox", class: "st-check", id: "cb-" + c.id, "aria-label": c.title + " 완료 표시" });
    cb.checked = isDone;
    cb.addEventListener("change", () => {
      if (cb.checked) state.done[c.id] = Date.now(); else delete state.done[c.id];
      save(); renderProgress(); renderList();
    });
    const meta = el("ul", { class: "st-meta" }, [
      el("li", { class: "lv", text: c.level }),
      el("li", { text: "⏱ " + c.time })
    ].concat((c.skills || []).map((s) => el("li", { text: s }))));
    const head = el("div", { class: "st-row" }, [cb, el("div", null, [el("h3", { class: "st-title", text: c.title }), meta])]);
    const open = el("a", { class: "st-btn primary", href: safeUrl(c.url), target: "_blank", rel: "noopener noreferrer", text: "공식 코스 열기 ↗" });
    const actions = el("div", { class: "st-actions" }, [open]);

    const details = el("details", { class: "st-details" });
    details.appendChild(el("summary", { text: "내 노트와 메모" }));
    if (c.notes && c.notes.length) {
      const ul = el("ul", { class: "st-notes" });
      c.notes.forEach((n) => ul.appendChild(el("li", null, [el("a", { href: safeUrl(n.u), text: n.t })])));
      details.appendChild(ul);
    } else {
      details.appendChild(el("p", { class: "st-meta", text: "아직 연결된 한국어 노트가 없습니다." }));
    }
    const memo = el("textarea", { class: "st-memo", maxlength: "2000", placeholder: "이 코스에서 막힌 점, 배운 점을 적어두세요.", "aria-label": c.title + " 메모" });
    memo.value = state.memo[c.id] || "";
    memo.addEventListener("input", () => { if (memo.value) state.memo[c.id] = memo.value; else delete state.memo[c.id]; save(); });
    details.appendChild(memo);
    if (state.memo[c.id]) details.open = true;

    return el("article", { class: "st-card" + (isDone ? " done" : "") }, [head, actions, details]);
  }

  function renderList() {
    const list = $("courseList");
    list.textContent = "";
    data.tracks.forEach((t) => {
      if (state.track !== "all" && state.track !== t.id) return;
      const courses = sorted().filter((c) => c.track === t.id);
      if (!courses.length) return;
      const section = el("section", null, [
        el("div", { class: "st-track" }, [el("h2", { text: t.title }), el("p", { text: t.desc })])
      ]);
      courses.forEach((c) => section.appendChild(card(c)));
      list.appendChild(section);
    });
  }

  function init() {
    load();
    if (!data.tracks.some((t) => t.id === state.track)) state.track = "all";
    $("updated").textContent = "코스 목록 기준일: " + data.updated + " · 출처: NVIDIA Physical AI Learning";
    renderFilters(); renderProgress(); renderList();
    if (!storageOk) $("updated").textContent += " · 이 브라우저에서는 진도 저장이 제한됩니다.";
    $("resetButton").addEventListener("click", () => {
      if (!confirm("진도와 메모를 모두 지울까요?")) return;
      state = { done: {}, memo: {}, track: "all" };
      save(); renderFilters(); renderProgress(); renderList();
    });
  }

  fetch("/study/courses.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((d) => { data = d; init(); })
    .catch(() => { $("courseList").textContent = "코스 목록을 불러오지 못했습니다. 새로고침해 주세요."; });
})();
