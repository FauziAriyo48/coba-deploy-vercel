import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { isSameOriginRequest, requireAdmin } from "@/lib/auth";
import { getFirebaseAdminFirestore } from "@/lib/firebase-admin";
import { isAlreadyExistsError, serializeEntry } from "@/lib/entry-store";
import { parseEntryPayload } from "@/lib/entry-validation";

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const snapshot = await getFirebaseAdminFirestore()
      .collection("entries")
      .orderBy("createdAt", "desc")
      .get();
    return Response.json(snapshot.docs.map(serializeEntry));
  } catch (error) {
    console.error("GET /api/entries failed", error);
    return Response.json(
      {
        error: "Firestore belum siap. Periksa konfigurasi Firebase dan database Firestore.",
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
    const reference = getFirebaseAdminFirestore()
      .collection("entries")
      .doc(id);
    try {
      await reference.create({
        name: payload.name,
        email: payload.email,
        notes: payload.notes,
        createdAt: FieldValue.serverTimestamp(),
      });
    } catch (error) {
      if (!isAlreadyExistsError(error)) throw error;

      const existing = await reference.get();
      if (!existing.exists) throw error;
      return Response.json(serializeEntry(existing), { status: 201 });
    }

    return Response.json(
      {
        id,
        name: payload.name,
        email: payload.email,
        notes: payload.notes,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/entries failed", error);
    return Response.json(
      {
        error: "Data gagal disimpan ke Firestore. Periksa konfigurasi Firebase.",
      },
      { status: 503 },
    );
  }
}
