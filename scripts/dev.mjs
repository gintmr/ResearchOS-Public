import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const executable = process.platform === "win32" ? "npx.cmd" : "npx";
const bridge = spawn(process.execPath, [path.join(root, "scripts/local-agent-bridge.mjs")], { cwd: root, env: process.env, stdio: "inherit" });
const web = spawn(executable, ["next", "dev", "--hostname", "127.0.0.1"], { cwd: root, env: process.env, stdio: "inherit" });

const stop = () => { bridge.kill("SIGTERM"); web.kill("SIGTERM"); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
web.on("exit", (code) => { bridge.kill("SIGTERM"); process.exitCode = code ?? 0; });
bridge.on("exit", (code) => { if (code && web.exitCode === null) process.stderr.write(`Codex bridge exited with code ${code}. Web UI remains available; restart npm run dev to restore CLI-assisted editing.\n`); });
