import "server-only";

import { createPool, type Pool } from "mysql2/promise";

const globalForMariaDb = globalThis as typeof globalThis & {
  mariaDbPool?: Pool;
};

export function getMariaDbPool(): Pool {
  if (globalForMariaDb.mariaDbPool) {
    return globalForMariaDb.mariaDbPool;
  }

  const host = process.env.MARIADB_HOST;
  const user = process.env.MARIADB_USER;
  const password = process.env.MARIADB_PASSWORD;
  const database = process.env.MARIADB_DATABASE;
  const port = Number(process.env.MARIADB_PORT ?? "3306");
  const missingConfiguration = [
    ["MARIADB_HOST", host],
    ["MARIADB_USER", user],
    ["MARIADB_PASSWORD", password],
    ["MARIADB_DATABASE", database],
  ]
    .filter(([, value]) => value === undefined)
    .map(([key]) => key);

  if (missingConfiguration.length > 0) {
    throw new Error(
      `Missing MariaDB configuration: ${missingConfiguration.join(", ")}`,
    );
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("MARIADB_PORT must be a valid TCP port.");
  }

  globalForMariaDb.mariaDbPool = createPool({
    host,
    port,
    user,
    password,
    database,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: "utf8mb4",
  });

  return globalForMariaDb.mariaDbPool;
}
