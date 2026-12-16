import bcrypt from "bcryptjs";
import { createConnection } from "mysql2/promise";

function requiredEnvironmentValue(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} must be set in .env.local.`);
  }
  return value;
}

async function main() {
  const username = requiredEnvironmentValue("BOOTSTRAP_ADMIN_USERNAME").trim();
  const password = requiredEnvironmentValue("BOOTSTRAP_ADMIN_PASSWORD");
  const host = requiredEnvironmentValue("MARIADB_HOST");
  const user = requiredEnvironmentValue("MARIADB_USER");
  const database = requiredEnvironmentValue("MARIADB_DATABASE");
  const databasePassword = process.env.MARIADB_PASSWORD;
  const port = Number(process.env.MARIADB_PORT ?? "3306");

  if (databasePassword === undefined) {
    throw new Error("MARIADB_PASSWORD must be set in .env.local.");
  }
  if (!username || username.length > 100) {
    throw new Error("BOOTSTRAP_ADMIN_USERNAME must be 1-100 characters.");
  }
  if (password.length < 12) {
    throw new Error("BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters.");
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new Error(
      "BOOTSTRAP_ADMIN_PASSWORD must be at most 72 UTF-8 bytes for bcrypt.",
    );
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("MARIADB_PORT must be a valid TCP port.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const connection = await createConnection({
    host,
    port,
    user,
    password: databasePassword,
    database,
    charset: "utf8mb4",
  });

  try {
    await connection.execute(
      `INSERT INTO users (username, password_hash, role, is_active)
       VALUES (?, ?, 'admin', 1)
       ON DUPLICATE KEY UPDATE
         password_hash = ?,
         role = 'admin',
         is_active = 1,
         session_version = session_version + 1`,
      [username, passwordHash, passwordHash],
    );
    console.info("Admin account created or updated.");
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(
    "Could not provision admin account:",
    error instanceof Error ? error.message : "Unexpected error.",
  );
  process.exitCode = 1;
});
