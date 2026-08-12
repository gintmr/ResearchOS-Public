import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const profileFlag = process.argv.indexOf("--profile");
const profile = (profileFlag >= 0 ? process.argv[profileFlag + 1] : process.env.RESEARCH_OS_PROFILE) || "private";
if (profile !== "private" && profile !== "public") throw new Error("--profile must be private or public");

const dataRoot = path.join(root, profile === "private" ? "private-data" : "data/public");
const databasePath = path.join(dataRoot, "runtime/research-os.sqlite");
const uploadsRoot = path.join(dataRoot, "uploads");
const outputFlag = process.argv.indexOf("--output");
const destination = path.resolve(outputFlag >= 0 && process.argv[outputFlag + 1]
  ? process.argv[outputFlag + 1]
  : path.join(dataRoot, "state"));

async function walk(directory, output = []) {
  try {
    for (const entry of await readdir(directory)) {
      const file = path.join(directory, entry);
      const info = await stat(file);
      if (info.isDirectory()) await walk(file, output);
      else if (info.isFile()) output.push(file);
    }
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  return output;
}

await mkdir(path.dirname(databasePath), { recursive: true });
const database = new DatabaseSync(databasePath);
database.exec(`CREATE TABLE IF NOT EXISTS project_documents (
  id TEXT PRIMARY KEY NOT NULL,
  content TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
); CREATE TABLE IF NOT EXISTS project_deletions (
  id TEXT PRIMARY KEY NOT NULL,
  deleted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`);
const projectRows = database.prepare("SELECT id, content, updated_at FROM project_documents ORDER BY id").all();
const deletionRows = database.prepare("SELECT id, deleted_at FROM project_deletions ORDER BY id").all();
database.close();

if (profile === "public" && projectRows.length === 0 && deletionRows.length === 0) {
  try {
    const existing = JSON.parse(await readFile(path.join(destination, "backup.json"), "utf8"));
    if (existing.format === "RESEARCH_OS_LOCAL_BACKUP_V2" && existing.profile === "public" && existing.projects?.length) {
      process.stdout.write(`Public runtime is uninitialized; keeping the versioned ${existing.projects.length}-project starter snapshot.\n`);
      process.exit(0);
    }
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

const projects = projectRows.map((row) => ({
  id: row.id,
  updatedAt: row.updated_at,
  document: JSON.parse(row.content),
}));
const imageMetadata = new Map();
for (const { document } of projects) {
  for (const comment of document.comments || []) {
    for (const image of comment.images || []) imageMetadata.set(image.key, image);
  }
}

await rm(destination, { recursive: true, force: true });
const imagesRoot = path.join(destination, "images");
await mkdir(imagesRoot, { recursive: true });
const imageFiles = await walk(uploadsRoot);
const images = [];
for (const source of imageFiles) {
  const key = path.relative(uploadsRoot, source).split(path.sep).join("/");
  const target = path.join(imagesRoot, key);
  await mkdir(path.dirname(target), { recursive: true });
  await cp(source, target);
  const metadata = imageMetadata.get(key) || {};
  images.push({ key, size: (await stat(source)).size, contentType: metadata.contentType, originalName: metadata.name });
}

const backup = {
  format: "RESEARCH_OS_LOCAL_BACKUP_V2",
  profile,
  createdAt: new Date().toISOString(),
  projects,
  deletions: deletionRows.map((row) => ({ id: row.id, deletedAt: row.deleted_at })),
  images,
};
await writeFile(path.join(destination, "backup.json"), `${JSON.stringify(backup, null, 2)}\n`);
process.stdout.write(
  `Local ${profile} backup ready: ${backup.projects.length} projects, ${backup.deletions.length} deletions, ${backup.images.length} images.\n`,
);
