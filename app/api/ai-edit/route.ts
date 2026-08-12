type AssistantTask = "panel-edit" | "research-qa" | "research-import";

export async function POST(request: Request) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) return Response.json({ error: "DeepSeek editing requires DEEPSEEK_API_KEY on the server." }, { status: 503 });

  const body = await request.json() as { task?: AssistantTask; prompt?: string };
  if (!body.task || !body.prompt?.trim()) return Response.json({ error: "task and prompt are required" }, { status: 400 });

  const response = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL ?? "deepseek-v4-pro",
      messages: [{ role: "user", content: body.prompt }],
      thinking: { type: "enabled", reasoning_effort: "high" },
      response_format: { type: "json_object" },
      max_tokens: 8000,
    }),
  });
  const payload = await response.json() as { choices?: { message?: { content?: string | null } }[]; error?: { message?: string } };
  if (!response.ok) return Response.json({ error: payload.error?.message ?? "DeepSeek request failed" }, { status: response.status });
  const text = payload.choices?.[0]?.message?.content;
  if (!text) return Response.json({ error: "DeepSeek returned no editable proposal." }, { status: 502 });
  return Response.json({ text });
}
