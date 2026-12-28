import { NextResponse } from "next/server";
import { getDocumentSearchMeta } from "@/lib/paperless";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Belum login" }, { status: 401 });

  try {
    const meta = await getDocumentSearchMeta();
    return NextResponse.json(meta);
  } catch (e) {
    console.error("[documents/meta]", e instanceof Error ? e.message : e);
    return NextResponse.json({ tags: [], documentTypes: [], correspondents: [] });
  }
}
