import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const publicBackup = createRequire(import.meta.url)("../data/public/state/backup.json") as unknown;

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
  seedPublicProfile(database, paths);
  return { database, paths };
}

function seedPublicProfile(database: DatabaseSync, paths: ReturnType<typeof getLocalStoragePaths>) {
  if (paths.profile !== "public") return;
  const backup = publicBackup as {
    format?: string;
    profile?: string;
    projects?: Array<{ id?: string; updatedAt?: string; document?: { id?: string; name?: string } }>;
    deletions?: Array<{ id?: string; deletedAt?: string }>;
  };
  if (backup.format !== "RESEARCH_OS_LOCAL_BACKUP_V2" || backup.profile !== "public") return;
  const existing = new Set((database.prepare("SELECT id FROM project_documents").all() as unknown as Array<{ id: string }>).map((row) => row.id));
  const deleted = new Set((database.prepare("SELECT id FROM project_deletions").all() as unknown as Array<{ id: string }>).map((row) => row.id));
  const starters = (backup.projects ?? []).filter((entry) => {
    const id = entry.document?.id ?? entry.id;
    return Boolean(id && entry.document?.name && !existing.has(id) && !deleted.has(id));
  });
  if (!starters.length) return;

  database.exec("BEGIN IMMEDIATE");
  try {
    const insertProject = database.prepare(`INSERT INTO project_documents (id, content, updated_at)
      VALUES (?, ?, ?)`);
    for (const entry of starters) {
      const id = entry.document?.id ?? entry.id;
      if (!id || !entry.document?.name) continue;
      insertProject.run(id, JSON.stringify(entry.document), entry.updatedAt ?? new Date().toISOString());
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
