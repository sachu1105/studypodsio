import { NextResponse, type NextRequest } from "next/server";
import { audit } from "@/lib/audit";
import { getProfile, getUser } from "@/lib/auth";
import { buildExport, ExportError } from "@/lib/import/export";
import { EXPORT_TYPES, type ExportType } from "@/lib/import/schemas";

export const dynamic = "force-dynamic";

/** GET /admin/export?type=questions&exam=…&subject=…&topic=…&paper=… → JSON download in the import format. */
export async function GET(req: NextRequest) {
  // Route handlers can't use notFound(): answer 404 ourselves so /admin stays unadvertised.
  const user = await getUser();
  const profile = user ? await getProfile() : null;
  if (profile?.role !== "admin") return new NextResponse("Not found", { status: 404 });

  const q = req.nextUrl.searchParams;
  const type = q.get("type") as ExportType;
  if (!EXPORT_TYPES.includes(type)) return NextResponse.json({ error: "Unknown export type." }, { status: 400 });
  const opt = (k: string) => q.get(k)?.trim() || undefined;
  try {
    const { data, filename } = await buildExport(type, {
      exam: opt("exam") ?? "",
      subject: opt("subject"),
      topic: opt("topic"),
      paper: opt("paper"),
    });
    await audit({
      action: "admin.export.json",
      summary: `Exported ${type} as JSON`,
      meta: { type, exam: opt("exam"), subject: opt("subject"), topic: opt("topic"), paper: opt("paper"), filename },
    });
    return new NextResponse(`${JSON.stringify(data, null, 2)}\n`, {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="${filename.replace(/[^\w.-]/g, "-")}"`,
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof ExportError) return NextResponse.json({ error: e.message }, { status: 404 });
    throw e;
  }
}
