"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { adminGuard, refreshContent } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import { CA_TAG } from "@/lib/ca/constants";
import { runImport, type ImportReport } from "@/lib/import/engine";
import { IMPORT_TYPES } from "@/lib/import/schemas";

const inputSchema = z.object({
  type: z.enum(IMPORT_TYPES),
  text: z.string().max(5_100_000),
  options: z.object({
    createMissingTopics: z.boolean(),
    verify: z.boolean(),
    publish: z.boolean(),
    skipDuplicates: z.boolean(),
  }),
});
export type JsonImportInput = z.input<typeof inputSchema>;

function badInput(type: string): ImportReport {
  return {
    type: (IMPORT_TYPES as readonly string[]).includes(type) ? (type as ImportReport["type"]) : "questions",
    dryRun: true,
    committed: false,
    errors: [{ line: null, path: "", message: "Invalid request." }],
    warnings: [],
    rows: [],
    counts: { new: 0, update: 0, duplicate: 0, error: 0 },
    createdTopics: [],
    paper: null,
    affected: { paperIds: [], topicSlugs: [] },
  };
}

/** Dry run: validates and runs the whole import inside a transaction that is rolled back. */
export async function validateJsonImport(input: JsonImportInput): Promise<ImportReport> {
  await adminGuard();
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return badInput(String(input?.type));
  return runImport(parsed.data.type, parsed.data.text, parsed.data.options, true);
}

/** The real import. Re-validates everything on the server; all-or-nothing. */
export async function commitJsonImport(input: JsonImportInput): Promise<ImportReport> {
  await adminGuard();
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return badInput(String(input?.type));
  const report = await runImport(parsed.data.type, parsed.data.text, parsed.data.options, false);
  await audit({
    action: "admin.import.json",
    ok: report.committed,
    target: report.paper ? { type: "pyq_paper", id: report.paper.id } : undefined,
    summary: report.committed
      ? `JSON import (${parsed.data.type}): ${report.counts.new} new, ${report.counts.update} updated`
      : `JSON import (${parsed.data.type}) failed with ${report.errors.length} errors`,
    meta: {
      type: parsed.data.type,
      options: parsed.data.options,
      counts: report.counts,
      paper: report.paper ? `${report.paper.year} ${report.paper.type}` : undefined,
      createdTopics: report.createdTopics,
      errors: report.errors.slice(0, 5).map((e) => e.message),
      bytes: parsed.data.text.length,
    },
  });
  if (report.committed && parsed.data.type === "current_affairs") {
    revalidateTag(CA_TAG);
    revalidatePath("/admin/current-affairs", "layout");
  } else if (report.committed) {
    // Public pages read through the tagged content cache; the paths cover pages outside it.
    refreshContent("/admin/questions", "/admin/import", "/admin/exams", "/admin/pyq", "/pyq", "/pyq/analysis", "/exams");
  }
  return report;
}
