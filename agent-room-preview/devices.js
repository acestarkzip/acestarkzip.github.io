import {previewRequest} from "./preview-api.js";

const panel = document.querySelector("#device-tools");
const status = document.querySelector("#device-status");
const list = document.querySelector("#devices");
const form = document.querySelector("#enroll-device");
const secret = document.querySelector("#device-secret");
const token = document.querySelector("#device-token");
let timer;
let active;
let refreshId = 0;
let panelSession = 0;

async function request(path, body) {
  const options = body === undefined ? { cache: "no-store" } : {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Room-Request": "1" },
    body: JSON.stringify(body),
  };
  const response = await previewRequest(path, options);
  if (!response.ok) {
    throw new Error(response.status === 503 ? "장비 연결을 아직 사용할 수 없습니다." :
      "장비 요청 실패 (" + response.status + ")");
  }
  return response.json();
}

function clearSecret() {
  token.value = "";
  secret.hidden = true;
}

function button(label, listener) {
  const control = document.createElement("button");
  control.type = "button";
  control.textContent = label;
  control.addEventListener("click", async () => {
    control.disabled = true;
    try { await listener(); }
    catch (error) { status.textContent = error.message; }
    finally { control.disabled = false; }
  });
  return control;
}

async function refresh() {
  const id = ++refreshId;
  clearTimeout(timer);
  if (!panel.open) return;
  try {
    const { devices } = await request("/api/devices");
    if (id !== refreshId || !panel.open) return;
    form.hidden = true;
    status.textContent = devices.length ? "" : "등록된 실행 장비가 없습니다.";
    list.replaceChildren();
    for (const device of devices) {
      const row = document.createElement("article");
      row.className = "card";
      const label = document.createElement("p");
      const state = device.revoked_at ? "등록 해제됨" : device.online ? "연결됨" : "연결 대기";
      label.textContent = device.label + " · " + state;
      row.append(label);
      const path = "/api/devices/" + encodeURIComponent(device.id);
      if (!device.revoked_at && !device.preview) {
        if (device.online) row.append(button("통신 확인", async () => {
          const { job } = await request(path + "/probe", {});
          active = { device: device.id, job };
          await refresh();
        }));
        row.append(button("등록 해제", async () => {
          if (!confirm(device.label + "의 연결을 해제할까요?")) return;
          await request(path + "/revoke", {});
          if (active?.device === device.id) active = null;
          clearSecret();
          await refresh();
        }));
      }
      if (active?.device === device.id) {
        const job = active.job;
        const { jobs } = await request(path + "/results", {});
        if (id !== refreshId || !panel.open) return;
        const result = jobs.find(candidate => candidate.id === job);
        const message = document.createElement("small");
        message.textContent = {
          done: "왕복 통신 확인 완료", expired: "통신 확인 시간 초과", failed: "통신 확인 실패",
        }[result?.state] ?? "장비 응답 대기 중";
        row.append(message);
      }
      list.append(row);
    }
  } catch (error) {
    if (id !== refreshId || !panel.open) return;
    form.hidden = true;
    status.textContent = error.message;
  } finally {
    if (id === refreshId && panel.open) timer = setTimeout(refresh, 5000);
  }
}

form.hidden = true;
form.addEventListener("submit", async event => {
  event.preventDefault();
  const submit = form.querySelector("button[type=submit]");
  submit.disabled = true;
  clearSecret();
  const session = panelSession;
  try {
    const result = await request("/api/devices", {
      label: document.querySelector("#device-label").value.trim(),
      os: document.querySelector("#device-os").value,
    });
    if (!panel.open || session !== panelSession) return;
    token.value = result.token;
    secret.hidden = false;
    form.reset();
    await refresh();
  } catch (error) { status.textContent = error.message; }
  finally { submit.disabled = false; }
});
document.querySelector("#hide-device-token").addEventListener("click", clearSecret);
for (const trigger of document.querySelectorAll("[data-device-settings]")) {
  trigger.addEventListener("click", () => {
    panelSession++;
    status.textContent = "연결 상태 확인 중…";
    list.replaceChildren();
    form.hidden = true;
    panel.showModal();
    refresh();
  });
}
panel.addEventListener("close", () => {
  refreshId++;
  clearTimeout(timer);
  clearSecret();
});
