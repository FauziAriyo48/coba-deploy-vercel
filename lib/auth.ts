import "server-only";

import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE } from "@/lib/session-constants";
import {
  destroyAdminSession,
  verifyAdminSession,
} from "@/lib/session";

export async function requireAdmin(): Promise<Response | null> {
  try {
    const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
    const session = await verifyAdminSession(token);

    if (session) return null;

    await destroyAdminSession();
  } catch (error) {
    console.error("Admin session verification failed", error);
    return Response.json(
      { error: "Gagal memverifikasi sesi admin. Periksa konfigurasi Firebase." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return Response.json(
    { error: "Sesi admin tidak valid. Silakan login kembali." },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}

export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  try {
    const originUrl = new URL(origin);
    const requestUrl = new URL(request.url);
    const forwardedHost = request.headers
      .get("x-forwarded-host")
      ?.split(",")[0]
      .trim();
    const requestHost = (
      forwardedHost ??
      request.headers.get("host") ??
      requestUrl.host
    ).toLowerCase();
    const forwardedProtocol = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      .trim();
    const requestProtocol = forwardedProtocol
      ? `${forwardedProtocol}:`
      : requestUrl.protocol;

    return (
      originUrl.host === requestHost &&
      originUrl.protocol === requestProtocol
    );
  } catch {
    return false;
  }
}
