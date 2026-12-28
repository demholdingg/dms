import { NextResponse } from "next/server";
import { searchDocuments } from "@/lib/paperless";
import { allow } from "@/lib/ratelimit";
import { getSession } from "@/lib/session";

export async function GET(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Belum login" }, { status: 401 });
  if (!allow(`search:${s.username}`, 60, 60_000)) return NextResponse.json({ error: "Terlalu sering" }, { status: 429 });

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").slice(0, 100);
  const mode = (url.searchParams.get("mode") as "all" | "title" | "content") || "all";
  const tagId = url.searchParams.get("tagId") ? Number(url.searchParams.get("tagId")) : null;
  const typeId = url.searchParams.get("typeId") ? Number(url.searchParams.get("typeId")) : null;
  const correspondentId = url.searchParams.get("correspondentId") ? Number(url.searchParams.get("correspondentId")) : null;
  const fromDate = url.searchParams.get("from") || null;
  const toDate = url.searchParams.get("to") || null;
  const exact = url.searchParams.get("exact") === "true";
  const lockedOnly = url.searchParams.get("lockedOnly") === "true";
  const ordering = url.searchParams.get("ordering") || null;
  const page = url.searchParams.get("page") ? Number(url.searchParams.get("page")) : 1;
  const pageSize = url.searchParams.get("pageSize") ? Number(url.searchParams.get("pageSize")) : 25;

  try {
    const hits = await searchDocuments({
      q,
      mode,
      tagId: Number.isInteger(tagId) ? tagId : null,
      documentTypeId: Number.isInteger(typeId) ? typeId : null,
      correspondentId: Number.isInteger(correspondentId) ? correspondentId : null,
      fromDate,
      toDate,
      exact,
      lockedOnly,
      ordering,
      page,
      pageSize,
    });
    return NextResponse.json({
      hits,
      total: hits.total,
      page: hits.page,
      pageSize: hits.pageSize,
      totalPages: hits.totalPages,
    });
  } catch (e) {
    console.error("[search]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Pencarian gagal" }, { status: 502 });
  }
}
