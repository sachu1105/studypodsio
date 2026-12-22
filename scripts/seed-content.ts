/*
 * Sample notes and questions for local development and demos. Not official exam material.
 * scripts/seed-data.ts arranges this content into the v2 exam structure (subjects → topics).
 */

type Opt = "a" | "b" | "c" | "d";

export type SeedQuestion = {
  q: string;
  a: string;
  b: string;
  c: string;
  d: string;
  correct: Opt;
  explanation: string;
};

export type SeedTopic = {
  title: string;
  slug: string;
  content: string;
  questions: SeedQuestion[];
};

export type SeedSubject = { name: string; topics: SeedTopic[] };

export const exam = {
  slug: "kerala-hc-assistant",
  name: "Kerala High Court Assistant",
  description:
    "Recruitment exam for the post of Assistant in the High Court of Kerala. The objective test covers General English, General Knowledge & Current Affairs, and Quantitative Aptitude & Mental Ability.",
};

export const siteSettings = {
  keyDatesMd: [
    "- **Notification:** To be announced",
    "- **Last date to apply:** To be announced",
    "- **Objective test:** To be announced",
  ].join("\n"),
  announcement: "Welcome to StudyPods! Start with any topic in the syllabus. Good luck with your preparation.",
  announcementActive: true,
};

export const subjects: SeedSubject[] = [
  {
    name: "General English",
    topics: [
      {
        title: "Articles, Prepositions & Parts of Speech",
        slug: "articles-prepositions-parts-of-speech",
        content: `Grammar questions in the objective test are short and direct. Most can be answered in under 30 seconds once you know the rules below.

## Articles: a, an, the

- Use **a** before a consonant *sound*: *a university*, *a one-rupee coin*.
- Use **an** before a vowel *sound*: *an hour*, *an honest man*, *an MLA*.
- Use **the** for something specific or unique: *the Sun*, *the Constitution of India*.

> Tip: go by the sound, not the spelling. "Hour" starts with a vowel sound, so it is *an hour*.

## When to use "the"

| Use "the" with | Example |
| --- | --- |
| Rivers, seas, oceans | the Periyar, the Arabian Sea |
| Mountain ranges | the Western Ghats |
| Unique things | the Sun, the Earth |
| Superlatives | the tallest building |

Do **not** use "the" with single mountains (Anamudi), most countries (India), or languages (Malayalam).

## Prepositions of time

- **at** for exact times: *at 10 a.m.*
- **on** for days and dates: *on Monday*, *on 26 January*
- **in** for months, years, longer periods: *in March*, *in 1956*
- **since** for a starting point: *since 2015*
- **for** for a duration: *for five years*

## Parts of speech at a glance

1. **Noun**: names a person, place or thing (*court, Kochi*).
2. **Pronoun**: replaces a noun (*he, they*).
3. **Verb**: shows action or state (*argue, is*).
4. **Adjective**: describes a noun (*honest judge*).
5. **Adverb**: describes a verb, adjective or adverb (*speaks clearly*).
6. **Preposition**: shows relation (*on, under, since*).
7. **Conjunction**: joins (*and, but, because*).
8. **Interjection**: expresses emotion (*Alas!*).`,
        questions: [
          {
            q: "Choose the correct article: He is ___ honest man.",
            a: "a",
            b: "an",
            c: "the",
            d: "No article",
            correct: "b",
            explanation:
              "*Honest* begins with a silent **h**, so it starts with a vowel sound. Use **an** before vowel sounds.",
          },
          {
            q: "In the sentence “She sings beautifully”, the word “beautifully” is a/an:",
            a: "Adjective",
            b: "Adverb",
            c: "Noun",
            d: "Verb",
            correct: "b",
            explanation: "*Beautifully* describes **how** she sings, so it modifies a verb: an **adverb**.",
          },
          {
            q: "Fill in the blank: ___ Periyar is the longest river in Kerala.",
            a: "A",
            b: "An",
            c: "The",
            d: "No article",
            correct: "c",
            explanation: "Names of rivers take the definite article: **the** Periyar, **the** Ganga.",
          },
          {
            q: "Identify the preposition: “The file is on the table.”",
            a: "file",
            b: "is",
            c: "on",
            d: "table",
            correct: "c",
            explanation: "**On** shows the relation between *file* and *table*, so it is the preposition.",
          },
          {
            q: "Fill in the blank: I have worked here ___ 2015.",
            a: "for",
            b: "since",
            c: "from",
            d: "by",
            correct: "b",
            explanation:
              "Use **since** with a point in time (2015) and **for** with a duration (ten years).",
          },
        ],
      },
      {
        title: "Vocabulary: Synonyms, Antonyms & Idioms",
        slug: "vocabulary-synonyms-antonyms-idioms",
        content: `Vocabulary questions reward steady daily practice more than last-minute cramming. Learn words in small groups and revise them often.

## How to approach synonym and antonym questions

1. Read the word and **predict** a meaning before looking at the options.
2. Eliminate options with the wrong "charge" (positive vs negative).
3. Watch for traps: an antonym is often placed among the synonym options.

## High-frequency words

| Word | Meaning | Opposite |
| --- | --- | --- |
| Abundant | plentiful | scarce |
| Benevolent | kind, generous | malevolent |
| Candid | frank, honest | evasive |
| Diligent | hard-working | lazy |
| Obscure | not well known | famous |

## Common idioms

- **Burn the midnight oil**: work late into the night.
- **A blessing in disguise**: something good that first seemed bad.
- **Hit the nail on the head**: describe exactly what is causing a problem.
- **Bite the bullet**: face a difficult situation bravely.

## Legal terms worth knowing

Since this is a court recruitment exam, a few Latin terms appear often:

- **Sub judice**: under consideration by a court; not to be discussed publicly.
- **Suo motu**: on its own motion, without a formal request.
- **Ex parte**: done in the absence of one party.
- **Bona fide**: in good faith; genuine.`,
        questions: [
          {
            q: "Choose the synonym of “Abundant”.",
            a: "Scarce",
            b: "Plentiful",
            c: "Rare",
            d: "Tiny",
            correct: "b",
            explanation: "*Abundant* means existing in large quantities: **plentiful**. *Scarce* is its opposite.",
          },
          {
            q: "Choose the antonym of “Benevolent”.",
            a: "Kind",
            b: "Generous",
            c: "Malevolent",
            d: "Charitable",
            correct: "c",
            explanation:
              "*Benevolent* means well-meaning and kind. Its opposite is **malevolent** (wishing harm). The other options are synonyms.",
          },
          {
            q: "The idiom “to burn the midnight oil” means:",
            a: "To waste resources",
            b: "To work late into the night",
            c: "To start a fire",
            d: "To celebrate a festival",
            correct: "b",
            explanation: "It means to study or work late at night, from the days of oil lamps.",
          },
          {
            q: "One word for “a person who speaks many languages”:",
            a: "Polyglot",
            b: "Bibliophile",
            c: "Philanthropist",
            d: "Optimist",
            correct: "a",
            explanation:
              "A **polyglot** speaks many languages. A bibliophile loves books; a philanthropist donates to good causes.",
          },
          {
            q: "The legal term “sub judice” means:",
            a: "Under consideration by a court",
            b: "Already decided by a court",
            c: "Against the law",
            d: "Outside the court's jurisdiction",
            correct: "a",
            explanation:
              "A matter that is **sub judice** is still being considered by a court and should not be publicly discussed in a way that could prejudice it.",
          },
        ],
      },
    ],
  },
  {
    name: "General Knowledge & Current Affairs",
    topics: [
      {
        title: "The Constitution of India: Basics",
        slug: "indian-constitution-basics",
        content: `The Constitution is one of the most reliable scoring areas. Facts don't change, so revision pays off.

## Making of the Constitution

- The **Constituent Assembly** first met on **9 December 1946**.
- **Dr. B. R. Ambedkar** chaired the **Drafting Committee**.
- **Dr. Rajendra Prasad** was President of the Constituent Assembly.
- The Constitution was **adopted on 26 November 1949** (now observed as Constitution Day).
- It **came into force on 26 January 1950** (Republic Day).

## Important parts

| Part | Subject | Articles |
| --- | --- | --- |
| III | Fundamental Rights | 12–35 |
| IV | Directive Principles of State Policy | 36–51 |
| IV-A | Fundamental Duties | 51A |
| VI | The States (including High Courts) | 152–237 |

## Fundamental Rights to remember

- **Article 14**: equality before law.
- **Article 19**: six freedoms, including speech and expression.
- **Article 21**: protection of life and personal liberty.
- **Article 32**: right to constitutional remedies. Dr. Ambedkar called it the "heart and soul" of the Constitution.

## Amendments that come up often

- **42nd Amendment (1976)**: added *socialist*, *secular* and *integrity* to the Preamble; added Fundamental Duties (Part IV-A).
- **86th Amendment (2002)**: made education a fundamental right for children aged 6–14 (Article 21A) and added the 11th Fundamental Duty.

## High Courts

- **Article 214**: there shall be a High Court for each State.
- The **High Court of Kerala** sits at **Ernakulam, Kochi**. It also has jurisdiction over the Union Territory of **Lakshadweep**.`,
        questions: [
          {
            q: "The Constitution of India came into force on:",
            a: "26 November 1949",
            b: "26 January 1950",
            c: "15 August 1947",
            d: "26 January 1949",
            correct: "b",
            explanation:
              "It was **adopted** on 26 November 1949 and **came into force** on 26 January 1950, which is celebrated as Republic Day.",
          },
          {
            q: "Who was the Chairman of the Drafting Committee of the Constitution?",
            a: "Dr. Rajendra Prasad",
            b: "Jawaharlal Nehru",
            c: "Dr. B. R. Ambedkar",
            d: "Sardar Vallabhbhai Patel",
            correct: "c",
            explanation:
              "**Dr. B. R. Ambedkar** chaired the Drafting Committee. Dr. Rajendra Prasad was President of the Constituent Assembly.",
          },
          {
            q: "Fundamental Duties were added to the Constitution by which amendment?",
            a: "42nd Amendment",
            b: "44th Amendment",
            c: "52nd Amendment",
            d: "61st Amendment",
            correct: "a",
            explanation:
              "The **42nd Amendment (1976)** inserted Part IV-A (Article 51A) with ten Fundamental Duties. The 86th Amendment later added the eleventh.",
          },
          {
            q: "Which Article did Dr. B. R. Ambedkar call the “heart and soul” of the Constitution?",
            a: "Article 14",
            b: "Article 19",
            c: "Article 21",
            d: "Article 32",
            correct: "d",
            explanation:
              "**Article 32**, the right to constitutional remedies, lets citizens approach the Supreme Court directly to enforce Fundamental Rights.",
          },
          {
            q: "The High Court of Kerala is located at:",
            a: "Thiruvananthapuram",
            b: "Kochi (Ernakulam)",
            c: "Kozhikode",
            d: "Thrissur",
            correct: "b",
            explanation:
              "The High Court of Kerala sits at **Ernakulam, Kochi**, and also has jurisdiction over Lakshadweep.",
          },
        ],
      },
      {
        title: "Kerala: Geography & Renaissance / കേരളം",
        slug: "kerala-geography-renaissance",
        content: `Questions on Kerala are often asked in Malayalam as well as English. Key facts are given in both languages.

## Kerala at a glance · കേരളം ഒറ്റനോട്ടത്തിൽ

- Formed on **1 November 1956** (കേരളപ്പിറവി).
- **14 districts**. Capital: **Thiruvananthapuram**.
- Longest river: **Periyar** (പെരിയാർ), about 244 km.
- Highest peak: **Anamudi** (ആനമുടി), 2,695 m, in Idukki district.

## Renaissance leaders · നവോത്ഥാന നായകർ

| Leader | Contribution |
| --- | --- |
| Sree Narayana Guru | Founded **SNDP Yogam** (1903). "One caste, one religion, one God for man." |
| Ayyankali | Founded **Sadhu Jana Paripalana Sangham** (1907); led the Villuvandi Samaram. |
| Chattampi Swamikal | Social reformer and scholar; author of *Vedadhikara Nirupanam*. |
| Mannathu Padmanabhan | Founded the **Nair Service Society** (1914). |

## Important struggles · പ്രധാന സമരങ്ങൾ

- **Vaikom Satyagraha** (വൈക്കം സത്യാഗ്രഹം), **1924–25**: for the right of all castes to use the roads around the Vaikom temple.
- **Guruvayur Satyagraha**, **1931–32**: for temple entry; led by K. Kelappan.
- **Temple Entry Proclamation**, **1936**: issued by the Maharaja of Travancore.

> ഓർമ്മിക്കാൻ: വൈക്കം സത്യാഗ്രഹം 1924-ൽ ആരംഭിച്ചു.`,
        questions: [
          {
            q: "When was the state of Kerala formed?\nകേരള സംസ്ഥാനം രൂപീകൃതമായത് എന്ന്?",
            a: "1 November 1956",
            b: "26 January 1950",
            c: "1 November 1957",
            d: "15 August 1947",
            correct: "a",
            explanation:
              "Kerala was formed on **1 November 1956** under the States Reorganisation Act. The day is celebrated as *Keralappiravi* (കേരളപ്പിറവി).",
          },
          {
            q: "Which is the longest river in Kerala?\nകേരളത്തിലെ ഏറ്റവും നീളം കൂടിയ നദി ഏത്?",
            a: "Bharathapuzha",
            b: "Pamba",
            c: "Periyar",
            d: "Chaliyar",
            correct: "c",
            explanation:
              "The **Periyar** (പെരിയാർ), about 244 km long, is the longest river in Kerala. Bharathapuzha is the second longest.",
          },
          {
            q: "In which year was the SNDP Yogam founded?\nഎസ്.എൻ.ഡി.പി യോഗം സ്ഥാപിതമായ വർഷം?",
            a: "1888",
            b: "1903",
            c: "1914",
            d: "1924",
            correct: "b",
            explanation:
              "The **Sree Narayana Dharma Paripalana Yogam** was founded in **1903** with Sree Narayana Guru as its president.",
          },
          {
            q: "In which year did the Vaikom Satyagraha begin?\nവൈക്കം സത്യാഗ്രഹം ആരംഭിച്ച വർഷം?",
            a: "1924",
            b: "1931",
            c: "1936",
            d: "1919",
            correct: "a",
            explanation:
              "The **Vaikom Satyagraha** began on 30 March **1924** and continued until 1925.",
          },
          {
            q: "Which is the highest peak in Kerala?\nകേരളത്തിലെ ഏറ്റവും ഉയരം കൂടിയ കൊടുമുടി ഏത്?",
            a: "Agasthyamala",
            b: "Chembra",
            c: "Anamudi",
            d: "Meesapulimala",
            correct: "c",
            explanation:
              "**Anamudi** (ആനമുടി), 2,695 m, in Idukki district, is the highest peak in Kerala and in South India.",
          },
        ],
      },
    ],
  },
  {
    name: "Quantitative Aptitude & Mental Ability",
    topics: [
      {
        title: "Percentages & Ratios",
        slug: "percentages-and-ratios",
        content: `Percentages and ratios appear in almost every paper. Learn a few shortcuts and you will save minutes.

## Percentage basics

- *x*% of *y* = (*x* × *y*) ÷ 100
- **Percentage change** = (change ÷ original) × 100
- 10% of a number: move the decimal one place left. 20% is double that.

## Handy fractions

| Percentage | Fraction |
| --- | --- |
| 12.5% | 1/8 |
| 20% | 1/5 |
| 25% | 1/4 |
| 33⅓% | 1/3 |
| 50% | 1/2 |

## Successive change

An increase of *a*% followed by a change of *b*% gives a net change of:

**a + b + (a × b) ÷ 100**

Example: +10% then −10% → 10 − 10 + (10 × −10) ÷ 100 = **−1%**.

## Ratios

- To divide an amount in the ratio *m* : *n*, the shares are amount × *m*/(*m*+*n*) and amount × *n*/(*m*+*n*).
- To combine A : B and B : C, make the B terms equal, then read off A : C.`,
        questions: [
          {
            q: "What is 20% of 450?",
            a: "80",
            b: "90",
            c: "95",
            d: "100",
            correct: "b",
            explanation: "10% of 450 is 45, so 20% is **90**.",
          },
          {
            q: "The price of an item rises from ₹400 to ₹500. What is the percentage increase?",
            a: "20%",
            b: "25%",
            c: "30%",
            d: "50%",
            correct: "b",
            explanation: "Increase = 100. Percentage = 100 ÷ 400 × 100 = **25%**.",
          },
          {
            q: "₹1,200 is divided between A and B in the ratio 3 : 5. What is the larger share?",
            a: "₹450",
            b: "₹600",
            c: "₹720",
            d: "₹750",
            correct: "d",
            explanation: "Total parts = 8. Larger share = 1200 × 5/8 = **₹750**.",
          },
          {
            q: "If A : B = 2 : 3 and B : C = 4 : 5, find A : C.",
            a: "2 : 5",
            b: "8 : 15",
            c: "3 : 5",
            d: "10 : 12",
            correct: "b",
            explanation:
              "Make B equal: A : B = 8 : 12 and B : C = 12 : 15. So A : C = **8 : 15**.",
          },
          {
            q: "A number is increased by 10% and then decreased by 10%. The net result is:",
            a: "No change",
            b: "1% increase",
            c: "1% decrease",
            d: "2% decrease",
            correct: "c",
            explanation: "Net change = 10 − 10 + (10 × −10)/100 = **−1%**, a 1% decrease.",
          },
        ],
      },
      {
        title: "Number Series & Coding-Decoding",
        slug: "number-series-and-coding",
        content: `Series and coding questions test pattern spotting. Work through a short checklist instead of staring at the numbers.

## Number series checklist

1. **Differences**: are they constant, or growing by a fixed step?
2. **Ratios**: is each term multiplied by the same number?
3. **Squares / cubes**: 1, 4, 9, 16… or 1, 8, 27, 64…
4. **Alternating patterns**: two series interleaved.

## Example

2, 6, 12, 20, 30, ?

Differences: 4, 6, 8, 10 → next difference is 12 → answer **42**.

## Coding-decoding

- **Letter shift**: each letter moves forward or back by a fixed number (CAT → DBU is +1).
- **Letter positions**: A = 1, B = 2 … Z = 26. Some codes add the positions.
- Write the alphabet with positions on your rough sheet at the start of the exam.

| A | B | C | D | E | F | G | H | I | J | K | L | M |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 |

| N | O | P | Q | R | S | T | U | V | W | X | Y | Z |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 |`,
        questions: [
          {
            q: "Find the next number: 2, 6, 12, 20, 30, ?",
            a: "40",
            b: "42",
            c: "44",
            d: "36",
            correct: "b",
            explanation: "Differences are 4, 6, 8, 10, so the next difference is 12: 30 + 12 = **42**.",
          },
          {
            q: "Find the next number: 3, 9, 27, 81, ?",
            a: "162",
            b: "243",
            c: "324",
            d: "729",
            correct: "b",
            explanation: "Each term is multiplied by 3: 81 × 3 = **243**.",
          },
          {
            q: "If CAT is coded as DBU, how is DOG coded?",
            a: "EPH",
            b: "CNF",
            c: "EOH",
            d: "DPH",
            correct: "a",
            explanation: "Each letter moves one step forward: D→E, O→P, G→H, giving **EPH**.",
          },
          {
            q: "Find the next number: 1, 4, 9, 16, 25, ?",
            a: "30",
            b: "35",
            c: "36",
            d: "49",
            correct: "c",
            explanation: "These are perfect squares: 1², 2², 3², 4², 5², so next is 6² = **36**.",
          },
          {
            q: "In a code, PEN = 35 (the sum of letter positions). What is INK?",
            a: "32",
            b: "33",
            c: "34",
            d: "36",
            correct: "c",
            explanation: "P(16) + E(5) + N(14) = 35. So I(9) + N(14) + K(11) = **34**.",
          },
        ],
      },
    ],
  },
];

/** Unverified AI questions, to show the admin review flow. Not used in tests or practice. */
export const unverifiedAiQuestions: Array<SeedQuestion & { topicSlug: string }> = [
  {
    topicSlug: "indian-constitution-basics",
    q: "Article 21A (right to education) was inserted by which amendment?",
    a: "42nd",
    b: "44th",
    c: "86th",
    d: "73rd",
    correct: "c",
    explanation: "The **86th Amendment (2002)** inserted Article 21A.",
  },
  {
    topicSlug: "percentages-and-ratios",
    q: "What is 12.5% of 640?",
    a: "64",
    b: "72",
    c: "80",
    d: "96",
    correct: "c",
    explanation: "12.5% = 1/8, and 640 ÷ 8 = **80**.",
  },
];

export const sampleBundle = {
  title: "Previous Year Questions Pack (sample)",
  description:
    "Sample paid bundle for testing the purchase flow: it holds the sample 2024 descriptive paper. Replace it from the admin panel.",
  priceInr: 99,
};
