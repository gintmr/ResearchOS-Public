export type AiProvider = "codex" | "deepseek";

export type AssistantRequest = {
  task: "panel-edit" | "research-qa" | "research-import";
  prompt: string;
};

export async function requestResearchAssistant(provider: AiProvider, request: AssistantRequest) {
  const endpoint = provider === "codex" ? "http://127.0.0.1:4111/assistant" : "/api/ai-edit";
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
  } catch {
    throw new Error(provider === "codex"
      ? "Codex CLI 本地桥接未运行。请在项目终端重新执行 npm run dev。"
      : "无法连接 DeepSeek API 路由。");
  }
  const payload = await response.json() as { text?: string; error?: string };
  if (!response.ok || !payload.text) throw new Error(payload.error ?? "Research assistant request failed");
  return { text: payload.text };
}
