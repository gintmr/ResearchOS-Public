import type { Project } from "../../research";
import { openLocalDatabase } from "../../../lib/local-storage";

export const runtime = "nodejs";

export async function GET() {
  let connection: ReturnType<typeof openLocalDatabase> | undefined;
  try {
    connection = openLocalDatabase();
    const rows = connection.database.prepare("SELECT content FROM project_documents ORDER BY updated_at DESC").all() as unknown as Array<{ content: string }>;
    const deletions = connection.database.prepare("SELECT id FROM project_deletions ORDER BY deleted_at DESC").all() as unknown as Array<{ id: string }>;
    const projects = rows.flatMap((row) => {
      try { return [JSON.parse(row.content) as Project]; } catch { return []; }
    });
    const deletedIds = deletions.map((row) => row.id);
    const deleted = new Set(deletedIds);
    return Response.json({
      profile: connection.paths.profile,
      projects: projects.filter((project) => !deleted.has(project.id)),
      trashedProjects: projects.filter((project) => deleted.has(project.id)),
      deletedIds,
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Project storage is unavailable" }, { status: 503 });
  } finally {
    connection?.database.close();
  }
}

export async function PUT(request: Request) {
  let connection: ReturnType<typeof openLocalDatabase> | undefined;
  try {
    const project = await request.json() as Partial<Project>;
    if (!project.id || !project.name) return Response.json({ error: "Project id and name are required" }, { status: 400 });
    connection = openLocalDatabase();
    const db = connection.database;
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("DELETE FROM project_deletions WHERE id = ?").run(project.id);
      db.prepare(`INSERT INTO project_documents (id, content, updated_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(id) DO UPDATE SET content = excluded.content, updated_at = CURRENT_TIMESTAMP`)
        .run(project.id, JSON.stringify(project));
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return Response.json({ ok: true, id: project.id });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Project storage is unavailable" }, { status: 503 });
  } finally {
    connection?.database.close();
  }
}

export async function DELETE(request: Request) {
  let connection: ReturnType<typeof openLocalDatabase> | undefined;
  try {
    const payload = await request.json() as { id?: string; project?: Partial<Project>; permanent?: boolean; password?: string };
    if (!payload.id?.trim()) return Response.json({ error: "Project id is required" }, { status: 400 });
    const projectId = payload.id;
    connection = openLocalDatabase();
    const db = connection.database;
    const recordTombstone = () => db.prepare(`INSERT INTO project_deletions (id, deleted_at)
      VALUES (?, CURRENT_TIMESTAMP)
      ON CONFLICT(id) DO UPDATE SET deleted_at = CURRENT_TIMESTAMP`).run(projectId);
    if (payload.permanent) {
      if (payload.password !== "114514") return Response.json({ error: "Invalid cleanup password" }, { status: 403 });
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare("DELETE FROM project_documents WHERE id = ?").run(projectId);
        recordTombstone();
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      return Response.json({ ok: true, id: projectId, permanent: true });
    }
    const project = payload.project?.id === projectId && payload.project.name ? payload.project : undefined;
    db.exec("BEGIN IMMEDIATE");
    try {
      if (project) {
        db.prepare(`INSERT INTO project_documents (id, content, updated_at)
          VALUES (?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(id) DO UPDATE SET content = excluded.content, updated_at = CURRENT_TIMESTAMP`).run(projectId, JSON.stringify(project));
      }
      recordTombstone();
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return Response.json({ ok: true, id: projectId, trashed: true });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Project storage is unavailable" }, { status: 503 });
  } finally {
    connection?.database.close();
  }
}
