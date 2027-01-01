"use client";

import { useState } from "react";
import { ActionForm, SelectField, SubmitButton, TextField } from "@/components/admin/form";
import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { saveAnnouncement } from "@/lib/actions/admin/site-settings";
import { bannerWords, EXAM_PAGE, makeBanner, type BannerMode } from "@/lib/banner";
import type { LastDate } from "@/lib/key-dates";
import { cn } from "@/lib/utils";

const OTHER = "other";
type Show = BannerMode | "off";

const CHOICES: { value: Show; title: string; body: string }[] = [
  { value: "countdown", title: "Countdown", body: "Days left to apply" },
  { value: "message", title: "My own message", body: "Shown exactly as you type it" },
  { value: "off", title: "Off", body: "No line at the top" },
];

export function AnnouncementForm({
  saved,
  last,
  today,
  pages,
}: {
  saved: { show: Show; text: string; href: string; until: string };
  last: LastDate | null;
  today: string;
  pages: { value: string; label: string }[];
}) {
  const [show, setShow] = useState(saved.show);
  const [text, setText] = useState(saved.text);
  const [until, setUntil] = useState(saved.until);
  const [href, setHref] = useState(saved.href);
  const [page, setPage] = useState(!saved.href || pages.some((p) => p.value === saved.href) ? saved.href : OTHER);

  const banner = show === "off" ? null : makeBanner(show, { text, href, until, last });
  const visible = banner && bannerWords(banner, today);

  return (
    <ActionForm action={saveAnnouncement} className="space-y-5">
      <div role="group" aria-label="Preview">
        <p className="mb-1.5 text-sm font-medium">Preview</p>
        {visible ? (
          // Only a picture of the line: its link would leave this page and lose what was typed.
          <div inert className="overflow-hidden rounded-lg border [&>div]:border-b-0">
            <AnnouncementBar banner={banner} serverToday={today} label="Preview of the announcement" />
          </div>
        ) : (
          <p className="flex min-h-10 items-center justify-center rounded-lg border border-dashed px-3 text-sm text-muted-foreground">Nothing shows on the site</p>
        )}
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">What to show</legend>
        <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-1">
          {CHOICES.map((c) => (
            <label
              key={c.value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 transition-colors",
                show === c.value ? "border-primary bg-primary/5" : "hover:bg-muted/50",
              )}
            >
              <input type="radio" name="show" value={c.value} checked={show === c.value} onChange={() => setShow(c.value)} className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]" />
              <span className="min-w-0 text-sm">
                <span className="block font-medium">{c.title}</span>
                <span className="block text-muted-foreground">{c.body}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {show === "countdown" && <p className="text-sm text-muted-foreground">{countdownNote(last, today)}</p>}

      {/* Hidden rather than removed, so switching to the countdown and back keeps the message. */}
      <div hidden={show !== "message"} className="space-y-5">
        <TextField
          name="announcement"
          label="Message"
          maxLength={300}
          value={text}
          onChange={(e) => setText(e.target.value)}
          hint={text.length > 60 ? `${text.length} characters. Over 60 takes more than one line on a phone.` : "About 60 characters fit on one line of a phone."}
        />
        <TextField
          name="until"
          label="Last day to show it (optional)"
          type="date"
          min={today}
          value={until}
          onChange={(e) => setUntil(e.target.value)}
          hint="It goes away by itself after this day. Empty: it stays until you change it."
        />
      </div>

      <div hidden={show === "off"} className="space-y-3">
        <SelectField
          name="linkPage"
          label="Link (optional)"
          emptyLabel={show === "countdown" ? "Exam guide (usual)" : "No link"}
          options={[...pages.filter((p) => show !== "countdown" || p.value !== EXAM_PAGE || page === EXAM_PAGE), { value: OTHER, label: "Another address…" }]}
          defaultValue={page}
          onValueChange={(v) => {
            setPage(v);
            setHref(v === OTHER ? "" : v);
          }}
          hint="The page that opens when a student taps the line."
        />
        {page === OTHER ? (
          <TextField
            name="href"
            label="Address"
            inputMode="url"
            placeholder="https://"
            value={href}
            onChange={(e) => setHref(e.target.value)}
            hint="A page of this site like /pyq, or a full https:// address."
          />
        ) : (
          <input type="hidden" name="href" value={href} />
        )}
      </div>

      <SubmitButton pendingText="Saving…">Save announcement</SubmitButton>
    </ActionForm>
  );
}

function countdownNote(last: LastDate | null, today: string) {
  if (!last) return "There is no last date to apply in the key dates yet, so nothing shows. Add it there and the countdown starts.";
  const date = `${last.day} ${last.year}`;
  return last.iso < today
    ? `${date} has passed, so nothing shows. Put a new last date in the key dates and the countdown starts again.`
    : `Counts down to ${date}, the last date in the key dates, and goes away by itself the next day. If you change the date there, the countdown follows.`;
}
