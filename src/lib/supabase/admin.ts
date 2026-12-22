import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/env";
import { requireServerEnv } from "@/lib/server-env";

/** Service client (secret key, bypasses RLS). Server-only; used for admin storage operations. */
export function createAdminClient() {
  const { url } = getSupabaseConfig();
  return createClient(url, requireServerEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const TOPIC_FILES_BUCKET = "topic-files";
