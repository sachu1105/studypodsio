/**
 * Creates (or re-promotes) a demo admin account for LOCAL testing only.
 *   pnpm db:demo-admin                      → admin@studypods.test
 *   pnpm db:demo-admin someone@example.com  → a different address
 *
 * Sign in at /login with that email; the 6-digit code arrives in Mailpit (http://127.0.0.1:54324).
 * Refuses to run unless both Supabase and the database point at localhost.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local" });

const DEFAULT_EMAIL = "admin@studypods.test";
const email = (process.argv[2] ?? DEFAULT_EMAIL).trim().toLowerCase();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const dbUrl = process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL;

const isLocal = (u?: string) => !!u && /(^|[/@])(localhost|127\.0\.0\.1)(:|\/|$)/.test(u);

async function main() {
  if (!supabaseUrl || !secretKey || !dbUrl) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY and DATABASE_URL in .env.local.");
  }
  if (!isLocal(supabaseUrl) || !isLocal(dbUrl)) {
    throw new Error("Refusing to run: this creates a demo admin and is for the local Supabase stack only.");
  }
  if (!email.includes("@")) throw new Error(`Not an email address: ${email}`);

  const supabase = createClient(supabaseUrl, secretKey, { auth: { persistSession: false } });
  const sql = postgres(dbUrl, { prepare: false, max: 1 });

  try {
    const [existing] = await sql<{ id: string }[]>`select id from auth.users where lower(email) = ${email}`;
    if (existing) {
      console.log(`Account exists: ${email}`);
    } else {
      const { error } = await supabase.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { full_name: "Demo Admin" },
      });
      if (error) throw new Error(`Could not create ${email}: ${error.message}`);
      console.log(`Created account: ${email}`);
    }

    // The profile row comes from the on-signup trigger; upsert in case it ran before that trigger existed.
    const rows = await sql`
      insert into public.profiles (id, full_name, role)
      select u.id, 'Demo Admin', 'admin'::public.user_role from auth.users u where lower(u.email) = ${email}
      on conflict (id) do update set role = 'admin', updated_at = now()
      returning id`;
    if (rows.length === 0) throw new Error("Account not found after creation.");

    console.log(`
${email} is an admin.

  1. Open http://localhost:3000/login and enter ${email}
  2. Get the 6-digit code from Mailpit: http://127.0.0.1:54324
  3. Go to http://localhost:3000/admin
`);
  } finally {
    await sql.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
