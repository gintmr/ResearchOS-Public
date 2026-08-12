import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const profileFlag = process.argv.indexOf("--profile");
const requestedProfile = (profileFlag >= 0 ? process.argv[profileFlag + 1] : process.env.RESEARCH_OS_PROFILE) || "private";
if (requestedProfile !== "private" && requestedProfile !== "public") throw new Error("--profile must be private or public");
const sourceFlag = process.argv.indexOf("--source");
const source = path.resolve(sourceFlag >= 0 && process.argv[sourceFlag + 1]
  ? process.argv[sourceFlag + 1]
  : path.join(root, requestedProfile === "private" ? "private-data/state" : "data/public/state"));
const apply = process.argv.includes("--apply");
const baseUrl = new URL(process.env.RESEARCH_OS_URL || "http://localhost:3000");

if (!["localhost", "127.0.0.1", "[::1]"].includes(baseUrl.hostname)) {
  throw new Error("Backups can only be restored to a localhost Research OS instance.");
}

const backup = JSON.parse(await readFile(path.join(source, "backup.json"), "utf8"));
const legacy = backup.format === "RESEARCH_OS_PRIVATE_BACKUP_V1";
if (!legacy && backup.format !== "RESEARCH_OS_LOCAL_BACKUP_V2") throw new Error("Unsupported backup format.");
if (!legacy && backup.profile !== requestedProfile) throw new Error(`This is a ${backup.profile} backup, not a ${requestedProfile} backup.`);
const images = legacy ? backup.r2Objects : backup.images;

process.stdout.write(
  `Backup contains ${backup.projects.length} projects, ${backup.deletions.length} deletions, ${images.length} images.\n`,
);
if (!apply) {
  process.stdout.write(`Dry run only. Start Research OS with RESEARCH_OS_PROFILE=${requestedProfile}, then rerun with --apply.\n`);
  process.exit(0);
}

const stateResponse = await fetch(new URL("/api/projects", baseUrl));
if (!stateResponse.ok) throw new Error(`Research OS is not ready: ${await stateResponse.text()}`);
const state = await stateResponse.json();
if (state.profile !== requestedProfile) {
  throw new Error(`The running app uses the ${state.profile} profile; restart it with RESEARCH_OS_PROFILE=${requestedProfile}.`);
}

const imageMap = new Map();
for (const image of images) {
  const bytes = await readFile(path.join(source, legacy ? "r2" : "images", image.key));
  const form = new FormData();
  const contentType = legacy ? image.httpMetadata?.contentType : image.contentType;
  const originalName = (legacy ? image.customMetadata?.originalName : image.originalName) || path.basename(image.key);
  form.append("image", new Blob([bytes], { type: contentType || "application/octet-stream" }), originalName);
  const response = await fetch(new URL("/api/comment-images", baseUrl), { method: "POST", body: form });
  if (!response.ok) throw new Error(`Could not restore ${image.key}: ${await response.text()}`);
  imageMap.set(image.key, (await response.json()).image);
}

for (const entry of backup.projects) {
  const project = structuredClone(entry.document);
  project.comments = (project.comments || []).map((comment) => ({
    ...comment,
    images: (comment.images || []).map((image) => imageMap.get(image.key) || image),
  }));
  const response = await fetch(new URL("/api/projects", baseUrl), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(project),
  });
  if (!response.ok) throw new Error(`Could not restore project ${entry.id}: ${await response.text()}`);
}

for (const deletion of backup.deletions) {
  const response = await fetch(new URL("/api/projects", baseUrl), {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: deletion.id }),
  });
  if (!response.ok) throw new Error(`Could not restore trash state for ${deletion.id}: ${await response.text()}`);
}

process.stdout.write(`Local ${requestedProfile} Research OS backup restored.\n`);
