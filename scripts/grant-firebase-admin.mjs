import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

function requiredEnvironmentValue(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} must be set in .env.local.`);
  }
  return value;
}

async function main() {
  const projectId = requiredEnvironmentValue("FIREBASE_PROJECT_ID");
  const clientEmail = requiredEnvironmentValue("FIREBASE_CLIENT_EMAIL");
  const privateKey = requiredEnvironmentValue("FIREBASE_PRIVATE_KEY");
  const email = requiredEnvironmentValue("FIREBASE_ADMIN_EMAIL")
    .trim()
    .toLowerCase();

  const app =
    getApps().find((existingApp) => existingApp.name === "grant-admin") ??
    initializeApp(
      {
        credential: cert({
          projectId,
          clientEmail,
          privateKey: privateKey.replace(/\\n/g, "\n"),
        }),
        projectId,
      },
      "grant-admin",
    );
  const auth = getAuth(app);
  const user = await auth.getUserByEmail(email);

  await auth.setCustomUserClaims(user.uid, {
    ...user.customClaims,
    admin: true,
  });

  console.info(`Administrator access granted to ${email}.`);
}

main().catch((error) => {
  console.error(
    "Could not grant administrator access:",
    error instanceof Error ? error.message : "Unexpected error.",
  );
  process.exitCode = 1;
});
