import readline from "node:readline/promises";
import process from "node:process";
import { runCodexWorkspace, runDeepSeekWorkspace } from "./research-agent-core.mjs";

const args = process.argv.slice(2);
const providerIndex = args.indexOf("--provider");
let provider = providerIndex >= 0 ? args[providerIndex + 1] : "codex";
if (providerIndex >= 0) args.splice(providerIndex, 2);
if (!new Set(["codex", "deepseek"]).has(provider)) throw new Error("Provider must be codex or deepseek");

async function run(prompt) {
  if (provider === "codex") return runCodexWorkspace(prompt);
  return runDeepSeekWorkspace(prompt);
}

const oneShotPrompt = args.join(" ").trim();
if (oneShotPrompt) {
  await run(oneShotPrompt);
} else {
  const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
  process.stdout.write("Research OS terminal agent\nCommands: /provider codex|deepseek · /status · /help · /exit\n\n");
  while (true) {
    const prompt = (await terminal.question(`research-os [${provider}] › `)).trim();
    if (!prompt) continue;
    if (prompt === "/exit") break;
    if (prompt === "/help") { process.stdout.write("Type a code or dashboard request. The agent can inspect, edit, validate, and reply in this terminal.\n"); continue; }
    if (prompt === "/status") { process.stdout.write(`provider=${provider}\nworkspace=ResearchOS\n`); continue; }
    if (prompt.startsWith("/provider ")) {
      const next = prompt.slice(10).trim();
      if (!new Set(["codex", "deepseek"]).has(next)) { process.stdout.write("Use: /provider codex or /provider deepseek\n"); continue; }
      provider = next;
      process.stdout.write(`Provider switched to ${provider}.\n`);
      continue;
    }
    try { await run(prompt); } catch (error) { process.stderr.write(`\nAgent error: ${error instanceof Error ? error.message : String(error)}\n`); }
    process.stdout.write("\n");
  }
  terminal.close();
}
