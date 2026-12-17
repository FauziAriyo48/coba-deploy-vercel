import "server-only";

import { getFirebaseAdminAuth } from "@/lib/firebase-admin";
import { ADMIN_SESSION_COOKIE } from "@/lib/session-constants";
import { cookies } from "next/headers";

export const ADMIN_SESSION_MAX_AGE_MS = 60 * 60 * 8 * 1000;

function hasErrorCode(error: unknown, codes: string[]): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    codes.includes(error.code)
  );
}

export function isInvalidFirebaseIdToken(error: unknown): boolean {
  return hasErrorCode(error, [
    "auth/argument-error",
    "auth/invalid-id-token",
    "auth/id-token-expired",
    "auth/id-token-revoked",
    "auth/user-disabled",
    "auth/user-not-found",
  ]);
}

export async function createAdminSession(idToken: string): Promise<boolean> {
  const auth = getFirebaseAdminAuth();
  const decodedToken = await auth.verifyIdToken(idToken, true);
  if (decodedToken.admin !== true) return false;

  const sessionCookie = await auth.createSessionCookie(idToken, {
    expiresIn: ADMIN_SESSION_MAX_AGE_MS,
  });

  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE, sessionCookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: ADMIN_SESSION_MAX_AGE_MS / 1000,
  });

  return true;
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
): Promise<boolean> {
  if (!token) return false;

  try {
    const decodedToken = await getFirebaseAdminAuth().verifySessionCookie(
      token,
      true,
    );
    return decodedToken.admin === true;
  } catch (error) {
    if (
      hasErrorCode(error, [
        "auth/argument-error",
        "auth/invalid-session-cookie",
        "auth/session-cookie-expired",
        "auth/session-cookie-revoked",
        "auth/user-disabled",
        "auth/user-not-found",
      ])
    ) {
      return false;
    }

    throw error;
  }
}
