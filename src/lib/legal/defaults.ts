/*
 * The policies as first written. Admin → Policies saves over them in the database (public.policies), and a saved
 * policy always wins, so a change here shows only where nothing has been saved. The privacy policy describes what
 * the code really does: what is stored is in src/db/schema.ts, what is logged is in src/lib/audit.ts.
 *
 * [payments]…[/payments] marks text that shows only while the site takes real payments (see ./text.ts).
 */
export const POLICY_SLUGS = ["terms", "privacy", "refunds", "disclaimer"] as const;
export type PolicySlug = (typeof POLICY_SLUGS)[number];

export type PolicyDefault = {
  label: string;
  /** For search engines. */
  description: string;
  intro: string;
  /** yyyy-mm-dd */
  updated: string;
  bodyMd: string;
};

export const policyDefaults: Record<PolicySlug, PolicyDefault> = {
  terms: {
    label: "Terms of use",
    description: "The terms for using StudyPods: accounts, content and what we are responsible for.",
    intro: "These terms apply whenever you use StudyPods. By using the site or signing in, you agree to them.",
    updated: "2026-12-30",
    bodyMd: `## What StudyPods is

StudyPods is an independent study website for the Kerala High Court Assistant exam. We are not part of, approved by or connected to the High Court of Kerala or any recruitment body. For dates, eligibility, syllabus and results, the official notification always comes first.

## Your account

- You sign in with your Google account. Keep that account secure, because anyone who can use it can use your StudyPods account.
- An account is for one person. Please don't share it or sell access to it.
- If you are under 18, use StudyPods only with the permission of a parent or guardian.

## Using our content

You may read, practise and print anything you have access to for your own exam preparation.

Please don't:

- copy, republish or sell our explanations, model answers, notes or current affairs summaries;
- collect content from the site with bots or scripts;
[payments]
- share paid content with people who haven't bought it;
[/payments]
- try to break into the site, get around its limits, or disturb other students' use.

Previous year question papers belong to the bodies that set them. We reproduce the questions for study. If you own something on this site and object to its use, [write to us](/feedback) and we will look into it.

## AI and accuracy

We prepare answers, explanations, model answers, notes and current affairs with the help of AI. They can contain mistakes, and they are not an official answer key. Please read the [AI and content disclaimer](/disclaimer), which is part of these terms.

Scores and ranks on StudyPods are for practice only. They don't predict your result in the real exam.

[payments]
## Paid papers

- Some papers are sold in bundles. The price on the bundle page is a one-time payment in Indian rupees, not a subscription.
- Payments are handled by Razorpay. The bundle opens in your account once the payment is confirmed.
- A purchase gives your account access for as long as StudyPods runs. It can't be moved to another account.
- Refunds are covered by the [refund policy](/refunds).
[/payments]

## What you send us

Answers you write stay yours. We store them so that you can come back to them. If you send a suggestion or report a mistake, we may use it to improve the site, and you agree that we owe you nothing for it.

## If the terms are broken

We may limit or close an account that breaks these terms. Where it's reasonable, we will tell you first and give you a chance to put it right.

## What we are responsible for

We work to keep StudyPods correct and available, but we can't promise that it will always be free of errors or interruptions, or that using it will get you a particular result. As far as the law allows, we are not responsible for losses that come from relying on the content[payments], and our total responsibility to you is limited to the amount you paid us[/payments]. Nothing here takes away rights you have under Indian consumer law.

## Changes and law

We may update these terms as the site changes. The date at the top shows the latest version, and it applies from then on. Indian law governs these terms, and the courts in Kerala have jurisdiction.

## Contact

Questions about these terms? [Write to us](/feedback).`,
  },
  privacy: {
    label: "Privacy policy",
    description: "What StudyPods stores about you, why, who else handles it, and how to have it deleted.",
    intro: "What we store about you, why we need it, and what you can ask us to do with it.",
    updated: "2026-12-30",
    bodyMd: `## What we store

- **Your account:** the name, email address and basic profile details Google shares when you sign in. We never see your Google password.
- **Your study activity:** test attempts, answers, scores, time taken, written answers, completed topics and bookmarks.
[payments]
- **Your purchases:** what you bought, the amount, and the order and payment numbers from Razorpay. We never receive your full card number, UPI PIN or bank password.
[/payments]
- **What you send us:** letters, ratings and reports about questions, with the name and email you give.
- **An activity log:** actions such as signing in, submitting a test[payments], paying[/payments] or sending a letter, with the time, your email if you are signed in, your IP address and your browser type.

You can read most of the site without signing in.

## Why we use it

- to sign you in, save your progress and show your results;
[payments]
- to open what you paid for and sort out payment problems;
[/payments]
- to reply to you and correct mistakes in questions;
- to keep the site secure, prevent misuse and see how it is being used.

We don't sell your personal details, and we don't show advertising.

## AI

We use AI to prepare study content. The site does not send your account details, answers or scores to an AI service.

## Who else handles it

These companies process data for us so that the site can run:

- **Supabase:** database and sign-in. Our database is in Mumbai, India.
- **Vercel:** website hosting.
- **Google:** signing in with your Google account.
[payments]
- **Razorpay:** payments. We pass on your name and email to fill in the payment form.
[/payments]

Each has its own privacy policy, and some may process data outside India. We may also share information when the law requires it.

## Cookies and your browser

We use cookies to keep you signed in. Your browser also stores small things such as your light or dark theme, drafts of written answers and notices you have closed. We don't use advertising or tracking cookies.

## How long we keep it

We keep your account and study activity until you ask us to delete them. The activity log is separate: we keep it for as long as we need it for security[payments] and payment disputes[/payments], even after an account is deleted.[payments] Razorpay keeps its own payment records as the law requires.[/payments]

## Your choices

You can ask us for a copy of your details, or ask us to correct or delete them. [Write to us](/feedback) while signed in, so that we know the request is yours. Deleting your account also removes your results[payments] and your access to anything you bought[/payments], and it can't be undone.

## Students under 18

StudyPods is made for people preparing for a recruitment exam, who are normally 18 or over. If you are younger, a parent or guardian must agree before you create an account.

## Changes and contact

If this policy changes, we will update this page and the date at the top. For any privacy question or complaint, [write to us](/feedback).`,
  },
  refunds: {
    label: "Refund policy",
    description: "When StudyPods refunds a paper bundle, and how to ask.",
    intro: "Paper bundles are digital and open as soon as you pay. This is when you can get your money back.",
    updated: "2026-12-30",
    bodyMd: `## When we refund you

We refund the full amount if:

- you were charged more than once for the same bundle;
- you paid, but the bundle did not open and we can't fix it;
- the bundle is missing papers that its page said were included, and we can't add them.

## When we don't

A bundle opens straight away, with all its answers and explanations. For that reason we don't refund a purchase because you changed your mind, stopped preparing, or the exam was postponed or changed.

You can check before you pay: every question in a paper is open to read, and the first few answers are free.

A mistake in an answer is something we correct, not a reason for a refund. Use the report button on the question in your test or result.

## Cancelling

There is no subscription, so there is nothing to cancel. If you close the payment window before paying, you are not charged.

## How to ask

[Write to us](/feedback) while signed in to the account you paid from. Tell us the bundle, the date and the Razorpay payment ID if you have it.

An approved refund goes back to the way you paid, through Razorpay. Your bank decides how quickly it shows up, usually within 5 to 7 working days. After a full refund, the bundle closes in your account.

This policy doesn't limit any right you have under Indian consumer law.`,
  },
  disclaimer: {
    label: "AI and content disclaimer",
    description: "Which parts of StudyPods are prepared with the help of AI, and what to check for yourself.",
    intro: "We use AI to help prepare much of the study material on StudyPods. It can make mistakes, so here is what it is used for and what to check.",
    updated: "2026-12-30",
    bodyMd: `## What AI helps us prepare

- **Answers and explanations** for previous year and practice questions. Where a paper's answers follow a published official key, the paper's page says so.
- **Model answers and marking points** for descriptive questions.
- **Study notes and writing guides.**
- **Current affairs:** the summaries, and the exam facts added to them.

## What is not written by AI

The questions in our previous year papers come from the original question papers. We typed or converted them, so small copying errors are possible.

## What this means for you

AI can state something wrong with confidence, and facts change after we publish. Dates, names, figures, laws and office holders are the most likely to be wrong or out of date.

- Check important facts against an official source or a standard textbook.
- For current affairs, use the source named under each story.
- For exam dates, eligibility and syllabus, rely only on the official notification.
- Treat model answers as one good way to answer, not the only one.

Our answers are not an official answer key unless the paper's page says they follow one. Nothing on StudyPods is legal advice, even where a question is about the law.

## Found a mistake?

Use the report button on the question in your test or result, or [write to us](/feedback). We check reports and correct what is wrong.

## Not an official site

StudyPods is an independent study resource. It is not affiliated with the High Court of Kerala or any recruitment body.`,
  },
};
