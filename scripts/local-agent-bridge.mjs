import http from "node:http";
import { runCodexCapture } from "./research-agent-core.mjs";

const host = "127.0.0.1";
const port = 4111;
const baseHeaders = {
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Vary": "Origin",
};
const tasks = new Set(["panel-edit", "research-qa", "research-import"]);

function responseHeaders(request) {
  const origin = request.headers.origin;
  return origin ? { ...baseHeaders, "Access-Control-Allow-Origin": origin } : baseHeaders;
}

function isAllowedOrigin(request) {
  const origin = request.headers.origin;
  return !origin || /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin);
}

const server = http.createServer(async (request, response) => {
  const headers = responseHeaders(request);
  if (!isAllowedOrigin(request)) { response.writeHead(403, baseHeaders); response.end(JSON.stringify({ error: "Only local Research OS pages may call the Codex bridge" })); return; }
  if (request.method === "OPTIONS") { response.writeHead(204, headers); response.end(); return; }
  if (request.method === "GET" && request.url === "/health") { response.writeHead(200, headers); response.end(JSON.stringify({ ok: true, provider: "codex-cli" })); return; }
  if (request.method !== "POST" || request.url !== "/assistant") { response.writeHead(404, headers); response.end(JSON.stringify({ error: "Not found" })); return; }
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 2_000_000) { response.writeHead(413, headers); response.end(JSON.stringify({ error: "Request is too large" })); return; }
  }
  try {
    const body = JSON.parse(raw);
    if (!tasks.has(body.task) || !body.prompt?.trim()) { response.writeHead(400, headers); response.end(JSON.stringify({ error: "a supported task and prompt are required" })); return; }
    const text = await runCodexCapture(body.prompt);
    response.writeHead(200, headers);
    response.end(JSON.stringify({ text }));
  } catch (error) {
    response.writeHead(500, headers);
    response.end(JSON.stringify({ error: error instanceof Error ? error.message : "Codex CLI bridge failed" }));
  }
});

server.listen(port, host, () => process.stdout.write(`Codex CLI bridge ready at http://${host}:${port}\n`));
