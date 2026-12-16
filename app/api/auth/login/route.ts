import { authenticateAdmin, isSameOriginRequest } from "@/lib/auth";
import { createAdminSession } from "@/lib/session";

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
    typeof body.username !== "string" ||
    typeof body.password !== "string" ||
    body.username.length > 128 ||
    body.password.length > 72 ||
    new TextEncoder().encode(body.password).byteLength > 72
  ) {
    return Response.json(
      { error: "Username atau password tidak valid." },
      { status: 400 },
    );
  }

  try {
    const user = await authenticateAdmin(body.username, body.password);
    if (!user) {
      return Response.json(
        { error: "Username atau password salah." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    await createAdminSession(user.id, user.sessionVersion);
    return Response.json(
      { authenticated: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("POST /api/auth/login failed", error);
    return Response.json(
      {
        error:
          "Login belum siap. Periksa tabel users, koneksi database, dan AUTH_SECRET.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
