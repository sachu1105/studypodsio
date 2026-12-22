import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: ".env.local" });

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  schemaFilter: ["public"],
  dbCredentials: {
    // Migrations prefer a direct/session connection; the app uses the transaction pooler.
    url: process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL || "",
  },
  strict: true,
  verbose: true,
});
