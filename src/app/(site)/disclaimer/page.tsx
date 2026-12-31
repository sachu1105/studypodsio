import { LegalPage, legalMetadata } from "@/components/legal/legal-page";

export const metadata = legalMetadata("disclaimer");

export default function DisclaimerPage() {
  return <LegalPage slug="disclaimer" />;
}
