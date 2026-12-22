import "server-only";

import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { serverEnv } from "@/lib/server-env";
import * as schema from "./schema";

/*
 * Server-only database access. This connection bypasses RLS (it is the database owner), so
 * every query that touches user data must filter by the verified user id from Supabase Auth.
 * RLS still protects the tables from direct access with the public (publishable) key.
 */

type DB = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __db?: DB };

function createDb(): DB {
  const url = serverEnv.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. See .env.example.");
  }
  const client = postgres(url, {
    // Supabase's transaction pooler (port 6543) does not support prepared statements.
    prepare: false,
    max: process.env.NODE_ENV === "production" ? 5 : 3,
    idle_timeout: 20,
  });
  return drizzle(client, { schema, casing: "snake_case" });
}

export const isDbConfigured = Boolean(serverEnv.DATABASE_URL);

/** Lazily created so builds without DATABASE_URL still succeed. */
export function getDb(): DB {
  if (!globalForDb.__db) globalForDb.__db = createDb();
  return globalForDb.__db;
}

export { schema };
