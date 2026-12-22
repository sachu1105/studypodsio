/**
 * Promote (or demote) a user. The user must have signed in at least once.
 *   pnpm db:make-admin you@example.com
 *   pnpm db:make-admin you@example.com --revoke
 */
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local" });

const url = process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL;
const email = process.argv[2]?.trim().toLowerCase();
const role = process.argv.includes("--revoke") ? "user" : "admin";

if (!url || !email || !email.includes("@")) {
  console.error("Usage: pnpm db:make-admin <email> [--revoke]   (DATABASE_URL must be set)");
  process.exit(1);
}

const sql = postgres(url, { prepare: false, max: 1 });

async function main() {
  try {
    const rows = await sql`
    update public.profiles p
    set role = ${role}::public.user_role, updated_at = now()
    from auth.users u
    where u.id = p.id and lower(u.email) = ${email}
    returning p.id
  `;
    if (rows.length === 0) {
      console.error(`No profile found for ${email}. Sign in once first, then re-run.`);
      process.exitCode = 1;
    } else {
      console.log(`${email} is now ${role === "admin" ? "an admin" : "a regular user"}.`);
    }
  } finally {
    await sql.end();
  }
}

void main();
