/** Postgres error helpers (no server-only import, so seed scripts and tests can use them too). */
export function pgCode(err: unknown): string | undefined {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code ?? e?.cause?.code;
}
export const isUniqueViolation = (err: unknown) => pgCode(err) === "23505";
export const isFkViolation = (err: unknown) => pgCode(err) === "23503";
