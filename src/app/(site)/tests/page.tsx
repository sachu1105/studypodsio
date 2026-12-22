import { redirect } from "next/navigation";

/** The mock-test hub was retired: full tests are previous year papers now. */
export default function TestsPage() {
  redirect("/pyq");
}
