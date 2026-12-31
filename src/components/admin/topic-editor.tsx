"use client";

import { useState } from "react";
import { ActionForm, CheckboxField, FormError, SelectField, SubmitButton, TextField, textareaClass, useFieldError } from "@/components/admin/form";
import { TopicLinksField } from "@/components/admin/topic-links-field";
import { Notes } from "@/components/content/notes";
import { saveTopic } from "@/lib/actions/admin/content";
import type { TopicLink } from "@/lib/topic-links";
import { cn } from "@/lib/utils";

type Topic = { id?: string; subjectId: string; parentId?: string | null; title: string; slug: string; contentMd: string; isPublished: boolean; links: TopicLink[] };
/** Main topics that can hold subtopics, with their subject. */
type ParentOption = { value: string; label: string; subjectId: string };

function toSlug(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function MarkdownArea({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const error = useFieldError("contentMd");
  return (
    <>
      <textarea
        id="contentMd"
        name="contentMd"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        spellCheck
        className={cn(textareaClass, "min-h-[28rem] font-mono text-sm leading-relaxed lg:min-h-[40rem]")}
      />
      {error && <p className="text-sm text-danger-soft-foreground">{error}</p>}
    </>
  );
}

export function TopicEditor({
  topic,
  subjects,
  parents = [],
  hasSubtopics = false,
  pages,
}: {
  topic: Topic;
  subjects: { value: string; label: string }[];
  parents?: ParentOption[];
  /** A topic with subtopics stays a main topic. */
  hasSubtopics?: boolean;
  /** Pages of the site a link can go to. */
  pages: { value: string; label: string }[];
}) {
  const [subjectId, setSubjectId] = useState(topic.subjectId);
  const [content, setContent] = useState(topic.contentMd);
  const [title, setTitle] = useState(topic.title);
  const [slug, setSlug] = useState(topic.slug);
  const [slugTouched, setSlugTouched] = useState(Boolean(topic.id));
  const [tab, setTab] = useState<"write" | "preview">("write");

  return (
    <ActionForm action={saveTopic} className="space-y-5">
      {topic.id && <input type="hidden" name="id" value={topic.id} />}
      <FormError />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        <TextField
          name="title"
          label="Title"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (!slugTouched) setSlug(toSlug(e.target.value));
          }}
        />
        <TextField
          name="slug"
          label="URL slug"
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value);
          }}
          hint={`Unique across all topics. Used as "topic" in JSON files.`}
        />
        <SelectField name="subjectId" label="Subject" options={subjects} defaultValue={topic.subjectId} onValueChange={setSubjectId} />
        {hasSubtopics ? (
          <p className="text-sm text-muted-foreground md:pt-7">This is a main topic: it has subtopics.</p>
        ) : (
          <SelectField
            key={subjectId}
            name="parentId"
            label="Sits under"
            emptyLabel="Nothing: a main topic"
            placeholder="Nothing: a main topic"
            options={parents.filter((p) => p.subjectId === subjectId && p.value !== topic.id)}
            defaultValue={topic.parentId && parents.some((p) => p.value === topic.parentId && p.subjectId === subjectId) ? topic.parentId : ""}
            hint="Pick a topic to make this a subtopic of it."
          />
        )}
        <CheckboxField
          name="isPublished"
          label="Published"
          hint="Drafts are hidden from the site."
          defaultChecked={topic.isPublished}
          className="md:pt-7"
        />
      </div>

      <TopicLinksField links={topic.links} pages={pages} />

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="contentMd" className="text-sm font-medium">
            Notes (Markdown)
          </label>
          <div className="inline-flex rounded-lg border bg-muted p-0.5 lg:hidden" role="group" aria-label="Editor view">
            {(["write", "preview"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                aria-pressed={tab === t}
                className={cn(
                  "h-8 rounded-md px-3 text-sm font-medium capitalize",
                  tab === t ? "bg-card shadow-sm" : "text-muted-foreground",
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <p className="mb-3 text-sm text-muted-foreground">
          Each <code className="rounded bg-muted px-1">## Heading</code> becomes a collapsible section. Supports
          **bold**, lists, tables, &gt; tips and links. HTML is not allowed.
        </p>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          <div className={cn(tab === "preview" && "hidden lg:block")}>
            <MarkdownArea value={content} onChange={setContent} />
          </div>
          <div
            className={cn(
              "max-h-[40rem] overflow-y-auto rounded-lg border bg-subtle p-4",
              tab === "write" && "hidden lg:block",
            )}
            aria-label="Preview"
          >
            <Notes markdown={content} />
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 -mx-4 flex items-center gap-3 border-t bg-subtle/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-5 sm:px-5">
        <SubmitButton pendingText="Saving…">{topic.id ? "Save topic" : "Create topic"}</SubmitButton>
        <span className="text-sm text-muted-foreground">{content.split(/\s+/).filter(Boolean).length} words</span>
      </div>
    </ActionForm>
  );
}
