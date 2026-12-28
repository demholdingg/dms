import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import type { ExportColumn, ExportRow } from "./activity-export";
import { env } from "./env";

export type ReportFormat = "xlsx" | "pdf" | "xls";

export async function createReportFile(
  title: string,
  columns: ExportColumn[],
  rows: ExportRow[],
  format: ReportFormat,
): Promise<{ buffer: Buffer; contentType: string; extension: string }> {
  if (format === "xlsx" || format === "xls") {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Approval Portal";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Riwayat");

    // Definisikan kolom tabel
    sheet.columns = columns.map((column) => ({
      header: column.header,
      key: column.key,
      width: Math.max(14, column.width ?? 20),
    }));

    // Tambahkan data baris
    sheet.addRows(rows);

    // Freeze header baris 1 & auto-filter
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: columns.length },
    };

    // Styling Header (Baris 1)
    const headerRow = sheet.getRow(1);
    headerRow.height = 26;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10, name: "Calibri" };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2457A7" } };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      cell.border = {
        top: { style: "thin", color: { argb: "FF1D428A" } },
        left: { style: "thin", color: { argb: "FF1D428A" } },
        bottom: { style: "medium", color: { argb: "FF1D428A" } },
        right: { style: "thin", color: { argb: "FF1D428A" } },
      };
    });

    // Styling Data Rows (Baris 2 s/d selesai) - Tabel bergaris & striping selang-seling
    for (let r = 2; r <= rows.length + 1; r++) {
      const row = sheet.getRow(r);
      row.height = 20;
      const isZebra = r % 2 === 1;
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.font = { size: 9.5, name: "Calibri", color: { argb: "FF1E293B" } };
        cell.alignment = { vertical: "middle", wrapText: true };
        if (isZebra) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
        }
        cell.border = {
          top: { style: "thin", color: { argb: "FFE2E8F0" } },
          left: { style: "thin", color: { argb: "FFE2E8F0" } },
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
          right: { style: "thin", color: { argb: "FFE2E8F0" } },
        };
      });
    }

    const output = await workbook.xlsx.writeBuffer();
    return {
      buffer: Buffer.from(output),
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      extension: "xlsx",
    };
  }

  const buffer = await createPdf(title, columns, rows);
  return { buffer, contentType: "application/pdf", extension: "pdf" };
}

function createPdf(title: string, columns: ExportColumn[], rows: ExportRow[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // Gunakan orientasi Landscape A4 agar seluruh kolom tabel muat rapi dan proporsional
    const isLandscape = columns.length > 4;
    const doc = new PDFDocument({
      size: "A4",
      layout: isLandscape ? "landscape" : "portrait",
      margin: 28,
      bufferPages: true,
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    const startX = doc.page.margins.left;
    const usableWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const pageBottomLimit = doc.page.height - doc.page.margins.bottom - 22; // sisa untuk footer

    // Hitung lebar tiap kolom secara proporsional sesuai ExportColumn.width
    const totalWeight = columns.reduce((acc, c) => acc + (c.width ?? 20), 0);
    const colWidths = columns.map((c) => Math.max(30, Math.floor(((c.width ?? 20) / totalWeight) * usableWidth)));
    const allocated = colWidths.reduce((a, b) => a + b, 0);
    colWidths[colWidths.length - 1] += (usableWidth - allocated);

    const cellPaddingX = 4;
    const cellPaddingY = 4;
    const headerHeight = 22;

    // Helper untuk menggambar baris Header Tabel
    const drawTableHeader = (y: number): number => {
      // Background header
      doc.rect(startX, y, usableWidth, headerHeight).fill("#2457A7");

      let curX = startX;
      columns.forEach((col, i) => {
        doc.font("Helvetica-Bold").fontSize(8).fillColor("#FFFFFF").text(
          col.header,
          curX + cellPaddingX,
          y + 6,
          {
            width: colWidths[i] - cellPaddingX * 2,
            align: "left",
            lineBreak: false,
            ellipsis: true,
          },
        );

        // Garis pemisah kolom vertikal pada header
        if (i > 0) {
          doc.moveTo(curX, y).lineTo(curX, y + headerHeight).strokeColor("#1D428A").lineWidth(0.5).stroke();
        }

        curX += colWidths[i];
      });

      // Border luar header
      doc.rect(startX, y, usableWidth, headerHeight).strokeColor("#1D428A").lineWidth(0.75).stroke();
      return y + headerHeight;
    };

    // --- Header Dokumen (Hanya di Halaman Pertama) ---
    doc.font("Helvetica-Bold").fontSize(15).fillColor("#0F172A").text(title, startX, doc.page.margins.top);
    const exportTime = new Intl.DateTimeFormat("id-ID", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: env.tz,
    }).format(new Date());

    doc.font("Helvetica").fontSize(8.5).fillColor("#64748B").text(
      `Diekspor: ${exportTime}   •   Total: ${rows.length} data`,
      startX,
      doc.y + 2,
    );

    let curY = doc.y + 10;
    curY = drawTableHeader(curY);

    // Jika data kosong
    if (!rows.length) {
      doc.rect(startX, curY, usableWidth, 28).fill("#F8FAFC");
      doc.font("Helvetica").fontSize(9).fillColor("#64748B").text(
        "Tidak ada data untuk filter ini.",
        startX,
        curY + 9,
        { width: usableWidth, align: "center" },
      );
      doc.rect(startX, curY, usableWidth, 28).strokeColor("#CBD5E1").lineWidth(0.5).stroke();
    } else {
      // Loop data baris tabel
      rows.forEach((row, rowIndex) => {
        // Hitung tinggi yang dibutuhkan setiap sel di baris ini
        doc.font("Helvetica").fontSize(7.5);
        const cellHeights = columns.map((col, i) => {
          const val = row[col.key] !== null && row[col.key] !== undefined && row[col.key] !== ""
            ? String(row[col.key])
            : "-";
          return doc.heightOfString(val, {
            width: colWidths[i] - cellPaddingX * 2,
          });
        });

        const rowHeight = Math.max(16, Math.max(...cellHeights) + cellPaddingY * 2);

        // Jika melebihi batas bawah halaman, buat halaman baru & render ulang Header Tabel
        if (curY + rowHeight > pageBottomLimit) {
          doc.addPage();
          curY = doc.page.margins.top;
          curY = drawTableHeader(curY);
        }

        // Background selang-seling (zebra striping)
        const isOdd = rowIndex % 2 === 1;
        doc.rect(startX, curY, usableWidth, rowHeight).fill(isOdd ? "#F8FAFC" : "#FFFFFF");

        // Tulis teks tiap sel
        let cellX = startX;
        columns.forEach((col, i) => {
          const val = row[col.key] !== null && row[col.key] !== undefined && row[col.key] !== ""
            ? String(row[col.key])
            : "-";

          doc.font("Helvetica").fontSize(7.5).fillColor("#1E293B").text(
            val,
            cellX + cellPaddingX,
            curY + cellPaddingY,
            {
              width: colWidths[i] - cellPaddingX * 2,
              align: "left",
            },
          );

          cellX += colWidths[i];
        });

        // Garis batas horizontal bawah
        doc.moveTo(startX, curY + rowHeight).lineTo(startX + usableWidth, curY + rowHeight).strokeColor("#E2E8F0").lineWidth(0.5).stroke();

        // Garis batas kolom vertikal
        let vx = startX;
        for (let i = 0; i <= columns.length; i++) {
          doc.moveTo(vx, curY).lineTo(vx, curY + rowHeight).strokeColor("#E2E8F0").lineWidth(0.5).stroke();
          if (i < columns.length) vx += colWidths[i];
        }

        curY += rowHeight;
      });
    }

    // --- Footer Halaman (Nomor Halaman & Watermark) ---
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const footerY = doc.page.height - doc.page.margins.bottom + 6;

      // Garis horizontal pemisah footer
      doc.moveTo(startX, footerY - 4).lineTo(startX + usableWidth, footerY - 4).strokeColor("#E2E8F0").lineWidth(0.5).stroke();

      doc.font("Helvetica").fontSize(7.5).fillColor("#94A3B8").text(
        "Approval Portal   •   Laporan Riwayat",
        startX,
        footerY,
        { width: usableWidth / 2, align: "left", lineBreak: false },
      );

      doc.font("Helvetica").fontSize(7.5).fillColor("#94A3B8").text(
        `Halaman ${i + 1} dari ${range.count}`,
        startX + usableWidth / 2,
        footerY,
        { width: usableWidth / 2, align: "right", lineBreak: false },
      );
    }

    doc.end();
  });
}
