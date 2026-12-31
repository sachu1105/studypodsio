"use client";

import { useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { SelectField, TextField, useFieldError } from "@/components/admin/form";
import { Button } from "@/components/ui/button";
import { MAX_TOPIC_LINKS, type TopicLink } from "@/lib/topic-links";

const OTHER = "other";
type Row = TopicLink & { key: number; page: string };

/** Pick a page of the site, or type any address. Choosing a page fills in the wording, which stays editable. */
export function TopicLinksField({ links, pages }: { links: TopicLink[]; pages: { value: string; label: string }[] }) {
  const nextKey = useRef(links.length);
  const [rows, setRows] = useState<Row[]>(() =>
    links.map((l, key) => ({ ...l, key, page: pages.some((p) => p.value === l.href) ? l.href : OTHER })),
  );
  const error = useFieldError("links");
  const set = (key: number, change: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const pageLabel = (href: string) => pages.find((p) => p.value === href)?.label;

  return (
    <fieldset>
      <legend className="text-sm font-medium">Links</legend>
      <p className="mt-1 text-sm text-muted-foreground">
        Buttons under this topic in the syllabus and on its page, e.g. to the Constitution.
      </p>
      <input type="hidden" name="links" value={JSON.stringify(rows.map(({ label, href }) => ({ label, href })))} />
      {rows.length > 0 && (
        <ul className="mt-3 space-y-3">
          {rows.map((r, i) => (
            <li key={r.key} className="flex items-start gap-2 rounded-xl border bg-subtle p-3 sm:p-4">
              <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
                <SelectField
                  name={`linkPage.${i}`}
                  label="Page"
                  placeholder="Choose a page"
                  options={[...pages, { value: OTHER, label: "Another address…" }]}
                  defaultValue={r.page || undefined}
                  onValueChange={(page) => {
                    const href = page === OTHER ? "" : page;
                    // Keep wording the admin wrote themselves.
                    const own = r.label && r.label !== pageLabel(r.href);
                    set(r.key, { page, href, label: own ? r.label : (pageLabel(href) ?? "") });
                  }}
                />
                <TextField name={`links.${i}.label`} label="Button text" maxLength={60} value={r.label} onChange={(e) => set(r.key, { label: e.target.value })} />
                {r.page === OTHER ? (
                  <TextField
                    name={`links.${i}.href`}
                    label="Address"
                    inputMode="url"
                    placeholder="/constitution/21A"
                    hint="A page of this site, or a full https:// address."
                    className="md:col-span-2"
                    value={r.href}
                    onChange={(e) => set(r.key, { href: e.target.value })}
                  />
                ) : (
                  <PageError name={`links.${i}.href`} />
                )}
              </div>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove link ${i + 1}`} onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger-soft-foreground">
          {error}
        </p>
      )}
      {rows.length < MAX_TOPIC_LINKS && (
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setRows((all) => [...all, { key: nextKey.current++, page: "", href: "", label: "" }])}>
          <Plus /> Add a link
        </Button>
      )}
    </fieldset>
  );
}

function PageError({ name }: { name: string }) {
  return useFieldError(name) ? (
    <p role="alert" className="text-sm text-danger-soft-foreground">
      Choose a page.
    </p>
  ) : null;
}
