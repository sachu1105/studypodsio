import { notFound } from "next/navigation";
import { LegalPage, legalMetadata } from "@/components/legal/legal-page";
import { takesPayments } from "@/lib/payments";

export const metadata = legalMetadata("refunds");

/** Only while the site takes real payments: otherwise there is nothing to refund. */
export default async function RefundsPage() {
  if (!(await takesPayments())) notFound();
  return <LegalPage slug="refunds" />;
}
