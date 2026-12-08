// In-memory sample data for the public UI preview.
const devices = [
  {id: "preview-mac", os: "macos", label: "MacBook", online: true, preview: true},
  {id: "preview-ubuntu", os: "linux", label: "Ubuntu", online: true, preview: true}
];
const rooms = [
  {id: "general", title: "General", mode: "chat"},
  {id: "simulation", title: "시뮬레이션 검토", mode: "discussion"}
];
const examples = [
  {id: "example-1", room: "general", seq: 1, author: "owner", source: "owner",
    body: "시뮬레이션 테스트에서 먼저 확인할 항목을 정리해 주세요.", targets: ["gemini"], created_at: Date.now()}
];
const messages = [...examples];
const runs = [{
  request_id: "example-1", agent: "gemini", phase: "initial", state: "done", model: "미리보기",
  response: "로봇 모델, 센서 프레임, 메시지 타임스탬프 순서로 확인해 보세요.",
  created_at: Date.now() - 60000
}];

export async function previewRequest(path, options = {}) {
  if (options.signal?.aborted) throw new DOMException("Request canceled", "AbortError");
  const url = new URL(path, "https://preview.invalid");
  const body = options.body ? JSON.parse(options.body) : undefined;
  if (url.pathname === "/api/status") {
    return Response.json({deviceChat: true, agents: ["gpt", "codex", "claude", "gemini"].map(id => ({id, automatic: id === "gemini"}))});
  }
  if (url.pathname === "/api/devices" && !body) return Response.json({devices});
  if (url.pathname === "/api/rooms") {
    if (body) {
      rooms.push({id: body.id, title: body.title, mode: body.mode});
      return Response.json({id: body.id}, {status: 201});
    }
    return Response.json({rooms});
  }
  const match = url.pathname.match(/^\/api\/rooms\/([^/]+)\/messages$/);
  if (!match) return Response.json({error: "not_found"}, {status: 404});
  const room = decodeURIComponent(match[1]);
  if (body) {
    const alreadySaved = messages.some(message => message.id === body.id);
    if (!alreadySaved) {
      const created_at = Date.now();
      messages.push({...body, room, seq: messages.length + 1, created_at});
      if (body.dispatchConsent) {
        for (const agent of body.targets) {
          runs.push({request_id: body.id, agent, phase: "initial", state: "done", model: "미리보기",
            response: "이 응답은 화면 확인을 위한 예시입니다.", created_at: created_at - 60000});
        }
      }
    }
    return Response.json({id: body.id}, {status: alreadySaved ? 200 : 201});
  }
  const after = Number(url.searchParams.get("after") ?? 0);
  const page = messages.filter(message => message.room === room && message.seq > after).slice(0, 100);
  const ids = new Set(page.map(message => message.id));
  return Response.json({messages: page, runs: runs.filter(run => ids.has(run.request_id))});
}
