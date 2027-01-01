import Link from "next/link";
import { ChevronRight, ExternalLink, Plus } from "lucide-react";
import { ActionForm, SubmitButton, TextAreaField } from "@/components/admin/form";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { saveSpaceFacts } from "@/lib/actions/admin/space";
import { requireAdmin } from "@/lib/auth";
import { mergeEntries, readFacts, readSavedRows } from "@/lib/guides/space";
import { AREAS, areaHref, KINDS, type Area } from "@/lib/guides/space/types";

export const metadata = { title: "Space & Missiles" };
export const dynamic = "force-dynamic";

export default async function AdminSpacePage() {
  await requireAdmin();
  const rows = await readSavedRows();
  const entries = mergeEntries(rows);
  return (
    <>
      <PageHeader
        title="Space & Missiles"
        description="Update a card when something new flies or a range changes. Saving also moves the “Last updated” date on the page."
        actions={
          <Button asChild size="sm">
            <Link href="/admin/space/new">
              <Plus /> Add a card
            </Link>
          </Button>
        }
      />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-2">
        {(Object.keys(AREAS) as Area[]).map((area) => (
          <div key={area} className="space-y-6">
            <Panel
              title={AREAS[area]}
              actions={
                <Button asChild variant="outline" size="sm">
                  <Link href={areaHref(area)} target="_blank">
                    <ExternalLink /> View page
                  </Link>
                </Button>
              }
            >
              <ul className="-my-2 divide-y">
                {entries
                  .filter((e) => e.area === area)
                  .sort((a, b) => (area === "space" ? (a.year ?? 0) - (b.year ?? 0) : 0))
                  .map((e) => (
                    <li key={e.id}>
                      <Link href={`/admin/space/${e.id}`} className="group flex min-h-12 items-center gap-3 py-2">
                        <span className="min-w-0 flex-1 truncate font-medium group-hover:text-primary">{e.name}</span>
                        {e.hidden && <Badge variant="warning">Hidden</Badge>}
                        {e.state !== "original" && <Badge variant="primary">{e.state === "added" ? "Added" : "Edited"}</Badge>}
                        <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{area === "space" ? e.year : KINDS[e.kind]}</span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
              </ul>
            </Panel>
            <Panel>
              <ActionForm action={saveSpaceFacts} className="space-y-4">
                <input type="hidden" name="area" value={area} />
                <TextAreaField
                  name="lines"
                  label={`${AREAS[area]}: facts to know first`}
                  rows={12}
                  defaultValue={readFacts(rows, area).join("\n")}
                  hint="One per line. Start with a year or a name and a colon, e.g. 1975: Aryabhata becomes India's first satellite. Clear the box to bring the original list back."
                />
                <SubmitButton pendingText="Saving…">Save {AREAS[area].toLowerCase()} facts</SubmitButton>
              </ActionForm>
            </Panel>
          </div>
        ))}
      </div>
    </>
  );
}
