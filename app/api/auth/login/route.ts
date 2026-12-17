import { isSameOriginRequest } from "@/lib/auth";
import {
  createAdminSession,
  isInvalidFirebaseIdToken,
} from "@/lib/session";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  if (
    !isRecord(body) ||
    typeof body.idToken !== "string" ||
    body.idToken.length === 0 ||
    body.idToken.length > 10_000
  ) {
    return Response.json(
      { error: "Token login tidak valid." },
      { status: 400 },
    );
  }

  try {
    const isAdmin = await createAdminSession(body.idToken);
    if (!isAdmin) {
      return Response.json(
        { error: "Akun ini tidak memiliki akses administrator." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    return Response.json(
      { authenticated: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (isInvalidFirebaseIdToken(error)) {
      return Response.json(
        { error: "Token login tidak valid atau sudah kedaluwarsa." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    console.error("POST /api/auth/login failed", error);
    return Response.json(
      {
        error: "Login belum siap. Periksa konfigurasi Firebase Authentication.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
