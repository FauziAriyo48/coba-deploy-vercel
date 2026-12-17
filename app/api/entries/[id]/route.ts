import { isSameOriginRequest, requireAdmin } from "@/lib/auth";
import { getFirebaseAdminFirestore } from "@/lib/firebase-admin";
import { isNotFoundError } from "@/lib/entry-store";
import { parseEntryPayload } from "@/lib/entry-validation";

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
    const reference = getFirebaseAdminFirestore()
      .collection("entries")
      .doc(id);
    try {
      await reference.update({
        name: payload.name,
        email: payload.email,
        notes: payload.notes,
      });
    } catch (error) {
      if (!isNotFoundError(error)) throw error;
      return Response.json({ error: "Data tidak ditemukan." }, { status: 404 });
    }

    return Response.json({ id, ...payload });
  } catch (error) {
    console.error("PUT /api/entries/[id] failed", error);
    return Response.json(
      {
        error: "Data gagal diperbarui di Firestore. Periksa konfigurasi Firebase.",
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
    const reference = getFirebaseAdminFirestore()
      .collection("entries")
      .doc(id);
    const snapshot = await reference.get();
    if (!snapshot.exists) {
      return Response.json({ error: "Data tidak ditemukan." }, { status: 404 });
    }
    await reference.delete();

    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("DELETE /api/entries/[id] failed", error);
    return Response.json(
      {
        error: "Data gagal dihapus dari Firestore. Periksa konfigurasi Firebase.",
      },
      { status: 503 },
    );
  }
}
