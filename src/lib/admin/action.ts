import "server-only";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { CONTENT_TAG } from "@/lib/content";

export type ActionState = {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string>;
  /** Changes on every result so the client can react to repeated identical messages. */
  ts?: number;
};

export const ok = (message: string): ActionState => ({ ok: true, message, ts: Date.now() });
export const fail = (message: string, errors?: Record<string, string>): ActionState => ({
  ok: false,
  message,
  errors,
  ts: Date.now(),
});

export function zodErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    out[key] ??= issue.message;
  }
  return out;
}

export function invalid(error: z.ZodError) {
  return fail("Please fix the highlighted fields.", zodErrors(error));
}

/** Read a FormData into a plain object (last value wins). */
export function formObject(formData: FormData) {
  const obj: Record<string, FormDataEntryValue> = {};
  for (const [k, v] of formData.entries()) if (!k.startsWith("$ACTION")) obj[k] = v;
  return obj;
}

// Shared field schemas
export const zCheckbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());
export const zSlug = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "At least 2 characters.")
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens only.");
export const zInt = (min: number, max: number) =>
  z.coerce.number({ message: "Enter a number." }).int("Whole numbers only.").min(min).max(max);

/** Every admin action starts here. */
export async function adminGuard() {
  return requireAdmin();
}

/** Public pages read through the cached content layer; refresh it after any content change. */
export function refreshContent(...paths: string[]) {
  revalidateTag(CONTENT_TAG);
  for (const p of paths) revalidatePath(p);
}

export { isFkViolation, isUniqueViolation, pgCode } from "@/lib/db-errors";
