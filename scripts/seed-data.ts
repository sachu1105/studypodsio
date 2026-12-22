/*
 * The v2 exam structure for Kerala High Court Assistant, with sample content for development and demos.
 * Notes and questions come from ./seed-content (written as study samples, not official material).
 * The sample PYQ papers below are PLACEHOLDERS: replace them with the real papers via Admin → Import.
 */
import { subjects as legacy, type SeedQuestion } from "./seed-content";

export { exam, siteSettings, unverifiedAiQuestions } from "./seed-content";
export type { SeedQuestion } from "./seed-content";

type Difficulty = "easy" | "medium" | "hard";

export type SeedTopicQuestion = SeedQuestion & { important?: boolean; difficulty?: Difficulty };

export type SeedTopic = {
  title: string;
  slug: string;
  content: string;
  weightageNote?: string;
  /** False for current-affairs topics (their old PYQ answers may be outdated). */
  isStaticGk?: boolean;
  questions: SeedTopicQuestion[];
};

export type SeedSubject = {
  name: string;
  slug: string;
  kind: "objective" | "descriptive";
  marks: number | null;
  topics: SeedTopic[];
};

// ── Reuse the original six topics, split into the real topic list ─────────────
const legacyTopic = (slug: string) => {
  const t = legacy.flatMap((s) => s.topics).find((x) => x.slug === slug);
  if (!t) throw new Error(`seed-content has no topic "${slug}"`);
  return t;
};

/** Questions by index from an original topic; the first `important` of them are flagged important. */
function pick(slug: string, idx: number[], opts: { important?: number; difficulty?: Difficulty[] } = {}) {
  const t = legacyTopic(slug);
  return idx.map((i, n) => ({
    ...t.questions[i],
    important: n < (opts.important ?? 1),
    difficulty: opts.difficulty?.[n] ?? "easy",
  }));
}

/** The intro (before the first "## ") and/or the named "## " sections of an original topic's notes. */
function notes(slug: string, headings: string[], withIntro = false) {
  const md = legacyTopic(slug).content;
  const parts = md.split(/\n(?=## )/);
  const intro = parts[0].startsWith("## ") ? "" : parts[0].trim();
  const sections = parts.filter((p) => p.startsWith("## ") && headings.some((h) => p.startsWith(`## ${h}`)));
  return [withIntro ? intro : "", ...sections.map((x) => x.trim())].filter(Boolean).join("\n\n");
}

const empty = (title: string, slug: string, extra: Partial<SeedTopic> = {}): SeedTopic => ({
  title,
  slug,
  content: "",
  questions: [],
  ...extra,
});

export const subjects: SeedSubject[] = [
  {
    name: "General English",
    slug: "general-english",
    kind: "objective",
    marks: 50,
    topics: [
      {
        title: "Synonyms & Antonyms",
        slug: "synonyms-antonyms",
        content: notes(
          "vocabulary-synonyms-antonyms-idioms",
          ["How to approach synonym", "High-frequency words"],
          true,
        ),
        weightageNote: "Usually 4–6 questions",
        questions: pick("vocabulary-synonyms-antonyms-idioms", [0, 1], { important: 2 }),
      },
      {
        title: "Idioms & Phrases",
        slug: "idioms-phrases",
        content: notes("vocabulary-synonyms-antonyms-idioms", ["Common idioms", "Legal terms worth knowing"]),
        questions: pick("vocabulary-synonyms-antonyms-idioms", [2, 4], { difficulty: ["easy", "medium"] }),
      },
      empty("Phrasal Verbs", "phrasal-verbs"),
      {
        title: "One-word Substitutions",
        slug: "one-word-substitutions",
        content: "",
        questions: pick("vocabulary-synonyms-antonyms-idioms", [3]),
      },
      {
        title: "Prepositions & Articles",
        slug: "prepositions-articles",
        content: legacyTopic("articles-prepositions-parts-of-speech").content,
        questions: pick("articles-prepositions-parts-of-speech", [0, 1, 2, 3, 4], {
          important: 2,
          difficulty: ["easy", "easy", "easy", "easy", "medium"],
        }),
      },
      empty("Tenses & Subject-Verb Agreement", "tenses-subject-verb-agreement"),
      empty("Active & Passive Voice", "active-passive-voice"),
      empty("Direct & Indirect Speech", "direct-indirect-speech"),
      empty("Sentence Correction", "sentence-correction"),
      empty("Reading Comprehension", "reading-comprehension"),
    ],
  },
  {
    name: "General Knowledge",
    slug: "general-knowledge",
    kind: "objective",
    marks: 40,
    topics: [
      {
        title: "Indian Constitution & Polity",
        slug: "indian-constitution-polity",
        content: legacyTopic("indian-constitution-basics").content,
        weightageNote: "A reliable scorer: 3–5 questions most years",
        questions: pick("indian-constitution-basics", [0, 1, 2, 3, 4], {
          important: 3,
          difficulty: ["easy", "easy", "medium", "medium", "easy"],
        }),
      },
      empty("Indian History & Freedom Movement", "indian-history-freedom-movement"),
      {
        title: "Kerala History & Renaissance",
        slug: "kerala-renaissance",
        content: notes(
          "kerala-geography-renaissance",
          ["Renaissance leaders", "Important struggles"],
          true,
        ),
        questions: pick("kerala-geography-renaissance", [0, 2, 3], { important: 2 }),
      },
      empty("Indian Geography", "indian-geography"),
      {
        title: "Kerala Geography",
        slug: "kerala-geography",
        content: notes("kerala-geography-renaissance", ["Kerala at a glance"]),
        questions: pick("kerala-geography-renaissance", [1, 4]),
      },
      empty("General Science", "general-science"),
      empty("Information Technology", "information-technology"),
      empty("National Current Affairs", "national-current-affairs", { isStaticGk: false }),
      empty("Kerala Current Affairs", "kerala-current-affairs", { isStaticGk: false }),
      empty("Important National & International Events", "national-international-events", { isStaticGk: false }),
    ],
  },
  {
    name: "Basic Mathematics & Mental Ability",
    slug: "mathematics-mental-ability",
    kind: "objective",
    marks: 10,
    topics: [
      {
        title: "Percentages",
        slug: "percentages",
        content: notes("percentages-and-ratios", ["Percentage basics", "Handy fractions", "Successive change"], true),
        questions: pick("percentages-and-ratios", [0, 1, 4], { important: 2, difficulty: ["easy", "easy", "medium"] }),
      },
      {
        title: "Ratio & Proportion",
        slug: "ratio-proportion",
        content: notes("percentages-and-ratios", ["Ratios"]),
        questions: pick("percentages-and-ratios", [2, 3], { difficulty: ["easy", "medium"] }),
      },
      empty("Profit & Loss", "profit-loss"),
      empty("Simple & Compound Interest", "simple-compound-interest"),
      empty("Time & Work", "time-work"),
      empty("Time, Speed & Distance", "time-speed-distance"),
      {
        title: "Number Series",
        slug: "number-series",
        content: notes("number-series-and-coding", ["Number series checklist", "Example"], true),
        questions: pick("number-series-and-coding", [0, 1, 3], { important: 2 }),
      },
      {
        title: "Coding & Decoding",
        slug: "coding-decoding",
        content: notes("number-series-and-coding", ["Coding-decoding"]),
        questions: pick("number-series-and-coding", [2, 4], { difficulty: ["easy", "medium"] }),
      },
      empty("Logical Reasoning", "logical-reasoning"),
      empty("Basic Mathematical Operations", "basic-mathematical-operations"),
    ],
  },
  {
    // Writing types are ordinary topics here: admins add, rename or remove them like any topic.
    name: "Descriptive Test",
    slug: "descriptive",
    kind: "descriptive",
    marks: null,
    topics: [
      empty("Essay", "essay", { content: "Short essays on social, legal and current topics." }),
      empty("Précis", "precis", { content: "Condense a passage to about one-third of its length, in your own words." }),
      empty("Letter", "letter", { content: "Formal and official letters: applications, complaints, letters to the editor." }),
      empty("Report", "report", { content: "Short factual reports on an event or a situation." }),
      empty("Comprehension", "comprehension", { content: "Answer questions on an unseen passage." }),
    ],
  },
];

/** Unverified AI questions (to show the admin review flow) now point at the new topics. */
export const unverifiedAiTopicSlugs: Record<string, string> = {
  "indian-constitution-basics": "indian-constitution-polity",
  "percentages-and-ratios": "percentages",
};

export const sampleBundle = {
  title: "Previous Year Questions Pack (sample)",
  description:
    "Sample paid bundle for testing the purchase flow: it holds the sample 2024 descriptive paper. Replace it from the admin panel.",
  priceInr: 99,
};

// ── Sample previous-year papers (PLACEHOLDER content) ─────────────────────────
type PaperQ = SeedQuestion & { no: number; topic: string; outdated?: boolean };

export const samplePyqPaper = {
  year: 2024,
  paperType: "objective" as const,
  title: "Sample objective paper 2024 (placeholder questions)",
  durationMinutes: 15,
  marksPerQuestion: 1,
  negativeMark: 0.25,
  sourceNote:
    "Placeholder questions for development, not the official paper. Import the real paper from Admin → Import.",
  questions: [
    {
      no: 1,
      topic: "synonyms-antonyms",
      q: "Choose the synonym of “Candid”.",
      a: "Frank",
      b: "Secretive",
      c: "Careless",
      d: "Gentle",
      correct: "a",
      explanation: "*Candid* means truthful and straightforward: **frank**.",
    },
    {
      no: 2,
      topic: "synonyms-antonyms",
      q: "Choose the antonym of “Diligent”.",
      a: "Industrious",
      b: "Lazy",
      c: "Careful",
      d: "Busy",
      correct: "b",
      explanation: "*Diligent* means hard-working; its opposite is **lazy**.",
    },
    {
      no: 3,
      topic: "idioms-phrases",
      q: "The idiom “to bite the bullet” means:",
      a: "To act violently",
      b: "To face a difficult situation bravely",
      c: "To avoid a problem",
      d: "To speak harshly",
      correct: "b",
      explanation: "It means to accept something unpleasant and face it with courage.",
    },
    {
      no: 4,
      topic: "prepositions-articles",
      q: "Fill in the blank: She has lived in Kochi ___ five years.",
      a: "since",
      b: "from",
      c: "for",
      d: "by",
      correct: "c",
      explanation: "Use **for** with a length of time and **since** with a starting point.",
    },
    {
      no: 5,
      topic: "sentence-correction",
      q: "Choose the correct sentence.",
      a: "Each of the students have a book.",
      b: "Each of the students has a book.",
      c: "Each of the student has a book.",
      d: "Each of the students having a book.",
      correct: "b",
      explanation: "*Each* is singular, so it takes the singular verb **has**.",
    },
    {
      no: 6,
      topic: "indian-constitution-polity",
      q: "Which Article of the Constitution abolishes untouchability?",
      a: "Article 14",
      b: "Article 17",
      c: "Article 21",
      d: "Article 32",
      correct: "b",
      explanation: "**Article 17** abolishes untouchability and forbids its practice in any form.",
    },
    {
      no: 7,
      topic: "kerala-renaissance",
      q: "Who founded the Sadhu Jana Paripalana Sangham?",
      a: "Sree Narayana Guru",
      b: "Chattampi Swamikal",
      c: "Ayyankali",
      d: "Mannathu Padmanabhan",
      correct: "c",
      explanation: "**Ayyankali** founded the Sadhu Jana Paripalana Sangham in 1907.",
    },
    {
      no: 8,
      topic: "general-science",
      q: "Which gas do plants take in for photosynthesis?",
      a: "Oxygen",
      b: "Nitrogen",
      c: "Carbon dioxide",
      d: "Hydrogen",
      correct: "c",
      explanation: "Plants use **carbon dioxide**, water and sunlight to make glucose, releasing oxygen.",
    },
    {
      no: 9,
      topic: "national-current-affairs",
      q: "(Placeholder current-affairs question) Which body sets India's repo rate?",
      a: "Ministry of Finance",
      b: "Reserve Bank of India",
      c: "NITI Aayog",
      d: "SEBI",
      correct: "b",
      explanation: "The **RBI's Monetary Policy Committee** sets the repo rate.",
      outdated: true,
    },
    {
      no: 10,
      topic: "percentages",
      q: "What is 15% of 240?",
      a: "24",
      b: "32",
      c: "36",
      d: "40",
      correct: "c",
      explanation: "10% of 240 is 24 and 5% is 12, so 15% = **36**.",
    },
  ] satisfies PaperQ[],
};

export const sampleDescriptivePaper = {
  year: 2024,
  paperType: "descriptive" as const,
  title: "Sample descriptive paper 2024 (placeholder questions)",
  durationMinutes: 40,
  sourceNote: "Placeholder questions for development, not the official paper.",
  questions: [
    {
      no: 1,
      writingType: "precis",
      prompt: "Write a précis of the following passage in about one-third of its length. Give it a suitable title.",
      passage: `Courts exist to settle disputes fairly, but justice that arrives too late often fails the very people it is meant to protect. In many parts of the country, cases remain pending for years because of a shortage of judges, frequent adjournments and slow movement of records between offices. Litigants spend money and time travelling to court only to find that their matter has been postponed again. Witnesses forget details, documents are misplaced and the cost of pursuing a case rises steadily.

Technology offers part of the answer. Electronic filing lets lawyers submit papers without standing in queues, and case information systems allow anyone to check the status of a matter online. Video hearings save travel for parties who live far away, and digital records cannot be lost in a crowded storeroom. Yet technology alone is not enough. Courts also need adequate staff, clear rules that discourage needless adjournments, and training so that clerks and judges can use new systems with confidence. When these work together, the promise of timely justice becomes real.`,
      wordLimit: 70,
      marks: 10,
      suggestedMinutes: 15,
      modelAnswer: `**Towards Timely Justice**

Justice delayed often fails those it should protect. Cases stay pending for years because of too few judges, repeated adjournments and slow handling of records, which raises costs for litigants and weakens evidence. Technology such as e-filing, online case status, video hearings and digital records can help, but courts also need enough staff, rules against needless adjournments and proper training. Together these can make timely justice a reality.`,
      rubric: [
        { point: "Keeps all key ideas: causes of delay, its effects, technology, and what else is needed", marks: 4 },
        { point: "Within the word limit (about one-third of the passage)", marks: 2 },
        { point: "In own words, without copying whole sentences", marks: 2 },
        { point: "Suitable title, correct grammar and spelling", marks: 2 },
      ],
    },
    {
      no: 2,
      writingType: "letter",
      prompt:
        "You are Anjali R., residing at Kakkanad, Kochi. Write a letter to the Secretary of the Thrikkakara Municipality complaining about broken streetlights on your road and requesting urgent repairs.",
      passage: "",
      wordLimit: 150,
      marks: 10,
      suggestedMinutes: 15,
      modelAnswer: `Anjali R.
Rose Villa, Civil Line Road
Kakkanad, Kochi – 682030

17 March 2024

The Secretary
Thrikkakara Municipality
Kakkanad, Kochi

Sir/Madam,

**Subject: Repair of broken streetlights on Civil Line Road**

I write to bring to your notice that six streetlights on Civil Line Road, Kakkanad, have not been working for the past three weeks. The road is used by many students and office workers who return home after dark, and the lack of lighting has made it unsafe. Two minor accidents have already been reported near the junction.

I request you to arrange for the lights to be repaired at the earliest and to ensure that they are checked regularly.

Thanking you,

Yours faithfully,
(Signature)
Anjali R.`,
      rubric: [
        { point: "Correct format: sender's address, date, receiver's address, subject, salutation, close", marks: 3 },
        { point: "States the problem clearly with specific details (place, duration, effect)", marks: 3 },
        { point: "Makes a clear, polite request for action", marks: 2 },
        { point: "Formal tone, within the word limit, correct language", marks: 2 },
      ],
    },
  ],
};

export const writingGuides = [
  {
    writingType: "precis",
    title: "How to write a précis",
    content: `A précis is a short, clear summary of a passage in your own words, usually about **one-third** of the original length.

## Structure

1. **Title**: a short phrase that captures the central idea.
2. **One paragraph**: the main idea first, then the supporting points in a logical order.

## Step by step

1. Read the passage twice. Underline the central idea and 3–5 supporting points.
2. Count the words in the passage and work out your target (one-third).
3. Write a rough draft in your own words, without looking at the passage line by line.
4. Cut repetition, examples and illustrations. Keep facts and conclusions.
5. Check the word count, then write the final copy with a title.

## Do's and don'ts

| Do | Don't |
| --- | --- |
| Use your own words | Copy sentences from the passage |
| Write in the third person, reported style | Add your own opinions or new facts |
| Keep the author's order of ideas | Use abbreviations or bullet points |
| Stay close to the word limit | Leave out the title |

## Common mistakes

- **Too long**: going well over one-third costs marks even if the content is good.
- **Lifting phrases**: examiners notice copied sentences at once.
- **Missing the conclusion**: the last point of a passage is often the most important.

## Worked sample

> **Passage idea**: Libraries are changing. Readers now borrow e-books and use online catalogues, and libraries run workshops and reading clubs. Yet many people still value the quiet space and the help of librarians.

> **Précis**: *Changing libraries*. Libraries have moved beyond lending books: they now offer e-books, online catalogues and community programmes, while still valued for quiet study and expert help.

*Why it works*: the title names the theme; one sentence covers the change and one what endures; no examples are copied.`,
  },
  {
    writingType: "letter",
    title: "How to write a formal letter",
    content: `Formal letters are written to officials, organisations and newspapers. Format carries marks, so learn it until it is automatic.

## Format

1. **Sender's address** and **date** (top left).
2. **Receiver's designation and address**.
3. **Subject**: one line, starting with *Subject:*.
4. **Salutation**: *Sir/Madam,*
5. **Body**: three short paragraphs: the reason for writing, the details, the request or action expected.
6. **Close**: *Yours faithfully,* then your name.

## Tone and language

- Polite and direct. Say what you want in the first paragraph.
- Use complete sentences. No slang, no contractions (*don't*, *can't*).
- Give specific details: places, dates, numbers.

## Common mistakes

- *Yours sincerely* to an unnamed official: use **Yours faithfully**.
- A vague subject line such as *Complaint*. Say what the complaint is about.
- Writing an essay instead of a request: keep to the point and the word limit.

## Checklist before you finish

- [ ] Addresses, date and subject present
- [ ] Problem stated with details
- [ ] Clear request at the end
- [ ] Within the word limit`,
  },
];
