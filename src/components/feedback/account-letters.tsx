import Link from "next/link";
import { count, desc, isNull } from "drizzle-orm";
import { Stars } from "@/components/feedback/stars";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import { FEEDBACK_KINDS } from "@/lib/feedback";

/** On the account page. Students get a way to write in; an admin sees the newest unread letters instead. */
export async function AccountLetters({ isAdmin }: { isAdmin: boolean }) {
  if (!isAdmin) {
    return (
      <section aria-labelledby="letters-heading" className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-subtle p-5 sm:p-6">
        <div>
          <h2 id="letters-heading" className="text-lg font-medium">
            Have an idea, or need help?
          </h2>
          <p className="text-muted-foreground">Write us a letter. We read every one.</p>
        </div>
        <Button asChild>
          <Link href="/feedback">Write to us</Link>
        </Button>
      </section>
    );
  }

  const db = getDb();
  const unread = isNull(s.feedback.readAt);
  const [rows, [{ n }]] = await Promise.all([
    db.select().from(s.feedback).where(unread).orderBy(desc(s.feedback.createdAt)).limit(3),
    db.select({ n: count() }).from(s.feedback).where(unread),
  ]);
  return (
    <section aria-labelledby="letters-heading" className="mt-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="letters-heading" className="text-lg font-medium">
          Letters from students <span className="font-normal text-muted-foreground">({n} new)</span>
        </h2>
        <Link href="/admin/feedback" className="text-sm font-medium text-primary hover:underline">
          Open all letters
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">No new letters.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-3">
          {rows.map((f) => (
            <li key={f.id} className="flex min-w-0 flex-col rounded-2xl border bg-card p-4">
              <p className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                {FEEDBACK_KINDS[f.kind].label}
                {f.rating && <Stars rating={f.rating} />}
              </p>
              <p className="mt-2 line-clamp-3 break-words">{f.message || "Only a rating, no message."}</p>
              <p className="mt-auto truncate pt-3 text-sm font-medium">{f.name || "No name given"}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
