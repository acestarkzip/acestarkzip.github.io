import {previewRequest} from "./preview-api.js";

const $ = id => document.getElementById(id);
const agents = {
  gpt: {name: "GPT", glyph: "G", url: "https://chatgpt.com/"},
  codex: {name: "Codex", glyph: "Cx", url: "https://chatgpt.com/codex"},
  claude: {name: "Claude", glyph: "Cl", url: "https://claude.ai/"},
  gemini: {name: "Gemini", glyph: "✦", url: "https://gemini.google.com/"}
};
const modes = {chat: "일반 대화", discussion: "에이전트 토론", research: "리서치", engineering: "엔지니어링"};
const runErrors = {
  provider_unavailable: "자동 호출 미설정",
  daily_limit: "단톡방 일일 호출 한도 도달",
  quota: "공급자 호출 한도 도달",
  provider_auth: "공급자 인증 또는 권한 오류",
  model_unavailable: "설정한 모델 사용 불가",
  provider_timeout: "공급자 응답 시간 초과",
  interrupted: "응답 처리 중단",
  provider_failure: "공급자 응답 실패",
  device_unavailable: "실행 장비 연결 끊김",
  device_cli_failed: "장비 CLI 실행 실패"
};
const time = new Intl.DateTimeFormat("ko-KR", {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"});
const chat = $("chat");
let roomList = [];
let busy = false;
let pending = null;
let historyTimer;
let historyRequest;
let transcriptSnapshot;
const locationNames = {macos: "MacBook", linux: "Ubuntu", cloud: "Cloud", auto: "자동 선택"};
const locationButtons = [...document.querySelectorAll("[data-location]")];
let activeLocation;
let roomRequest = 0;
let locationRequest = 0;
let onlineDevices = [];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function avatar(id) {
  const node = element("span", "avatar", agents[id].glyph);
  node.setAttribute("aria-hidden", "true");
  return node;
}

function showError(error, id = "error") {
  const node = $(id);
  node.textContent = error?.message ?? "";
  node.hidden = !error;
}

async function api(path, {body, signal} = {}) {
  const options = {cache: "no-store", signal};
  if (body !== undefined) {
    options.method = "POST";
    options.headers = {"Content-Type": "application/json", "X-Room-Request": "1"};
    options.body = JSON.stringify(body);
  }
  const response = await previewRequest(path, options);
  if (response.redirected || [401, 403].includes(response.status)) {
    throw Error("Cloudflare Access 로그인 상태를 확인한 뒤 새로고침해 주세요.");
  }
  if (!response.ok) {
    const failure = await response.json().catch(() => ({}));
    if (failure?.error === "device_unavailable") {
      throw Error("선택한 장비가 연결되어 있는지, 해당 에이전트를 실행할 수 있는지 확인해 주세요.");
    }
    throw Error("요청에 실패했습니다 (" + response.status + "). 잠시 후 다시 시도해 주세요.");
  }
  return response.json();
}

function renderMessage({author, body, detail, state, timestamp, targets}) {
  const own = author === "owner";
  const article = element("article", "message " + (own ? "user" : author));
  if (state) article.dataset.state = state;
  if (!own) article.append(avatar(author));
  const content = element("div", "message-content");
  const head = element("header", "message-meta");
  head.append(element("span", "message-name", own ? "나" : agents[author].name));
  if (detail) head.append(element("span", "message-detail", detail));
  if (timestamp) {
    const stamp = element("time", "message-detail", time.format(timestamp));
    stamp.dateTime = new Date(timestamp).toISOString();
    head.append(stamp);
  }
  content.append(head, element("div", "message-body", body));
  if (targets?.length) {
    content.append(element("small", "message-targets", targets.map(id => "@" + agents[id].name).join("  ")));
  }
  article.append(content);
  return article;
}

function renderThread(messages, runs) {
  const groups = new Map();
  for (const run of runs) {
    const group = groups.get(run.request_id) ?? [];
    group.push(run);
    groups.set(run.request_id, group);
  }
  const thread = element("div", "thread");
  for (const message of messages) {
    thread.append(renderMessage({
      ...message,
      timestamp: message.created_at,
      detail: message.source === "manual_import" ? "사용자 가져오기 · 미검증" : ""
    }));
    for (const run of groups.get(message.id) ?? []) {
      const label = run.phase === "review" ? "상호 검토" : "응답";
      const model = run.reported_model || run.model;
      let body = runErrors[run.error] ?? "응답 실패";
      if (run.state === "done") body = run.response;
      if (run.state === "running") body = "응답 처리 중…";
      thread.append(renderMessage({
        author: run.agent, body, state: run.state, detail: model ? label + " · " + model : label
      }));
    }
  }
  chat.replaceChildren(thread);
}

function emptyThread(title, description) {
  const node = element("div", "empty-state");
  const icon = element("span", "room-icon", "#");
  icon.setAttribute("aria-hidden", "true");
  node.append(icon, element("h2", "", title));
  if (description) node.append(element("p", "", description));
  chat.replaceChildren(node);
}

function showLocationState(button, label, ready) {
  button.querySelector(".location-status").textContent = label;
  button.disabled = !ready;
  button.dataset.ready = String(ready);
}

async function loadLocations(status) {
  const request = ++locationRequest;
  onlineDevices = [];
  $("location-auto").hidden = true;
  $("location-devices").hidden = true;
  for (const button of locationButtons) showLocationState(button, "연결 확인 중", false);
  if (!status) {
    for (const button of locationButtons) showLocationState(button, "연결 확인 필요", false);
    return;
  }
  showLocationState(locationButtons.find(button => button.dataset.location === "cloud"), "클라우드 단톡방", true);
  const localButtons = locationButtons.filter(button => button.dataset.location !== "cloud");
  if (!status.deviceChat) {
    for (const button of localButtons) showLocationState(button, "장비 실행 미설정", false);
    return;
  }
  try {
    const {devices} = await api("/api/devices");
    if (request !== locationRequest) return;
    onlineDevices = devices.filter(device => device.online && !device.revoked_at);
    for (const button of localButtons) {
      const os = button.dataset.location;
      const ready = onlineDevices.some(device => device.os === os);
      const registered = devices.some(device => device.os === os && !device.revoked_at);
      showLocationState(button, ready ? "연결됨" : registered ? "오프라인" : "등록된 장비 없음", ready);
    }
    $("location-auto").hidden = !onlineDevices.length;
  } catch (error) {
    if (request !== locationRequest) return;
    for (const button of localButtons) showLocationState(button, "연결 상태 확인 실패", false);
    showError(error, "location-error");
  }
}

async function enterLocation(location) {
  activeLocation = location;
  $("location-picker").hidden = true;
  $("room-workspace").hidden = false;
  $("change-location").hidden = false;
  $("current-location").textContent = location.title;
  $("change-location").setAttribute("aria-label", location.label + " · 실행 위치 변경");
  $("change-location").title = location.label + " · 실행 위치 변경";
  showError();
  const previousRoom = $("rooms").value;
  roomList = [];
  $("rooms").replaceChildren(new Option("불러오는 중…", ""));
  $("rooms").disabled = true;
  $("room-list").replaceChildren();
  updateComposer();
  emptyThread("대화를 불러오는 중입니다.");
  chat.dataset.room = "";
  try {
    await updateRooms(previousRoom);
  } catch (error) {
    if (activeLocation !== location || $("room-workspace").hidden) return;
    emptyThread("대화를 불러오지 못했습니다", "잠시 후 새로고침해 주세요.");
    showError(error);
  }
  if (activeLocation === location && !$("room-workspace").hidden) $("room-title").focus();
}

function pickLocation(kind) {
  if (kind === "cloud" || kind === "auto") {
    return enterLocation({route: kind === "auto" ? "auto" : "", title: locationNames[kind], label: locationNames[kind]});
  }
  const devices = onlineDevices.filter(device => device.os === kind);
  const enterDevice = device => enterLocation({route: device.id, title: locationNames[kind], label: device.label});
  if (devices.length === 1) return enterDevice(devices[0]);
  if (!devices.length) return;
  $("location-devices-title").textContent = locationNames[kind] + " 장비 선택";
  $("location-device-list").replaceChildren(...devices.map(device => {
    const button = element("button", "quiet-button", device.label);
    button.type = "button";
    button.addEventListener("click", () => enterDevice(device));
    return button;
  }));
  $("location-devices").hidden = false;
  $("location-devices-title").focus();
}

async function updateStatus() {
  const summary = $("summary");
  let status;
  try {
    status = await api("/api/status");
    const automatic = status.agents.filter(agent => agent.automatic).length;
    summary.dataset.state = "connected";
    summary.textContent = "미리보기";
    $("agent-count").textContent = "자동 호출 " + automatic + " / " + status.agents.length;
    $("agents").replaceChildren(...status.agents.map(({id, automatic}) => {
      const card = element("li", "agent-card " + id);
      const info = element("div");
      const state = element("span", "agent-status", automatic ? "호출 설정됨" : "호출 미설정");
      state.dataset.active = automatic;
      info.append(element("span", "agent-name", agents[id].name), state);
      const link = element("a", "agent-link");
      link.href = agents[id].url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const label = agents[id].name + " 공식 서비스 (새 탭)";
      link.setAttribute("aria-label", label);
      link.title = label;
      card.append(avatar(id), info, link);
      return card;
    }));
  } catch (error) {
    summary.dataset.state = "error";
    summary.textContent = "연결 확인 필요";
    $("agent-count").textContent = "";
    $("agents").replaceChildren(element("li", "muted", "상태를 불러오지 못했습니다."));
    throw error;
  }
  return status;
}

async function updateHistory({toBottom = false} = {}) {
  clearTimeout(historyTimer);
  historyRequest?.abort();
  const room = $("rooms").value;
  if (!room || $("room-workspace").hidden) return;
  const request = new AbortController();
  historyRequest = request;
  try {
    const messages = [];
    const runs = [];
    let after = 0;
    for (let page = 0; page < 10; page++) {
      const data = await api("/api/rooms/" + encodeURIComponent(room) + "/messages?after=" + after, {signal: request.signal});
      messages.push(...data.messages);
      runs.push(...(data.runs ?? []));
      if (data.messages.length < 100) break;
      after = data.messages.at(-1).seq;
    }
    if (request.signal.aborted) return;
    const snapshot = JSON.stringify([messages, runs]);
    if (snapshot !== transcriptSnapshot) {
      const follow = toBottom || transcriptSnapshot === undefined ||
        chat.scrollHeight - chat.scrollTop - chat.clientHeight < 72;
      const position = chat.scrollTop;
      if (messages.length) renderThread(messages, runs);
      else emptyThread("첫 메시지를 보내보세요", "에이전트를 선택하거나 @Gemini처럼 멘션하면 응답을 요청할 수 있습니다.");
      chat.scrollTop = follow ? chat.scrollHeight : position;
      transcriptSnapshot = snapshot;
    }
    const recent = Date.now() - 32000;
    if (!document.hidden && runs.some(run => run.state === "running" || run.state === "done" && run.created_at > recent)) {
      historyTimer = setTimeout(() => updateHistory().catch(showError), 4000);
    }
  } catch (error) {
    if (!request.signal.aborted) throw error;
  }
}

function updateComposer() {
  const room = roomList.find(entry => entry.id === $("rooms").value);
  const hasRoom = Boolean(room);
  $("task").disabled = !hasRoom;
  $("options").disabled = !hasRoom;
  $("change-location").disabled = busy;
  $("send").disabled = !hasRoom || busy;
  $("import").disabled = !hasRoom || busy;
  $("form").setAttribute("aria-busy", String(busy));
}

async function selectRoom(id) {
  const room = roomList.find(entry => entry.id === id);
  $("rooms").value = room?.id ?? "";
  $("room-title").textContent = room?.title ?? "대화";
  $("room-mode").textContent = modes[room?.mode] ?? "";
  $("room-mode").hidden = !room;
  for (const button of $("room-list").querySelectorAll("button")) {
    if (button.value === id) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  }
  updateComposer();
  if (!room || chat.dataset.room !== room.id) {
    chat.dataset.room = room?.id ?? "";
    transcriptSnapshot = undefined;
    if (room) emptyThread("대화를 불러오는 중입니다.");
    else emptyThread("채팅방을 만들어 주세요", "새 채팅방을 만들면 대화를 시작할 수 있습니다.");
  }
  await updateHistory();
}

async function updateRooms(preferred = $("rooms").value) {
  const request = ++roomRequest;
  const location = activeLocation;
  const result = await api("/api/rooms");
  if (request !== roomRequest || activeLocation !== location || $("room-workspace").hidden) return;
  roomList = location.route ? result.rooms.filter(room => room.mode === "chat") : result.rooms;
  const list = $("room-list");
  const picker = $("rooms");
  picker.disabled = !roomList.length;
  if (!roomList.length) {
    list.replaceChildren(element("p", "muted", "채팅방 없음"));
    picker.replaceChildren(new Option("채팅방 없음", ""));
  } else {
    picker.replaceChildren(...roomList.map(room => new Option(room.title, room.id)));
    list.replaceChildren(...roomList.map(room => {
      const button = element("button", "room-nav");
      button.type = "button";
      button.value = room.id;
      const mark = element("span", "", "#");
      mark.setAttribute("aria-hidden", "true");
      button.append(mark, element("span", "", room.title));
      button.addEventListener("click", () => selectRoom(room.id).catch(showError));
      return button;
    }));
  }
  await selectRoom(roomList.some(room => room.id === preferred) ? preferred : roomList[0]?.id);
}

function chooseDispatch(room, targets, route) {
  const dialog = $("consent-dialog");
  const labels = targets.map(id => agents[id].name).join(", ");
  const destination = route ? activeLocation.label + " 경로로 " : "";
  $("consent-text").textContent = destination + labels + "에 이 메시지를 보내겠습니까? " +
    (room.mode === "discussion" ? "토론 모드에서는 답변 일부가 선택된 다른 에이전트에 공유될 수 있습니다. " : "") +
    "비밀정보는 제외해 주세요.";
  dialog.returnValue = "cancel";
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue), {once: true});
  });
}

async function save(payload) {
  if (busy) return false;
  const room = roomList.find(entry => entry.id === $("rooms").value);
  if (!room) throw Error("채팅방을 선택해 주세요.");
  busy = true;
  updateComposer();
  showError();
  try {
    const route = payload.source === "owner" ? activeLocation.route : "";
    const signature = JSON.stringify([room.id, payload, route]);
    if (pending?.signature !== signature) {
      const choice = payload.targets.length ? await chooseDispatch(room, payload.targets, route) : "store";
      if (choice !== "store" && choice !== "dispatch") return false;
      pending = {
        signature,
        id: crypto.randomUUID(),
        dispatchConsent: choice === "dispatch" ? "SEND_SELECTED_AGENTS" : undefined
      };
    }
    await api("/api/rooms/" + encodeURIComponent(room.id) + "/messages", {
      body: {
        ...payload, id: pending.id, dispatchConsent: pending.dispatchConsent,
        deviceRoute: pending.dispatchConsent && route ? route : undefined
      }
    });
    pending = null;
    if (payload.source === "owner" && $("task").value === payload.body) $("task").value = "";
    if ($("rooms").value === room.id) await updateHistory({toBottom: true}).catch(showError);
    return true;
  } finally {
    busy = false;
    updateComposer();
  }
}

function setAgentPanel(open) {
  $("agent-panel").dataset.open = open;
  $("toggle-agents").setAttribute("aria-expanded", String(open));
}

$("toggle-agents").addEventListener("click", () => {
  setAgentPanel($("toggle-agents").getAttribute("aria-expanded") !== "true");
});
$("device-tools").addEventListener("close", () => {
  if (!$("location-picker").hidden) refresh();
});
for (const button of locationButtons) {
  button.addEventListener("click", () => pickLocation(button.dataset.location));
}
$("location-auto").addEventListener("click", () => pickLocation("auto"));
$("change-location").addEventListener("click", () => {
  clearTimeout(historyTimer);
  historyRequest?.abort();
  $("room-workspace").hidden = true;
  $("change-location").hidden = true;
  $("location-picker").hidden = false;
  $("location-title").focus();
  refresh();
});
document.addEventListener("click", event => {
  if (!event.target.closest("#agent-panel, #toggle-agents")) setAgentPanel(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && $("toggle-agents").getAttribute("aria-expanded") === "true") {
    setAgentPanel(false);
    $("toggle-agents").focus();
  }
});
document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => button.closest("dialog").close());
});
$("form").addEventListener("submit", event => {
  event.preventDefault();
  const body = $("task").value;
  if (!body.trim()) {
    showError(Error("메시지 내용을 입력해 주세요."));
    return;
  }
  const selected = [...document.querySelectorAll('input[name="agent"]:checked')].map(input => input.value);
  const mentioned = [...body.matchAll(/(?:^|[^\p{L}\p{N}_])@(gpt|codex|claude|gemini)(?![\p{L}\p{N}_])/giu)]
    .map(match => match[1].toLowerCase());
  save({source: "owner", author: "owner", body, targets: [...new Set([...selected, ...mentioned])]}).catch(showError);
});

$("import").addEventListener("click", () => {
  showError(null, "import-error");
  $("import-dialog").showModal();
});
$("import-form").addEventListener("submit", async event => {
  event.preventDefault();
  const body = $("import-body").value;
  if (!body.trim()) {
    showError(Error("응답 내용을 입력해 주세요."), "import-error");
    return;
  }
  showError(null, "import-error");
  try {
    const saved = await save({source: "manual_import", author: $("import-author").value, body, targets: []});
    if (saved) {
      $("import-dialog").close();
      $("import-form").reset();
    }
  } catch (error) {
    showError(error, "import-error");
  }
});

$("newroom").addEventListener("click", () => {
  showError(null, "room-error");
  const mode = $("room-type");
  mode.disabled = Boolean(activeLocation.route);
  if (mode.disabled) mode.value = "chat";
  $("room-dialog").showModal();
});
$("room-form").addEventListener("submit", async event => {
  event.preventDefault();
  const title = $("room-name").value.trim();
  if (!title) {
    showError(Error("채팅방 이름을 입력해 주세요."), "room-error");
    return;
  }
  const submit = event.submitter;
  submit.disabled = true;
  showError(null, "room-error");
  const id = crypto.randomUUID();
  try {
    await api("/api/rooms", {body: {id, title, mode: $("room-type").value}});
    $("room-dialog").close();
    $("room-form").reset();
    await updateRooms(id).catch(showError);
  } catch (error) {
    showError(error, "room-error");
  } finally {
    submit.disabled = false;
  }
});

async function refresh() {
  $("refresh").disabled = true;
  showError();
  showError(null, "location-error");
  const choosing = !$("location-picker").hidden;
  try {
    if (choosing) {
      let status;
      try {
        status = await updateStatus();
      } catch (error) {
        showError(error, "location-error");
      }
      await loadLocations(status);
    } else {
      const results = await Promise.allSettled([updateStatus(), updateRooms()]);
      const failure = results.find(result => result.status === "rejected");
      if (failure && !$("room-workspace").hidden) {
        if (!transcriptSnapshot) emptyThread("대화를 불러오지 못했습니다", "로그인 상태를 확인하고 새로고침해 주세요.");
        showError(failure.reason);
      }
    }
  } finally {
    $("refresh").disabled = false;
  }
}
$("refresh").addEventListener("click", refresh);
$("rooms").addEventListener("change", event => selectRoom(event.target.value).catch(showError));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !$("room-workspace").hidden) updateHistory().catch(showError);
});
refresh();
