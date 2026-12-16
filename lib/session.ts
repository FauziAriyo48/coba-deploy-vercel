import "server-only";

import { cookies } from "next/headers";
import { jwtVerify, SignJWT } from "jose";

export const ADMIN_SESSION_COOKIE = "data_kita_admin_session";
export const ADMIN_SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;

export type AdminSession = {
  userId: number;
  sessionVersion: number;
};

function getAuthSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  const encodedSecret = new TextEncoder().encode(secret ?? "");

  if (encodedSecret.byteLength < 32) {
    throw new Error("AUTH_SECRET must contain at least 32 bytes.");
  }

  return encodedSecret;
}

export async function createAdminSession(
  userId: number,
  sessionVersion: number,
): Promise<void> {
  const token = await new SignJWT({ role: "admin", sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("data-kita-admin")
    .setAudience("data-kita-admin")
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(getAuthSecret());

  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: ADMIN_SESSION_MAX_AGE_SECONDS,
  });
}

export async function destroyAdminSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}

export async function verifyAdminSession(
  token: string | undefined,
): Promise<AdminSession | null> {
  if (!token) return null;

  const secret = getAuthSecret();
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
      issuer: "data-kita-admin",
      audience: "data-kita-admin",
    });
    const userId = Number(payload.sub);
    const sessionVersion = Number(payload.sessionVersion);

    if (
      payload.role !== "admin" ||
      !Number.isSafeInteger(userId) ||
      userId < 1 ||
      !Number.isSafeInteger(sessionVersion) ||
      sessionVersion < 1
    ) {
      return null;
    }

    return { userId, sessionVersion };
  } catch {
    return null;
  }
}
