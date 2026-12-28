"use client";

import { useEffect, useState, useTransition } from "react";
import { Calendar, CheckSquare, Filter, Layers, Search, SlidersHorizontal, Square, X } from "lucide-react";

export type Hit = {
  id: number;
  title: string;
  created: string;
  typeName: string | null;
  correspondent: string | null;
  tags?: { id: number; name: string }[];
  asn?: number | null;
  originalFileName?: string | null;
  highlightSnippet?: string | null;
  locked: boolean;
  matchType?: "title" | "ocr" | "id";
};

type SearchMeta = {
  tags: { id: number; name: string }[];
  documentTypes: { id: number; name: string }[];
  correspondents: { id: number; name: string }[];
};

export default function DocSearch({
  initialId,
  directAccess = false,
  defaultLockedOnly = false,
}: {
  initialId?: string;
  directAccess?: boolean;
  defaultLockedOnly?: boolean;
}) {
  const [q, setQ] = useState("");
  // Default ke "title" agar pencarian awal cepat dan tepat sasaran tanpa memicu banjir OCR
  const [mode, setMode] = useState<"title" | "all" | "content">("title");
  const [exact, setExact] = useState(false);
  const [lockedOnly, setLockedOnly] = useState(defaultLockedOnly);

  const [tagId, setTagId] = useState<string>("");
  const [typeId, setTypeId] = useState<string>("");
  const [correspondentId, setCorrespondentId] = useState<string>("");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [ordering, setOrdering] = useState<string>("");

  const [showFilters, setShowFilters] = useState(false);
  const [meta, setMeta] = useState<SearchMeta>({ tags: [], documentTypes: [], correspondents: [] });

  const [hits, setHits] = useState<Hit[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [picked, setPicked] = useState<Hit | null>(null);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [, startTransition] = useTransition();

  // Muat metadata filter (tags, tipe dokumen, koresponden) saat mount
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const r = await fetch("/api/documents/meta");
        if (r.ok) {
          const d = (await r.json()) as SearchMeta;
          if (!cancelled) setMeta(d);
        }
      } catch {
        // Abaikan jika metadata gagal dimuat
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced search trigger
  useEffect(() => {
    const term = q.trim();
    const hasFilter = Boolean(tagId || typeId || correspondentId || fromDate || toDate || lockedOnly);

    if (!hasFilter && term.length < 3 && !/^\d+$/.test(term)) {
      setHits([]);
      setTotal(0);
      setTotalPages(1);
      setMsg(term ? "Ketik minimal 3 huruf untuk mencari dokumen" : "");
      return;
    }

    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (term) params.set("q", term);
        params.set("mode", mode);
        if (exact) params.set("exact", "true");
        if (lockedOnly) params.set("lockedOnly", "true");
        if (ordering) params.set("ordering", ordering);
        if (tagId) params.set("tagId", tagId);
        if (typeId) params.set("typeId", typeId);
        if (correspondentId) params.set("correspondentId", correspondentId);
        if (fromDate) params.set("from", fromDate);
        if (toDate) params.set("to", toDate);
        params.set("page", String(page));
        params.set("pageSize", "25");

        const r = await fetch("/api/documents/search?" + params.toString());
        if (!r.ok) throw new Error(String(r.status));
        const d = (await r.json()) as { hits: Hit[]; total?: number; page?: number; totalPages?: number };

        startTransition(() => {
          setHits(d.hits || []);
          setTotal(d.total ?? (d.hits ? d.hits.length : 0));
          setTotalPages(d.totalPages ?? 1);
          setMsg(d.hits && d.hits.length ? "" : "Tidak ada dokumen yang cocok");
        });
      } catch {
        setMsg("Pencarian gagal atau Paperless tidak merespons. Coba lagi.");
      } finally {
        setLoading(false);
      }
    }, 400);

    return () => clearTimeout(t);
  }, [q, mode, exact, lockedOnly, ordering, tagId, typeId, correspondentId, fromDate, toDate, page]);

  const docId = picked?.id ?? (initialId ? Number(initialId) : "");
  const hasActiveAdvancedFilters = Boolean(tagId || typeId || correspondentId || fromDate || toDate || ordering);
  const activeFilterCount = [tagId, typeId, correspondentId, fromDate, toDate, ordering, exact, lockedOnly].filter(Boolean).length;

  const resetFilters = () => {
    setTagId("");
    setTypeId("");
    setCorrespondentId("");
    setFromDate("");
    setToDate("");
    setOrdering("");
    setExact(false);
    setLockedOnly(defaultLockedOnly);
    setMode("title");
    setPage(1);
  };

  const getPlaceholder = () => {
    if (mode === "title") return "Cari berdasarkan judul dokumen atau nomor ID (Akurat)...";
    if (mode === "content") return "Cari khusus di dalam teks hasil scan/OCR dokumen...";
    return "Cari di judul, nomor ID, dan seluruh isi teks OCR...";
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <label style={{ margin: 0, fontWeight: 600 }}>Cari Dokumen</label>
        <button
          type="button"
          className="link small"
          style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}
          onClick={() => setShowFilters((prev) => !prev)}
        >
          <Filter size={14} />
          {showFilters ? "Tutup Filter Lanjutan" : "Filter Lanjutan"}
          {activeFilterCount > 0 && (
            <span className="badge info" style={{ padding: "0 6px", fontSize: 10 }}>
              {activeFilterCount} Aktif
            </span>
          )}
        </button>
      </div>

      {/* Input Utama Pencarian */}
      <div style={{ position: "relative" }}>
        <input
          type="text"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder={getPlaceholder()}
          autoComplete="off"
          style={{ paddingLeft: 34, width: "100%" }}
        />
        <Search
          size={16}
          style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }}
        />
        {q && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setQ("");
              setPage(1);
            }}
            style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }}
            aria-label="Hapus kata kunci"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {/* Kontrol Cepat: Lingkup Pencarian & Opsi Relevansi */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span className="small muted-text" style={{ fontSize: 12, fontWeight: 500 }}>Lingkup:</span>
          <button
            type="button"
            className={`btn small ${mode === "title" ? "" : "secondary"}`}
            style={{ padding: "2px 8px", fontSize: 11 }}
            onClick={() => {
              setMode("title");
              setPage(1);
            }}
            title="Mencari kecocokan pada judul dokumen saja (Sangat akurat dan meminimalkan hasil tidak relevan)"
          >
            🏷️ Judul (Rekomendasi)
          </button>
          <button
            type="button"
            className={`btn small ${mode === "all" ? "" : "secondary"}`}
            style={{ padding: "2px 8px", fontSize: 11 }}
            onClick={() => {
              setMode("all");
              setPage(1);
            }}
            title="Mencari di seluruh teks OCR dan metadata dokumen"
          >
            📄 Seluruh Teks (OCR)
          </button>
          <button
            type="button"
            className={`btn small ${mode === "content" ? "" : "secondary"}`}
            style={{ padding: "2px 8px", fontSize: 11 }}
            onClick={() => {
              setMode("content");
              setPage(1);
            }}
            title="Mencari khusus di dalam teks hasil scan/OCR"
          >
            📝 Isi Teks Saja
          </button>
        </div>

        {/* Opsi Cepat: Frasa Eksak & Terkunci */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 12,
              margin: 0,
              cursor: "pointer",
              userSelect: "none",
            }}
            title="Cocokkan urutan kata secara persis (seperti tanda kutip) untuk memangkas kemunculan kata terpisah di halaman acak"
          >
            <input
              type="checkbox"
              checked={exact}
              onChange={(e) => {
                setExact(e.target.checked);
                setPage(1);
              }}
              style={{ margin: 0 }}
            />
            <span>Frasa Eksak (&quot;...&quot;)</span>
          </label>

          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 12,
              margin: 0,
              cursor: "pointer",
              userSelect: "none",
            }}
            title="Hanya tampilkan dokumen yang memiliki owner/terkunci (memerlukan approval)"
          >
            <input
              type="checkbox"
              checked={lockedOnly}
              onChange={(e) => {
                setLockedOnly(e.target.checked);
                setPage(1);
              }}
              style={{ margin: 0 }}
            />
            <span>Terkunci Saja</span>
          </label>
        </div>
      </div>

      {/* Panel Filter Lanjutan (Collapsible) */}
      {showFilters && (
        <div
          style={{
            marginTop: 10,
            marginBottom: 10,
            padding: "12px 14px",
            background: "#f8fafc",
            border: "1px solid var(--line)",
            borderRadius: 8,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid #e2e8f0", paddingBottom: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "#334155" }}>
              Filter Spesifik &amp; Rentang Waktu
            </span>
            {hasActiveAdvancedFilters && (
              <button
                type="button"
                className="link small"
                style={{ color: "var(--bad)", cursor: "pointer", fontSize: 12 }}
                onClick={resetFilters}
              >
                ✕ Reset Semua Filter
              </button>
            )}
          </div>

          {/* Filter Rentang Tanggal & Urutan */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
            <label className="small" style={{ margin: 0 }}>
              Dari Tanggal (Dokumen)
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                style={{ width: "100%", padding: "4px 8px" }}
              />
            </label>

            <label className="small" style={{ margin: 0 }}>
              Sampai Tanggal (Dokumen)
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                style={{ width: "100%", padding: "4px 8px" }}
              />
            </label>

            <label className="small" style={{ margin: 0 }}>
              Pengurutan Hasil
              <select
                value={ordering}
                onChange={(e) => {
                  setOrdering(e.target.value);
                  setPage(1);
                }}
                style={{ width: "100%", padding: "4px 8px" }}
              >
                <option value="">Otomatis (Relevansi Terbaik)</option>
                <option value="-created">Tanggal Dibuat (Terbaru)</option>
                <option value="created">Tanggal Dibuat (Terlama)</option>
                <option value="title">Judul (A-Z)</option>
                <option value="-title">Judul (Z-A)</option>
              </select>
            </label>
          </div>

          {/* Dropdown Filter Metadata (Tag, Tipe, Koresponden) */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
            {meta.tags.length > 0 && (
              <label className="small" style={{ margin: 0 }}>
                Tag Dokumen
                <select
                  value={tagId}
                  onChange={(e) => {
                    setTagId(e.target.value);
                    setPage(1);
                  }}
                  style={{ width: "100%" }}
                >
                  <option value="">Semua Tag</option>
                  {meta.tags.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </label>
            )}

            {meta.documentTypes.length > 0 && (
              <label className="small" style={{ margin: 0 }}>
                Tipe Dokumen
                <select
                  value={typeId}
                  onChange={(e) => {
                    setTypeId(e.target.value);
                    setPage(1);
                  }}
                  style={{ width: "100%" }}
                >
                  <option value="">Semua Tipe</option>
                  {meta.documentTypes.map((dt) => (
                    <option key={dt.id} value={dt.id}>{dt.name}</option>
                  ))}
                </select>
              </label>
            )}

            {meta.correspondents.length > 0 && (
              <label className="small" style={{ margin: 0 }}>
                Koresponden / Pihak
                <select
                  value={correspondentId}
                  onChange={(e) => {
                    setCorrespondentId(e.target.value);
                    setPage(1);
                  }}
                  style={{ width: "100%" }}
                >
                  <option value="">Semua Koresponden</option>
                  {meta.correspondents.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>
      )}

      <input type="hidden" name="doc_id" value={docId} />

      {loading && <p className="muted-text small" style={{ marginTop: 6 }}>🔍 Mencari dokumen di Paperless...</p>}
      {!loading && msg && <p className="muted-text small" style={{ marginTop: 6 }}>{msg}</p>}

      {/* Ringkasan Hasil Pencarian */}
      {!loading && total > 0 && (
        <div
          className="small muted-text"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginTop: 8,
            marginBottom: 8,
            padding: "6px 10px",
            background: "#f1f5f9",
            borderRadius: 6,
          }}
        >
          <span>
            Ditemukan total <strong>{total}</strong> dokumen{" "}
            <span style={{ opacity: 0.8 }}>
              ({mode === "title" ? "Kecocokan Judul" : mode === "content" ? "Pencarian Teks OCR" : "Judul + OCR"}
              {exact ? " · Frasa Eksak" : ""})
            </span>
          </span>
          {totalPages > 1 && (
            <span>Halaman <strong>{page}</strong> dari <strong>{totalPages}</strong></span>
          )}
        </div>
      )}

      {/* Hasil Pencarian */}
      {hits.length > 0 && (
        <>
          <ul className="hits">
            {hits.map((h) => (
              <li
                key={h.id}
                onClick={
                  directAccess
                    ? undefined
                    : () => {
                        setPicked(h);
                        setHits([]);
                        setQ("");
                        setTotal(0);
                        setPage(1);
                      }
                }
                style={{ cursor: directAccess ? "default" : "pointer" }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 3 }}>
                    <strong style={{ color: "var(--accent)" }}>#{h.id}</strong>
                    <span style={{ fontWeight: 600 }}>{h.title}</span>

                    {/* Indikator Tipe Kecocokan (Match Type Badge) */}
                    {h.matchType === "title" && (
                      <span className="badge small" style={{ fontSize: 10, padding: "1px 6px", background: "#dcfce7", color: "#166534" }}>
                        🎯 Cocok Judul
                      </span>
                    )}
                    {h.matchType === "ocr" && (
                      <span className="badge info small" style={{ fontSize: 10, padding: "1px 6px" }}>
                        📄 Ditemukan di Teks OCR
                      </span>
                    )}
                    {h.matchType === "id" && (
                      <span className="badge small" style={{ fontSize: 10, padding: "1px 6px", background: "#fef3c7", color: "#92400e" }}>
                        🔢 Nomor ID
                      </span>
                    )}

                    {/* Status Kunci Dokumen */}
                    {h.locked ? (
                      <span className="badge small" style={{ fontSize: 10, padding: "1px 5px", background: "#fee2e2", color: "#991b1b" }}>
                        🔒 Terkunci
                      </span>
                    ) : (
                      <span className="badge small" style={{ fontSize: 10, padding: "1px 5px", background: "#f0fdf4", color: "#166534" }}>
                        🔓 Akses Terbuka
                      </span>
                    )}

                    {h.tags && h.tags.length > 0 && (
                      <span style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
                        {h.tags.map((t) => (
                          <span key={t.id} className="badge info small" style={{ fontSize: 11, padding: "1px 6px" }}>
                            {t.name}
                          </span>
                        ))}
                      </span>
                    )}

                    {h.asn && (
                      <span className="badge muted small" style={{ fontSize: 11 }}>
                        ASN: #{h.asn}
                      </span>
                    )}
                  </div>

                  <div className="muted-text small" style={{ marginTop: 2 }}>
                    {[h.typeName, h.correspondent, h.created ? h.created.slice(0, 10) : null]
                      .filter(Boolean)
                      .join(" · ")}
                    {h.originalFileName && (
                      <span style={{ marginLeft: 6, opacity: 0.8 }}>({h.originalFileName})</span>
                    )}
                    {!h.locked && (
                      <span style={{ color: "#d97706", fontWeight: 500 }}> · Akses terbuka di Paperless (tidak butuh izin)</span>
                    )}
                  </div>

                  {/* Cuplikan Teks Hasil Pencarian OCR / Full Text Snippet */}
                  {h.highlightSnippet && (
                    <div
                      className="small"
                      style={{
                        marginTop: 6,
                        padding: "6px 10px",
                        background: "#edf6ff",
                        borderLeft: "3px solid #0284c7",
                        borderRadius: 4,
                        color: "#1e293b",
                        fontSize: 12,
                        lineHeight: 1.45,
                      }}
                    >
                      <span style={{ color: "#0369a1", fontWeight: 600, marginRight: 4 }}>Cuplikan Dokumen:</span>
                      <span dangerouslySetInnerHTML={{ __html: h.highlightSnippet }} />
                    </div>
                  )}
                </div>

                {directAccess && (
                  <div className="row" style={{ marginTop: 8 }}>
                    <a className="btn" href={`/api/documents/${h.id}/preview`} target="_blank" rel="noopener noreferrer">
                      Lihat PDF
                    </a>
                    <a className="btn secondary" href={`/api/documents/${h.id}/download`}>
                      Unduh PDF
                    </a>
                  </div>
                )}
              </li>
            ))}
          </ul>

          {/* Kontrol Paginasi */}
          {totalPages > 1 && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginTop: 10,
                marginBottom: 10,
              }}
            >
              <button
                type="button"
                className="btn secondary small"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ◀ Sebelumnya
              </button>
              <span className="small muted-text">
                Halaman {page} dari {totalPages}
              </span>
              <button
                type="button"
                className="btn secondary small"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Berikutnya ▶
              </button>
            </div>
          )}
        </>
      )}

      {/* Dokumen yang Dipilih */}
      {picked ? (
        <div className="picked">
          <div>
            Dokumen dipilih: <strong>#{picked.id}</strong> {picked.title}
            {picked.typeName && <span className="muted-text small"> ({picked.typeName})</span>}
            {!picked.locked && (
              <div style={{ color: "#d97706", fontSize: 12, marginTop: 4 }}>
                Catatan: Dokumen ini tidak dikunci (akses terbuka). Anda mungkin tidak memerlukan persetujuan khusus.
              </div>
            )}
          </div>
          {directAccess && (
            <div className="row" style={{ marginTop: 10 }}>
              <a className="btn" href={`/api/documents/${picked.id}/preview`} target="_blank" rel="noopener noreferrer">
                Lihat PDF
              </a>
              <a className="btn secondary" href={`/api/documents/${picked.id}/download`}>
                Unduh PDF
              </a>
            </div>
          )}
        </div>
      ) : initialId ? (
        <div className="picked">
          Dokumen dipilih: <strong>#{initialId}</strong>
        </div>
      ) : (
        !hits.length && !loading && (
          <p className="muted-text small" style={{ marginTop: 6 }}>Belum ada dokumen yang dipilih.</p>
        )
      )}
    </div>
  );
}
