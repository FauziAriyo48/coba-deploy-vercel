import { isSameOriginRequest, requireAdmin } from "@/lib/auth";
import { isNotFoundError } from "@/lib/entry-store";
import { getFirebaseAdminFirestore } from "@/lib/firebase-admin";
import { hasDuplicateNis } from "@/lib/grade-store";
import { isValidDocumentId, parseGradePayload } from "@/lib/grade-validation";

type GradeRouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: GradeRouteContext) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  if (!isSameOriginRequest(request)) {
    return Response.json(
      { error: "Permintaan tidak diizinkan." },
      { status: 403 },
    );
  }

  const { id } = await context.params;
  if (!isValidDocumentId(id)) {
    return Response.json({ error: "ID data tidak valid." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  const { payload, error } = parseGradePayload(body);
  if (!payload) {
    return Response.json({ error }, { status: 400 });
  }

  try {
    if (await hasDuplicateNis(payload.nis, id)) {
      return Response.json(
        { error: `NIS ${payload.nis} sudah digunakan siswa lain.` },
        { status: 409 },
      );
    }

    const reference = getFirebaseAdminFirestore().collection("grades").doc(id);
    try {
      await reference.update({
        nis: payload.nis,
        studentName: payload.studentName,
        scores: payload.scores,
      });
    } catch (error) {
      if (!isNotFoundError(error)) throw error;
      return Response.json({ error: "Data nilai tidak ditemukan." }, { status: 404 });
    }

    return Response.json({
      id,
      nis: payload.nis,
      studentName: payload.studentName,
      scores: payload.scores,
    });
  } catch (error) {
    console.error("PUT /api/grades/[id] failed", error);
    return Response.json(
      {
        error:
          "Data nilai gagal diperbarui di Firestore. Periksa konfigurasi Firebase.",
      },
      { status: 503 },
    );
  }
}

export async function DELETE(request: Request, context: GradeRouteContext) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  if (!isSameOriginRequest(request)) {
    return Response.json(
      { error: "Permintaan tidak diizinkan." },
      { status: 403 },
    );
  }

  const { id } = await context.params;
  if (!isValidDocumentId(id)) {
    return Response.json({ error: "ID data tidak valid." }, { status: 400 });
  }

  try {
    const reference = getFirebaseAdminFirestore().collection("grades").doc(id);
    const snapshot = await reference.get();
    if (!snapshot.exists) {
      return Response.json({ error: "Data nilai tidak ditemukan." }, { status: 404 });
    }
    await reference.delete();

    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("DELETE /api/grades/[id] failed", error);
    return Response.json(
      {
        error:
          "Data nilai gagal dihapus dari Firestore. Periksa konfigurasi Firebase.",
      },
      { status: 503 },
    );
  }
}
