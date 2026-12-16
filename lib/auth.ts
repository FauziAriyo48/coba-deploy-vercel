import "server-only";

import { compare } from "bcryptjs";
import type { RowDataPacket } from "mysql2";
import { cookies } from "next/headers";
import { getMariaDbPool } from "@/lib/mariadb";
import {
  ADMIN_SESSION_COOKIE,
  destroyAdminSession,
  verifyAdminSession,
} from "@/lib/session";

type AdminUserRow = RowDataPacket & {
  id: number;
  username: string;
  passwordHash: string;
  role: string;
  isActive: number;
  sessionVersion: number;
};

export type AdminUser = {
  id: number;
  username: string;
  sessionVersion: number;
};

export async function authenticateAdmin(
  username: string,
  password: string,
): Promise<AdminUser | null> {
  if (new TextEncoder().encode(password).byteLength > 72) return null;

  const [rows] = await getMariaDbPool().execute<AdminUserRow[]>(
    `SELECT id, username, password_hash AS passwordHash, role,
            is_active AS isActive, session_version AS sessionVersion
     FROM users
     WHERE username = ?
     LIMIT 1`,
    [username.trim()],
  );
  const user = rows[0];

  if (!user || user.role !== "admin" || user.isActive !== 1) return null;
  if (!(await compare(password, user.passwordHash))) return null;

  return {
    id: user.id,
    username: user.username,
    sessionVersion: user.sessionVersion,
  };
}

export async function requireAdmin(): Promise<Response | null> {
  try {
    const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
    const session = await verifyAdminSession(token);

    if (session) {
      const [rows] = await getMariaDbPool().execute<RowDataPacket[]>(
        `SELECT id
         FROM users
         WHERE id = ? AND role = 'admin' AND is_active = 1
           AND session_version = ?
         LIMIT 1`,
        [session.userId, session.sessionVersion],
      );
      if (rows[0]) return null;
    }

    await destroyAdminSession();
  } catch (error) {
    console.error("Admin session verification failed", error);
    return Response.json(
      { error: "Gagal memverifikasi sesi admin. Periksa database dan konfigurasi server." },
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
