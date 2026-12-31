import { NextResponse } from "next/server";
import { getSearchIndex } from "@/lib/constitution";

/** What the Constitution search box searches. Static: rebuilt when an admin edits an Article. */
export const dynamic = "force-static";
export const revalidate = 3600;

export async function GET() {
  return NextResponse.json(await getSearchIndex());
}
