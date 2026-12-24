/*
 * Facts for the exam guide page (/kerala-high-court-assistant), all from the High Court's own documents:
 * - Notification HCKL/6457/2026-REC1-HC KERALA dated 30.11.2026 (Recruitment No. 16/2026)
 * - Addendum-cum-corrigendum dated 23.12.2026 (dates extended; 50% rule waived for PwBD too)
 * Dates are NOT kept here: the key dates come from the admin's key dates field (site settings), the same text
 * the home and exam pages show, so there is one place to update them. When a new notification comes out,
 * check every line below against it and update GUIDE_CHECKED_ON.
 */

export const OFFICIAL_PORTAL = "https://hckrecruitment.keralacourts.in";
export const OFFICIAL_NOTIFICATIONS = "https://hckrecruitment.keralacourts.in/hckrecruitment/Recruitment/notifications";

export const GUIDE_CHECKED_ON = "2026-12-24";
export const GUIDE_SOURCES = "Notification Rec. No. 16/2026 dated 30.11.2026 and its addendum dated 23.12.2026";

export const AT_A_GLANCE: { label: string; value: string }[] = [
  { label: "Post", value: "Assistant, High Court of Kerala" },
  { label: "Recruitment No.", value: "16/2026 (notification dated 30.11.2026)" },
  { label: "Vacancies", value: "59 (anticipated), direct recruitment" },
  { label: "Pay scale", value: "₹39,300 – ₹83,000" },
  { label: "Qualification", value: "Bachelor's degree with 50% marks, or a Master's or Law degree" },
  { label: "Age", value: "Born between 02/01/1986 and 01/01/2008, with relaxation for reserved categories" },
  { label: "Selection", value: "Objective test (100) + Descriptive test (60) + Interview (10)" },
  { label: "Application fee", value: "₹600 (SC/ST and unemployed persons with benchmark disabilities exempt)" },
  { label: "Exam centres", value: "All district centres in Kerala" },
  { label: "Medium", value: "English" },
];

export const AGE_LIMITS: { who: string; born: string }[] = [
  { who: "General", born: "02/01/1986 to 01/01/2008" },
  { who: "OBC", born: "02/01/1983 to 01/01/2008" },
  { who: "SC / ST", born: "02/01/1981 to 01/01/2008" },
  { who: "High Court staff in posts below Assistant", born: "02/01/1982 to 01/01/2008 (open competition only)" },
];

export const AGE_NOTES = [
  "Persons with benchmark disabilities: up to 15 more years (blindness, low vision, deaf and hard of hearing) or 10 more years (other disabilities), never beyond 50.",
  "Widows: up to 5 more years, never beyond 50.",
  "Ex-servicemen: the years of service (and up to five years of unemployment after discharge) can be left out, if under 50.",
];

export const QUALIFICATION_POINTS = [
  "A Bachelor's degree in any subject (10 + 2 + 3 pattern) with at least 50% marks, OR a Master's degree, OR a Law degree, awarded or recognised by a university in Kerala.",
  "There is no minimum mark for SC/ST candidates or persons with benchmark disabilities (the 23.12.2026 addendum added the second group).",
  "50% means 50%: 49.5% is not rounded up. With a CGPA or grade, give the equivalent percentage under your university's norms and keep a certificate for it.",
  "You must have the qualification on or before the last date of the online application. A degree from outside Kerala needs a recognition certificate from a Kerala university.",
  "Desirable: knowledge of computer operations.",
];

/** `covers` only where the notification itself spells it out. */
export const OBJECTIVE_SECTIONS: { name: string; marks: number; covers: string | null }[] = [
  { name: "General English", marks: 50, covers: null },
  {
    name: "General Knowledge",
    marks: 40,
    covers: "Facts about India and Kerala, the Constitution of India, General Science and Information Technology, and Current Affairs",
  },
  { name: "Basic Mathematics & Reasoning", marks: 10, covers: null },
];

export const SELECTION_STAGES: { stage: string; marks: string; time: string; details: string }[] = [
  {
    stage: "Objective test",
    marks: "100",
    time: "75 min",
    details: "100 questions on an OMR sheet, 1 mark each, ¼ mark deducted for every wrong answer.",
  },
  {
    stage: "Descriptive test",
    marks: "60",
    time: "60 min",
    details: "Précis, comprehension and short essays, written straight after the objective test.",
  },
  {
    stage: "Interview",
    marks: "10",
    time: "",
    details: "You need at least 35% in the interview to be placed on the ranked list.",
  },
];

export const SELECTION_NOTES = [
  "To be shortlisted for the interview you need at least 40% in the objective test. If too many qualify, the High Court can shortlist fewer.",
  "The descriptive paper is marked only for shortlisted candidates, and it has no cut-off of its own.",
  "Your final rank adds up all three: objective + descriptive + interview, out of 170.",
  "The ranked list stays in force for at least one year, and at most two (or until a new list comes out). Vacancies that arise meanwhile are filled from it.",
];

export const HOW_TO_APPLY = [
  "Go to the recruitment portal and complete One Time Registration (see \u201cHow to apply\u201d on the portal).",
  "Fill in My Profile, keeping a scanned photograph and signature ready.",
  "Open Apply Now on your Dashboard, apply for Assistant (Rec. No. 16/2026) and check the preview carefully. Nothing can be changed after you submit.",
  "Pay the ₹600 fee online (debit card, credit card or net banking) or by the challan the portal generates. The application is incomplete until the fee is paid.",
  "Print the application and keep it. You don\u2019t need to post anything to the High Court.",
];

export const FAQ: { q: string; a: string }[] = [
  {
    q: "Is the Kerala High Court Assistant notification 2026 out?",
    a: "Yes. The High Court of Kerala published it on 30.11.2026 as Recruitment No. 16/2026, for 59 anticipated vacancies. An addendum dated 23.12.2026 extended the application dates. Both are on the official recruitment portal.",
  },
  {
    q: "What is the salary of a Kerala High Court Assistant?",
    a: "The pay scale is ₹39,300 – ₹83,000, as stated in the notification.",
  },
  {
    q: "Is it a central government job?",
    a: "No. The Assistant is a post in the High Court of Kerala\u2019s own staff, governed by the Kerala High Court Service Rules, 2007. The High Court recruits directly through its own portal, not through Kerala PSC or a central body.",
  },
  {
    q: "Who can apply?",
    a: "Indian citizens with a Bachelor\u2019s degree with at least 50% marks (no minimum for SC/ST and persons with benchmark disabilities), or a Master\u2019s or Law degree, recognised by a university in Kerala, born between 02/01/1986 and 01/01/2008. Reserved categories get age relaxation.",
  },
  {
    q: "Can final-year students apply?",
    a: "Only if they have passed by the last date of the online application. The notification counts the date on the mark sheet or provisional certificate as the date of passing.",
  },
  {
    q: "Is there negative marking?",
    a: "Yes, in the objective test: each correct answer gets 1 mark and each wrong answer loses ¼ mark.",
  },
  {
    q: "What is the exam pattern?",
    a: "A 100-mark objective test in 75 minutes (General English 50, General Knowledge 40, Basic Mathematics & Reasoning 10), then a 60-mark descriptive test in 60 minutes (précis, comprehension and short essays), and a 10-mark interview.",
  },
  {
    q: "What are the minimum marks?",
    a: "At least 40% in the objective test to be shortlisted for the interview, and at least 35% in the interview to make the ranked list. The descriptive test has no cut-off.",
  },
  {
    q: "When is the exam?",
    a: "The exam date has not been announced yet. Admission tickets come out on the portal about three weeks before the test, and candidates are told by SMS and email.",
  },
  {
    q: "Is the exam in English or Malayalam?",
    a: "English. The questions are set at the standard of a Bachelor\u2019s degree.",
  },
];
