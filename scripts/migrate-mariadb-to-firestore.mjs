import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { createPool } from "mysql2/promise";

function requiredEnvironmentValue(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} must be set in .env.local.`);
  }
  return value;
}

function requiredDatabasePassword() {
  const value = process.env.MARIADB_PASSWORD;
  if (value === undefined) {
    throw new Error("MARIADB_PASSWORD must be set in .env.local.");
  }
  return value;
}

async function main() {
  const projectId = requiredEnvironmentValue("FIREBASE_PROJECT_ID");
  const clientEmail = requiredEnvironmentValue("FIREBASE_CLIENT_EMAIL");
  const privateKey = requiredEnvironmentValue("FIREBASE_PRIVATE_KEY");
  const port = Number(process.env.MARIADB_PORT ?? "3306");

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("MARIADB_PORT must be a valid TCP port.");
  }

  const app =
    getApps().find((existingApp) => existingApp.name === "migrate-entries") ??
    initializeApp(
      {
        credential: cert({
          projectId,
          clientEmail,
          privateKey: privateKey.replace(/\\n/g, "\n"),
        }),
        projectId,
      },
      "migrate-entries",
    );
  const firestore = getFirestore(app);
  const pool = createPool({
    host: requiredEnvironmentValue("MARIADB_HOST"),
    port,
    user: requiredEnvironmentValue("MARIADB_USER"),
    password: requiredDatabasePassword(),
    database: requiredEnvironmentValue("MARIADB_DATABASE"),
    waitForConnections: true,
    connectionLimit: 2,
    charset: "utf8mb4",
  });

  try {
    const [rows] = await pool.query(
      `SELECT id, name, email, notes, created_at AS createdAt
       FROM entries
       ORDER BY created_at ASC`,
    );
    let imported = 0;
    let skipped = 0;

    for (let offset = 0; offset < rows.length; offset += 450) {
      const batchRows = rows.slice(offset, offset + 450);
      const references = batchRows.map((row) =>
        firestore.collection("entries").doc(row.id),
      );
      const existingSnapshots = await firestore.getAll(...references);
      const batch = firestore.batch();
      let writes = 0;

      for (let index = 0; index < batchRows.length; index += 1) {
        if (existingSnapshots[index].exists) {
          skipped += 1;
          continue;
        }

        const row = batchRows[index];
        const createdAt = new Date(row.createdAt);
        if (Number.isNaN(createdAt.getTime())) {
          throw new Error(`Invalid created_at value for entry ${row.id}.`);
        }

        batch.create(references[index], {
          name: row.name,
          email: row.email,
          notes: row.notes,
          createdAt: Timestamp.fromDate(createdAt),
        });
        writes += 1;
      }

      if (writes > 0) {
        await batch.commit();
        imported += writes;
      }
    }

    console.info(
      `Migration complete: ${imported} imported, ${skipped} already existing.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(
    "Could not migrate MariaDB entries:",
    error instanceof Error ? error.message : "Unexpected error.",
  );
  process.exitCode = 1;
});
