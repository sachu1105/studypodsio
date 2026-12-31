"use server";

import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { adminGuard, fail, invalid, ok, pgCode, refreshContent, type ActionState } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import { getPolicyForEdit } from "@/lib/legal";
import { POLICY_SLUGS } from "@/lib/legal/defaults";
import { paymentMarkerError } from "@/lib/legal/text";

const policySchema = z.object({
  slug: z.enum(POLICY_SLUGS),
  intro: z.string().trim().min(1, "Write a line of introduction.").max(500, "Keep it under 500 characters."),
  bodyMd: z
    .string()
    .transform((v) => v.replace(/\r\n/g, "\n").trim())
    .pipe(z.string().min(1, "The policy can't be empty.").max(60_000, "Keep it under 60,000 characters."))
    .superRefine((v, ctx) => {
      const message = paymentMarkerError(v);
      if (message) ctx.addIssue({ code: "custom", message });
    }),
});

export async function savePolicy(input: unknown): Promise<ActionState> {
  await adminGuard();
  const parsed = policySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { slug, intro, bodyMd } = parsed.data;

  // The page shows the date of the last save, so saving the same text must not move it.
  const current = await getPolicyForEdit(slug);
  if (current.intro === intro && current.bodyMd === bodyMd) return ok("Nothing has changed.");

  const updatedAt = new Date();
  try {
    await getDb()
      .insert(s.policies)
      .values({ slug, intro, bodyMd, updatedAt })
      .onConflictDoUpdate({ target: s.policies.slug, set: { intro, bodyMd, updatedAt } });
  } catch (err) {
    if (pgCode(err) === "42P01") return fail("The database isn't ready for this yet. Run the latest migration (pnpm db:migrate) first.");
    throw err;
  }
  await audit({
    action: "admin.policy.update",
    target: { type: "policy", id: slug },
    summary: `Updated the ${current.label}`,
  });
  refreshContent(`/${slug}`, "/admin/policies", `/admin/policies/${slug}`);
  return ok(`${current.label} saved.`);
}
