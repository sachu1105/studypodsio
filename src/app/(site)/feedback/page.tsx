import type { Metadata } from "next";
import { FeedbackLetter } from "@/components/feedback/feedback-letter";
import { displayName, getProfile, getUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Write to us",
  description: "Send StudyPods a suggestion, ask for help or leave a rating.",
  alternates: { canonical: "/feedback" },
};
export const dynamic = "force-dynamic";

export default async function FeedbackPage() {
  const [user, profile] = await Promise.all([getUser(), getProfile()]);
  return (
    // Clipped sideways: the envelope flies off past the edge of the screen.
    <div className="overflow-x-clip">
      <div className="container-page max-w-2xl py-8 sm:py-12">
        <h1 className="text-3xl font-semibold sm:text-4xl">Write us a letter</h1>
        <p className="mt-2 mb-7 text-muted-foreground">
          An idea, a problem or something you enjoyed: tell us, and it helps us make StudyPods better for you.
        </p>
        <FeedbackLetter account={user && { name: profile?.fullName || displayName(user), email: user.email }} />
      </div>
    </div>
  );
}
