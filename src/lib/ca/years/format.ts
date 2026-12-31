import { z } from "zod";
import { byDate, monthOf, storyCount } from "./index";
import type { YearContent, YearStory, YearTopic } from "./types";

/**
 * The JSON file for a year-end edition: reading it, checking it, and joining it to what is already published.
 * Uploading a year again adds and updates; nothing disappears unless "replace" is asked for.
 */

const slug = (v: string) =>
  v
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");

/** Ids the page itself uses, so a story can't take them. */
const RESERVED = new Set(["main", "mix-ups", "dial-list"]);

const text = (min: number, max: number) =>
  z
    .string({ message: "is missing" })
    .trim()
    .min(min, min > 1 ? `is too short (at least ${min} characters)` : "is empty")
    .max(max, `is too long (at most ${max} characters)`);
const id = z
  .string()
  .trim()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "may only have lowercase letters, numbers and hyphens")
  .max(60)
  .optional();

const storySchema = z
  .object({
    id,
    when: text(3, 40).refine((v) => monthOf(v) !== null, 'must name a month, such as "18 July" or "November"'),
    title: text(5, 160),
    text: text(20, 1200),
    question: text(5, 300),
    answer: text(1, 200),
    source: text(2, 80),
    source_url: z
      .string({ message: "is missing" })
      .trim()
      .max(2000)
      .refine((v) => /^https?:\/\/\S+$/i.test(v) && URL.canParse(v), "must be a full link starting with https://"),
    note: text(1, 300).optional(),
    big_number: text(1, 24).optional(),
    big_number_label: text(1, 120).optional(),
  })
  .refine((v) => !v.big_number === !v.big_number_label, {
    path: ["big_number"],
    message: "and big_number_label go together: give both or neither",
  });

const fileSchema = z.object({
  year: z.number({ message: "must be a number, such as 2026" }).int().min(2000).max(2100),
  intro: text(10, 400).optional(),
  topics: z
    .array(z.object({ id, title: text(2, 60), stories: z.array(storySchema).max(200) }))
    .max(20)
    .default([]),
  mix_ups: z
    .array(
      z.object({
        title: text(2, 80),
        items: z.array(z.object({ name: text(1, 80), meaning: text(1, 200) })).min(2).max(6),
      }),
    )
    .max(20)
    .default([]),
});

export type YearFile = z.input<typeof fileSchema>;
type Parsed = { ok: true; file: z.output<typeof fileSchema> } | { ok: false; errors: string[] };

const MAX_ERRORS = 30;

/** "Topic 2 (Defence), story 3 (TARA…): source_url is missing". */
function describe(issue: { path: PropertyKey[]; message: string }, raw: unknown): string {
  const where: string[] = [];
  let at: unknown = raw;
  let field = "";
  issue.path.forEach((key, i) => {
    at = (at as Record<PropertyKey, unknown> | undefined)?.[key];
    if (typeof key !== "number") {
      field = String(key);
      return;
    }
    const kind = { topics: "Topic", stories: "story", mix_ups: "Mix-up", items: "item" }[String(issue.path[i - 1])] ?? "Item";
    const title = (at as { title?: unknown } | null | undefined)?.title;
    where.push(`${kind} ${key + 1}${typeof title === "string" && title ? ` (${title.slice(0, 50)})` : ""}`);
    field = "";
  });
  return `${where.length ? `${where.join(", ")}: ` : ""}${field ? `${field} ` : ""}${issue.message}`;
}

export function parseYearFile(input: string): Parsed {
  // Chat assistants wrap JSON in a code fence.
  const body = input.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch (e) {
    return { ok: false, errors: [`This is not valid JSON: ${e instanceof Error ? e.message : "it could not be read"}`] };
  }
  const parsed = fileSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.slice(0, MAX_ERRORS).map((i) => describe(i, raw)) };

  const errors: string[] = [];
  const seen = new Map<string, string>();
  const topics = new Set<string>();
  for (const t of parsed.data.topics) {
    t.id ??= slug(t.title);
    if (!t.id || topics.has(t.id)) errors.push(`Two topics are called "${t.title}": put their stories in one topic`);
    topics.add(t.id);
    for (const s of t.stories) {
      s.id ??= slug(s.title);
      if (!s.id) errors.push(`Story "${s.title}": add an id in English letters`);
      else if (seen.has(s.id)) errors.push(`Two stories have the id "${s.id}": "${seen.get(s.id)}" and "${s.title}"`);
      seen.set(s.id, s.title);
    }
  }
  if (!parsed.data.topics.length && !parsed.data.mix_ups.length && !parsed.data.intro) errors.push("There is nothing in this file to add");
  return errors.length ? { ok: false, errors: errors.slice(0, MAX_ERRORS) } : { ok: true, file: parsed.data };
}

export type YearChanges = { added: string[]; updated: string[]; same: number; removed: string[] };

/** Puts the file into the existing edition. Stories match by id, topics by id, mix-ups by title. */
export function mergeYear(
  existing: YearContent | null,
  file: z.output<typeof fileSchema>,
  replace: boolean,
): { content: YearContent; changes: YearChanges } | { error: string } {
  const before = new Map(existing?.topics.flatMap((t) => t.stories.map((s) => [s.id, { topic: t.id, story: s }] as const)));
  const incoming = new Set(file.topics.flatMap((t) => t.stories.map((s) => s.id!)));
  const changes: YearChanges = { added: [], updated: [], same: 0, removed: [] };

  // A story that is in the file leaves its old place, so it can also move to another topic.
  const topics: YearTopic[] = replace
    ? []
    : (existing?.topics ?? []).map((t) => ({ ...t, stories: t.stories.filter((s) => !incoming.has(s.id)) }));

  for (const t of file.topics) {
    let topic = topics.find((x) => x.id === t.id);
    if (!topic) {
      // The topic keeps its colour on a replace; a new one takes the first colour not in use.
      const kept = existing?.topics.find((x) => x.id === t.id)?.tone;
      const used = new Set(topics.map((x) => x.tone));
      const free = ([1, 2, 3, 4, 5, 6] as const).find((n) => !used.has(n));
      topic = { id: t.id!, title: t.title, tone: kept ?? free ?? (((topics.length % 6) + 1) as YearTopic["tone"]), stories: [] };
      topics.push(topic);
    }
    topic.title = t.title;
    for (const s of t.stories) {
      const story: YearStory = {
        id: s.id!,
        month: monthOf(s.when)!,
        when: s.when,
        title: s.title,
        text: s.text,
        ask: s.question,
        answer: s.answer,
        source: { name: s.source, url: s.source_url },
        ...(s.note ? { caution: s.note } : {}),
        ...(s.big_number && s.big_number_label ? { figure: { value: s.big_number, label: s.big_number_label } } : {}),
      };
      const old = before.get(story.id);
      if (!old) changes.added.push(story.title);
      else if (old.topic !== topic.id || !sameStory(old.story, story)) changes.updated.push(story.title);
      else changes.same++;
      topic.stories.push(story);
    }
  }
  if (replace) changes.removed = [...before.values()].filter((b) => !incoming.has(b.story.id)).map((b) => b.story.title);

  const mixUps = replace ? [] : [...(existing?.mixUps ?? [])];
  for (const m of file.mix_ups) {
    const next = { title: m.title, pairs: m.items.map((i): [string, string] => [i.name, i.meaning]) };
    const at = mixUps.findIndex((x) => x.title === m.title);
    if (at >= 0) mixUps[at] = next;
    else mixUps.push(next);
  }

  const content: YearContent = {
    intro: file.intro ?? existing?.intro ?? "The year's news for the exam. Pick a month, or read topic by topic.",
    topics: topics.filter((t) => t.stories.length).map((t) => ({ ...t, stories: [...t.stories].sort(byDate) })),
    mixUps,
  };
  if (!storyCount(content)) return { error: "An edition needs at least one story." };
  const topicIds = new Set(content.topics.map((t) => t.id));
  for (const t of content.topics) {
    if (RESERVED.has(t.id)) return { error: `Give the topic "${t.title}" another id: "${t.id}" is used by the page.` };
    for (const s of t.stories)
      if (RESERVED.has(s.id) || topicIds.has(s.id)) return { error: `Give the story "${s.title}" another id: "${s.id}" is already used on the page.` };
  }
  return { content, changes };
}

/** Compared field by field: the database does not keep the order of the keys. */
function sameStory(a: YearStory, b: YearStory) {
  const key = (s: YearStory) =>
    JSON.stringify([s.when, s.title, s.text, s.ask, s.answer, s.source.name, s.source.url, s.caution, s.figure?.value, s.figure?.label]);
  return key(a) === key(b);
}

/** The edition as an upload file, to edit and upload again. */
export function toYearFile(year: number, c: YearContent): YearFile {
  return {
    year,
    intro: c.intro,
    topics: c.topics.map((t) => ({
      id: t.id,
      title: t.title,
      stories: t.stories.map((s) => ({
        id: s.id,
        when: s.when,
        title: s.title,
        text: s.text,
        question: s.ask,
        answer: s.answer,
        source: s.source.name,
        source_url: s.source.url,
        ...(s.caution ? { note: s.caution } : {}),
        ...(s.figure ? { big_number: s.figure.value, big_number_label: s.figure.label } : {}),
      })),
    })),
    mix_ups: c.mixUps.map((m) => ({ title: m.title, items: m.pairs.map(([name, meaning]) => ({ name, meaning })) })),
  };
}

/** A small file that passes the check, to show the format. */
export const yearFileExample = (year: number): YearFile => ({
  year,
  intro: "One or two sentences about the year.",
  topics: [
    {
      title: "Kerala",
      stories: [
        {
          when: "18 July",
          title: "A short headline",
          text: "Two to four short sentences: what happened, who, where, and the numbers.",
          question: "The question an exam could ask?",
          answer: "Its answer",
          source: "The Hindu",
          source_url: "https://www.thehindu.com/the-article",
          note: "Optional. Anything uncertain about the story.",
          big_number: "100 km",
          big_number_label: "optional, only for the biggest stories",
        },
      ],
    },
  ],
  mix_ups: [
    {
      title: "Two things that sound alike",
      items: [
        { name: "First one", meaning: "What it is" },
        { name: "Second one", meaning: "What it is" },
      ],
    },
  ],
});

/** For turning loose notes into the file with a chat assistant. */
export const yearPrompt = (year: number) => `Turn the notes at the end into one JSON file for a year-end current affairs page (Kerala High Court Assistant exam).

Rules
- Reply with the JSON only, in exactly this shape.
- "when" names the date or the month: "18 July", "1–10 April" or "November".
- "text" is 2 to 4 short, simple sentences in your own words.
- "question" is one an exam could ask, and must not give away its "answer".
- Every story needs a real "source" and "source_url". Never invent a link. If you can't find one, leave the story out and list it after the JSON.
- "note" is only for facts that are disputed or uncertain. "big_number" and "big_number_label" are only for the 1 or 2 biggest stories of a topic. Leave out fields you don't use.
- Topics can be Kerala, India, World, Sports, Awards, Economy, Appointments, Space, Defence, Science and nature.

${JSON.stringify(yearFileExample(year), null, 2)}

Notes:
`;
