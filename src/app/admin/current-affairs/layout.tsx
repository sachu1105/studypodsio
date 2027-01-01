import Link from "next/link";
import { and, count, eq, isNull, notExists } from "drizzle-orm";
import { PageHeader } from "@/components/admin/page-header";
import { AdminTabs } from "@/components/admin/tabs";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import { sellableItems } from "@/lib/admin/queries";
import { isAiEnabled } from "@/lib/ai";

export const metadata = { title: "Current affairs" };
// "Run ingestion now" and "Build digest" run inline.
export const maxDuration = 300;

export default async function CurrentAffairsAdminLayout({ children }: { children: React.ReactNode }) {
  const db = getDb();
  const [{ n }] = await db
    .select({ n: count() })
    .from(s.caRawItems)
    .where(
      and(
        isNull(s.caRawItems.processedAt),
        notExists(db.select({ id: s.caItems.id }).from(s.caItems).where(eq(s.caItems.rawItemId, s.caRawItems.id))),
      ),
    );
  const paid = (await sellableItems()).filter((i) => i.group === "Current affairs" && i.paid).length;
  return (
    <>
      <PageHeader
        title="Current affairs"
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/bundles">{paid ? `Paid: ${paid} in bundles` : "Free · Sell in a bundle"}</Link>
          </Button>
        }
        description={
          isAiEnabled()
            ? "AI drafts arrive here daily. Nothing goes live until you approve it."
            : "Feed entries land in the Inbox every morning. Write the stories worth studying, then publish."
        }
      />
      <AdminTabs
        label="Current affairs"
        tabs={[
          { href: "/admin/current-affairs/inbox", label: "Inbox", count: Number(n) },
          { href: "/admin/current-affairs", label: "Stories" },
          { href: "/admin/current-affairs/new", label: "Add manually" },
          { href: "/admin/current-affairs/import", label: "Import JSON" },
          { href: "/admin/current-affairs/digests", label: "Weekly digests" },
          { href: "/admin/current-affairs/year", label: "Year-end edition" },
          { href: "/admin/current-affairs/sources", label: "Sources" },
        ]}
      />
      {children}
    </>
  );
}
