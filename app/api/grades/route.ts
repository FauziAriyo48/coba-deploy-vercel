import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { isSameOriginRequest, requireAdmin } from "@/lib/auth";
import { getFirebaseAdminFirestore } from "@/lib/firebase-admin";
import { hasDuplicateNis, serializeGrade } from "@/lib/grade-store";
import { parseGradePayload } from "@/lib/grade-validation";

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const snapshot = await getFirebaseAdminFirestore()
      .collection("grades")
      .orderBy("createdAt", "desc")
      .get();
    return Response.json(snapshot.docs.map(serializeGrade));
  } catch (error) {
    console.error("GET /api/grades failed", error);
    return Response.json(
      {
        error:
          "Firestore belum siap. Periksa konfigurasi Firebase dan database Firestore.",
      },
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  if (!isSameOriginRequest(request)) {
    return Response.json(
      { error: "Permintaan tidak diizinkan." },
      { status: 403 },
    );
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

  const id = randomUUID();

  try {
    if (await hasDuplicateNis(payload.nis)) {
      return Response.json(
        { error: `NIS ${payload.nis} sudah terdaftar.` },
        { status: 409 },
      );
    }

    await getFirebaseAdminFirestore()
      .collection("grades")
      .doc(id)
      .create({
        nis: payload.nis,
        studentName: payload.studentName,
        scores: payload.scores,
        createdAt: FieldValue.serverTimestamp(),
      });

    return Response.json(
      {
        id,
        nis: payload.nis,
        studentName: payload.studentName,
        scores: payload.scores,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/grades failed", error);
    return Response.json(
      {
        error: "Data nilai gagal disimpan ke Firestore. Periksa konfigurasi Firebase.",
      },
      { status: 503 },
    );
  }
}
