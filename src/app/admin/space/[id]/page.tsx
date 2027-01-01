import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { InlineAction } from "@/components/admin/form";
import { NarrowPage, PageHeader, Panel } from "@/components/admin/page-header";
import { SpaceEntryForm } from "@/components/admin/space-entry-form";
import { Button } from "@/components/ui/button";
import { resetSpaceEntry } from "@/lib/actions/admin/space";
import { requireAdmin } from "@/lib/auth";
import { mergeEntries, readSavedRows } from "@/lib/guides/space";
import { areaHref } from "@/lib/guides/space/types";

type Props = { params: Promise<{ id: string }> };
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Space & Missiles card" };

/** /admin/space/new adds a card; any other id edits one. */
export default async function AdminSpaceEntryPage({ params }: Props) {
  await requireAdmin();
  const { id } = await params;
  const back = { href: "/admin/space", label: "Space & Missiles" };
  if (id === "new") {
    return (
      <NarrowPage>
        <PageHeader title="Add a card" description="Check the facts on ISRO, DRDO or PIB first, and link the page you used." back={back} />
        <Panel>
          <SpaceEntryForm />
        </Panel>
      </NarrowPage>
    );
  }
  const entry = mergeEntries(await readSavedRows()).find((e) => e.id === id);
  if (!entry) notFound();
  const added = entry.state === "added";
  return (
    <NarrowPage>
      <PageHeader
        title={entry.name}
        back={back}
        actions={
          <>
            {entry.state !== "original" && (
              <InlineAction
                action={resetSpaceEntry}
                fields={{ id }}
                variant="outline"
                confirm={added ? `Delete ${entry.name}? This can't be undone.` : `Put back the original ${entry.name}? Your changes to it are lost.`}
              >
                {added ? "Delete card" : "Put back the original"}
              </InlineAction>
            )}
            {!entry.hidden && (
              <Button asChild variant="outline" size="sm">
                <Link href={`${areaHref(entry.area)}#${id}`} target="_blank">
                  <ExternalLink /> View card
                </Link>
              </Button>
            )}
          </>
        }
      />
      <Panel>
        <SpaceEntryForm key={id} entry={entry} />
      </Panel>
    </NarrowPage>
  );
}
