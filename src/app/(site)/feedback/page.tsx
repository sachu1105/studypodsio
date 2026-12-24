import type { Metadata } from "next";
import { FeedbackLetter } from "@/components/feedback/feedback-letter";
import { displayName, getProfile, getUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Write to us",
  description: "Send StudyPods a suggestion, ask for help or leave a rating.",
  alternates: { canonical: "/feedback" },
};
export const dynamic = "force-dynamic";

export default async function FeedbackPage({ searchParams }: { searchParams: Promise<{ rating?: string }> }) {
  const [user, profile, { rating }] = await Promise.all([getUser(), getProfile(), searchParams]);
  // ?rating=1..5: a star tapped on the "Finding StudyPods useful?" card arrives already chosen.
  const r = Number(rating);
  const initialRating = Number.isInteger(r) && r >= 1 && r <= 5 ? r : null;
  return (
    // Clipped sideways: the envelope flies off past the edge of the screen.
    <div className="overflow-x-clip">
      <div className="container-page max-w-2xl py-8 sm:py-12">
        <h1 className="text-3xl font-semibold sm:text-4xl">Write us a letter</h1>
        <p className="mt-2 mb-7 text-muted-foreground">
          An idea, a problem or something you enjoyed: tell us, and it helps us make StudyPods better for you.
        </p>
        <FeedbackLetter
          account={user && { name: profile?.fullName || displayName(user), email: user.email }}
          initialRating={initialRating}
        />
      </div>
    </div>
  );
}
