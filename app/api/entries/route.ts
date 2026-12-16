import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { isSameOriginRequest, requireAdmin } from "@/lib/auth";
import { getMariaDbPool } from "@/lib/mariadb";
import { parseEntryPayload } from "@/lib/entry-validation";
import type { Entry } from "@/types/entry";

type EntryRow = RowDataPacket & Entry;

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const [rows] = await getMariaDbPool().execute<EntryRow[]>(
      "SELECT id, name, email, notes FROM entries ORDER BY created_at DESC",
    );
    return Response.json(rows);
  } catch (error) {
    console.error("GET /api/entries failed", error);
    return Response.json(
      {
        error:
          "MariaDB belum siap. Periksa .env.local, jalankan database/schema.sql, dan pastikan layanan MariaDB aktif.",
      },
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  const { payload, error } = parseEntryPayload(body);
  if (!payload) {
    return Response.json({ error }, { status: 400 });
  }

  const id = payload.id ?? randomUUID();

  try {
    const pool = getMariaDbPool();
    await pool.execute(
      `INSERT INTO entries (id, name, email, notes)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE id = VALUES(id)`,
      [id, payload.name, payload.email, payload.notes],
    );
    const [rows] = await pool.execute<EntryRow[]>(
      "SELECT id, name, email, notes FROM entries WHERE id = ?",
      [id],
    );

    if (!rows[0]) {
      throw new Error("Saved entry could not be read back from MariaDB.");
    }

    return Response.json(rows[0], { status: 201 });
  } catch (error) {
    console.error("POST /api/entries failed", error);
    return Response.json(
      {
        error:
          "Data gagal disimpan. Periksa koneksi MariaDB dan pastikan tabel entries sudah dibuat.",
      },
      { status: 503 },
    );
  }
}
