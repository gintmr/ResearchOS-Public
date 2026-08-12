import { spawn } from "node:child_process";
import { mkdtemp, rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const apiDirectory = path.join(root, "app/api");
const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), "research-os-pages-"));
const parkedApiDirectory = path.join(temporaryDirectory, "api");

await rename(apiDirectory, parkedApiDirectory);
try {
  await new Promise((resolve, reject) => {
    const child = spawn(path.join(root, "node_modules/.bin/next"), ["build"], {
      cwd: root,
      env: {
        ...process.env,
        RESEARCH_OS_GITHUB_PAGES: "1",
        NEXT_PUBLIC_RESEARCH_OS_READ_ONLY: "1",
        NEXT_PUBLIC_RESEARCH_OS_BASE_PATH: "/ResearchOS-Public",
      },
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => code === 0 ? resolve() : reject(new Error(`next build exited with ${code ?? signal}`)));
  });
} finally {
  await rename(parkedApiDirectory, apiDirectory);
  await rm(temporaryDirectory, { recursive: true, force: true });
}
