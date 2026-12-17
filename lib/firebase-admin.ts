import "server-only";

import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const appName = "data-kita-admin";

function getFirebaseAdminApp() {
  const existingApp = getApps().find((app) => app.name === appName);
  if (existingApp) return existingApp;

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (!projectId || !clientEmail || !privateKey) {
    const missingConfiguration = [
      ["FIREBASE_PROJECT_ID", projectId],
      ["FIREBASE_CLIENT_EMAIL", clientEmail],
      ["FIREBASE_PRIVATE_KEY", privateKey],
    ]
      .filter(([, value]) => !value)
      .map(([key]) => key);
    throw new Error(
      `Missing Firebase Admin configuration: ${missingConfiguration.join(", ")}`,
    );
  }

  return initializeApp(
    {
      credential: cert({
        projectId,
        clientEmail,
        privateKey: privateKey.replace(/\\n/g, "\n"),
      }),
      projectId,
    },
    appName,
  );
}

export function getFirebaseAdminAuth() {
  return getAuth(getFirebaseAdminApp());
}

export function getFirebaseAdminFirestore() {
  return getFirestore(getFirebaseAdminApp());
}
