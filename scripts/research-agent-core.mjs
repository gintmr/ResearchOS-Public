import { execFile as execFileCallback, spawn } from "node:child_process";
import { constants, existsSync } from "node:fs";
import { access, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFile = promisify(execFileCallback);
export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ignoredParts = new Set([".git", ".next", "dist", "node_modules", "runtime", "uploads"]);
const writableExtensions = new Set([".css", ".html", ".js", ".json", ".jsx", ".md", ".mjs", ".sql", ".ts", ".tsx", ".txt", ".yaml", ".yml"]);
const bundledCodex = "/Applications/ChatGPT.app/Contents/Resources/codex";
const codexExecutable = process.env.CODEX_CLI_PATH || (process.platform === "darwin" && existsSync(bundledCodex) ? bundledCodex : "codex");
const storedTextFormat = "When writing Research OS project data, preserve meaningful GitHub-Flavored Markdown and intentional line breaks in every human-facing string, including experiment cells. Supported syntax includes **bold**, *italic*, ~~strikethrough~~, inline code, fenced code blocks, lists, links, and tables. Never flatten multiline content into one paragraph. Store inline LaTeX as $...$ and display LaTeX as $$...$$, escaping backslashes when the storage format is JSON. Never store raw HTML. Keep JSON itself valid and unfenced; Markdown and LaTeX belong only inside string values.";

try { process.loadEnvFile(path.join(projectRoot, ".env.local")); } catch { /* Environment variables may already be exported. */ }

function safePath(relativePath, writable = false) {
  const resolved = path.resolve(projectRoot, relativePath);
  if (resolved !== projectRoot && !resolved.startsWith(`${projectRoot}${path.sep}`)) throw new Error("Path escapes the Research OS workspace");
  const relative = path.relative(projectRoot, resolved);
  if (relative.split(path.sep).some((part) => ignoredParts.has(part))) throw new Error("Generated or private directories are not available to the agent");
  if (writable && (!writableExtensions.has(path.extname(resolved)) || path.basename(resolved).startsWith(".env"))) throw new Error("This file type is not writable by the DeepSeek agent");
  return resolved;
}

function runCodex(prompt, sandbox, stream) {
  return new Promise((resolve, reject) => {
    const child = spawn(codexExecutable, ["exec", "--ignore-user-config", "--ephemeral", "--skip-git-repo-check", "--sandbox", sandbox, "-C", projectRoot, "--color", "never", "-"], {
      cwd: projectRoot,
      env: process.env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; if (stream) process.stdout.write(chunk); });
    child.stderr.on("data", (chunk) => { stderr += chunk; if (stream) process.stderr.write(chunk); });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) return resolve(stdout.trim());
      const reason = stderr.includes("requires a newer version of Codex")
        ? "The configured Codex model requires a newer CLI. Update Codex or set CODEX_CLI_PATH to a compatible executable."
        : stderr.trim().split("\n").filter(Boolean).at(-1) || `Codex CLI exited with code ${code}`;
      reject(new Error(reason));
    });
    child.stdin.end(prompt);
  });
}

export function runCodexCapture(prompt) {
  return runCodex(prompt, "read-only", false);
}

export function runCodexWorkspace(prompt) {
  const instruction = `You are operating the local Research OS codebase. Inspect the current code before editing. Make only changes requested by the user, preserve existing project data, use the least permissions needed, and run relevant validation before your final terminal reply. ${storedTextFormat}\n\nUSER REQUEST:\n${prompt}`;
  return runCodex(instruction, "workspace-write", true);
}

async function listFiles({ prefix = "" }) {
  const root = safePath(prefix || ".");
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => path.relative(projectRoot, path.join(entry.parentPath, entry.name))).filter((item) => !item.split(path.sep).some((part) => ignoredParts.has(part))).slice(0, 500).join("\n");
}

async function readWorkspaceFile({ path: relativePath }) {
  const content = await readFile(safePath(relativePath), "utf8");
  return content.length > 200_000 ? `${content.slice(0, 200_000)}\n[truncated]` : content;
}

async function searchText({ query }) {
  if (!query?.trim()) throw new Error("query is required");
  try {
    const { stdout } = await execFile("rg", ["-n", "--hidden", "--glob", "!node_modules/**", "--glob", "!dist/**", "--glob", "!.git/**", "--glob", "!private-data/runtime/**", "--glob", "!private-data/uploads/**", "--glob", "!data/public/runtime/**", "--glob", "!data/public/uploads/**", "--", query, "."], { cwd: projectRoot, maxBuffer: 1_000_000 });
    return stdout.slice(0, 120_000);
  } catch (error) {
    if (error && typeof error === "object" && "stdout" in error && typeof error.stdout === "string") return error.stdout.slice(0, 120_000) || "No matches";
    throw error;
  }
}

async function replaceInFile({ path: relativePath, old_text: oldText, new_text: newText }) {
  const target = safePath(relativePath, true);
  const content = await readFile(target, "utf8");
  const occurrences = content.split(oldText).length - 1;
  if (occurrences !== 1) throw new Error(`Expected old_text exactly once; found ${occurrences}`);
  await writeFile(target, content.replace(oldText, newText), "utf8");
  return `Updated ${relativePath}`;
}

async function createFile({ path: relativePath, content }) {
  const target = safePath(relativePath, true);
  try { await access(target, constants.F_OK); throw new Error("File already exists; use replace_in_file"); } catch (error) {
    if (error instanceof Error && error.message === "File already exists; use replace_in_file") throw error;
  }
  await writeFile(target, content, { encoding: "utf8", flag: "wx" });
  return `Created ${relativePath}`;
}

async function runCheck({ name }) {
  const commands = {
    test: ["npm", ["test"]],
    lint: ["npm", ["run", "lint"]],
    types: ["npx", ["tsc", "--noEmit"]],
  };
  const command = commands[name];
  if (!command) throw new Error("Unknown check");
  try {
    const { stdout, stderr } = await execFile(command[0], command[1], { cwd: projectRoot, maxBuffer: 2_000_000 });
    return `${stdout}\n${stderr}`.trim().slice(-120_000);
  } catch (error) {
    const output = error && typeof error === "object" ? `${"stdout" in error ? error.stdout : ""}\n${"stderr" in error ? error.stderr : ""}` : String(error);
    return `CHECK FAILED\n${output}`.slice(-120_000);
  }
}

const toolHandlers = { list_files: listFiles, read_file: readWorkspaceFile, search_text: searchText, replace_in_file: replaceInFile, create_file: createFile, run_check: runCheck };
const tools = [
  { type: "function", function: { name: "list_files", description: "List source files in the Research OS workspace.", parameters: { type: "object", properties: { prefix: { type: "string" } }, additionalProperties: false } } },
  { type: "function", function: { name: "read_file", description: "Read a UTF-8 source file before changing it.", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false } } },
  { type: "function", function: { name: "search_text", description: "Search source files for exact text or a regular expression.", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false } } },
  { type: "function", function: { name: "replace_in_file", description: "Replace one exact, unique text block in a writable source file.", parameters: { type: "object", properties: { path: { type: "string" }, old_text: { type: "string" }, new_text: { type: "string" } }, required: ["path", "old_text", "new_text"], additionalProperties: false } } },
  { type: "function", function: { name: "create_file", description: "Create a new source file; refuses to overwrite an existing file.", parameters: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"], additionalProperties: false } } },
  { type: "function", function: { name: "run_check", description: "Run a predefined project verification command.", parameters: { type: "object", properties: { name: { type: "string", enum: ["test", "lint", "types"] } }, required: ["name"], additionalProperties: false } } },
];

export async function runDeepSeekWorkspace(userPrompt) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("DEEPSEEK_API_KEY is missing. Add it to .env.local or export it for this terminal.");
  const messages = [
    { role: "system", content: `You are the local Research OS coding agent. Inspect relevant files before editing. Use only the supplied workspace tools, make minimal changes, preserve existing data, run relevant checks, and finish with a concise Chinese terminal reply describing the result. ${storedTextFormat}` },
    { role: "user", content: userPrompt },
  ];
  for (let turn = 0; turn < 24; turn += 1) {
    const response = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: process.env.DEEPSEEK_MODEL ?? "deepseek-v4-pro", messages, tools, tool_choice: "auto", thinking: { type: "enabled", reasoning_effort: "high" }, max_tokens: 12_000 }),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload?.error?.message ?? "DeepSeek request failed");
    const message = payload?.choices?.[0]?.message;
    if (!message) throw new Error("DeepSeek returned no message");
    messages.push({ role: "assistant", content: message.content ?? "", reasoning_content: message.reasoning_content, tool_calls: message.tool_calls });
    if (!message.tool_calls?.length) {
      process.stdout.write(`${message.content ?? "DeepSeek completed without a final message."}\n`);
      return message.content ?? "";
    }
    for (const call of message.tool_calls) {
      const handler = toolHandlers[call.function.name];
      let result;
      try {
        if (!handler) throw new Error(`Unsupported tool: ${call.function.name}`);
        const args = JSON.parse(call.function.arguments || "{}");
        process.stderr.write(`\n[DeepSeek tool] ${call.function.name}\n`);
        result = await handler(args);
      } catch (error) { result = `ERROR: ${error instanceof Error ? error.message : String(error)}`; }
      messages.push({ role: "tool", tool_call_id: call.id, content: String(result) });
    }
  }
  throw new Error("DeepSeek reached the 24-turn safety limit before completing the task.");
}
