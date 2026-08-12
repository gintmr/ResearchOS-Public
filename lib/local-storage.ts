import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type StorageProfile = "private" | "public";

const projectDocumentsSql = `CREATE TABLE IF NOT EXISTS project_documents (
  id TEXT PRIMARY KEY NOT NULL,
  content TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;

const projectDeletionsSql = `CREATE TABLE IF NOT EXISTS project_deletions (
  id TEXT PRIMARY KEY NOT NULL,
  deleted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;

export function getStorageProfile(): StorageProfile {
  const value = process.env.RESEARCH_OS_PROFILE?.trim().toLowerCase() || "private";
  if (value !== "private" && value !== "public") {
    throw new Error("RESEARCH_OS_PROFILE must be either private or public");
  }
  return value;
}

export function getLocalStoragePaths() {
  const profile = getStorageProfile();
  const dataRoot = path.join(process.cwd(), profile === "private" ? "private-data" : "data/public");
  return {
    profile,
    dataRoot,
    runtimeRoot: path.join(dataRoot, "runtime"),
    databasePath: path.join(dataRoot, "runtime", "research-os.sqlite"),
    uploadsRoot: path.join(dataRoot, "uploads"),
    commentImagesRoot: path.join(dataRoot, "uploads", "comment-images"),
  };
}

export function openLocalDatabase() {
  const paths = getLocalStoragePaths();
  mkdirSync(paths.runtimeRoot, { recursive: true });
  const database = new DatabaseSync(paths.databasePath);
  database.exec("PRAGMA foreign_keys = ON");
  database.exec("PRAGMA busy_timeout = 5000");
  database.exec(projectDocumentsSql);
  database.exec(projectDeletionsSql);
  return { database, paths };
}
