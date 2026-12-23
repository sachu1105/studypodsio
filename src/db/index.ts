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
  // `next build` runs several workers at once, next to the live site's own connections.
  const building = process.env.NEXT_PHASE === "phase-production-build";
  const client = postgres(url, {
    // Supabase's poolers don't support prepared statements in transaction mode; keep them off.
    prepare: false,
    // Production uses the session pooler (port 5432), where every client is a real connection and
    // the free plan allows about 15 in total. Many function instances start at once after an import
    // clears the page cache, so each instance keeps few connections and lets them go quickly.
    max: building ? 1 : process.env.NODE_ENV === "production" ? 2 : 3,
    idle_timeout: building ? 5 : 10,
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
