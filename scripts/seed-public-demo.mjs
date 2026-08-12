import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseProjectExport } from "../app/research.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const demoSource = path.join(root, "demo/recording/aurora-trace-demo.md");
const stateRoot = path.join(root, "data/public/state");
const project = parseProjectExport(await readFile(demoSource, "utf8"));
const createdAt = new Date().toISOString();

await mkdir(path.join(stateRoot, "images"), { recursive: true });
await writeFile(path.join(stateRoot, "backup.json"), `${JSON.stringify({
  format: "RESEARCH_OS_LOCAL_BACKUP_V2",
  profile: "public",
  createdAt,
  projects: [{ id: project.id, updatedAt: createdAt, document: project }],
  deletions: [],
  images: [],
}, null, 2)}\n`);

process.stdout.write(`Public demo snapshot ready: ${project.name} (${project.id}).\n`);
