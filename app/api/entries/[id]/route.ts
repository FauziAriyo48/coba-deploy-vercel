import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { isSameOriginRequest, requireAdmin } from "@/lib/auth";
import { getMariaDbPool } from "@/lib/mariadb";
import { parseEntryPayload } from "@/lib/entry-validation";
import type { Entry } from "@/types/entry";

type EntryRow = RowDataPacket & Entry;
type EntryRouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: EntryRouteContext) {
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

  const { id } = await context.params;

  try {
    const pool = getMariaDbPool();
    await pool.execute(
      "UPDATE entries SET name = ?, email = ?, notes = ? WHERE id = ?",
      [payload.name, payload.email, payload.notes, id],
    );
    const [rows] = await pool.execute<EntryRow[]>(
      "SELECT id, name, email, notes FROM entries WHERE id = ?",
      [id],
    );

    if (!rows[0]) {
      return Response.json({ error: "Data tidak ditemukan." }, { status: 404 });
    }

    return Response.json(rows[0]);
  } catch (error) {
    console.error("PUT /api/entries/[id] failed", error);
    return Response.json(
      {
        error:
          "Data gagal diperbarui. Periksa koneksi MariaDB dan pastikan tabel entries sudah dibuat.",
      },
      { status: 503 },
    );
  }
}

export async function DELETE(
  request: Request,
  context: EntryRouteContext,
) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  }

  const { id } = await context.params;

  try {
    const [result] = await getMariaDbPool().execute<ResultSetHeader>(
      "DELETE FROM entries WHERE id = ?",
      [id],
    );

    if (result.affectedRows === 0) {
      return Response.json({ error: "Data tidak ditemukan." }, { status: 404 });
    }

    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("DELETE /api/entries/[id] failed", error);
    return Response.json(
      {
        error:
          "Data gagal dihapus. Periksa koneksi MariaDB dan pastikan tabel entries sudah dibuat.",
      },
      { status: 503 },
    );
  }
}
