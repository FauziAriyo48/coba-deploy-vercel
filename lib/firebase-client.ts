"use client";

import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const appName = "data-kita-client";

export function getFirebaseClientAuth() {
  const existingApp = getApps().find((app) => app.name === appName);
  if (existingApp) return getAuth(existingApp);

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
  if (!apiKey || !authDomain || !projectId || !appId) {
    const missingConfiguration = [
      ["NEXT_PUBLIC_FIREBASE_API_KEY", apiKey],
      ["NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN", authDomain],
      ["NEXT_PUBLIC_FIREBASE_PROJECT_ID", projectId],
      ["NEXT_PUBLIC_FIREBASE_APP_ID", appId],
    ]
      .filter(([, value]) => !value)
      .map(([key]) => key);
    throw new Error(
      `Missing Firebase client configuration: ${missingConfiguration.join(", ")}`,
    );
  }

  const app = initializeApp(
    { apiKey, authDomain, projectId, appId },
    appName,
  );
  return getAuth(app);
}
