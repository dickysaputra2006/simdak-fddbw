import { NextResponse } from "next/server";
import { authorize } from "@/lib/authz/authorize";
import { getServerCurrentUser } from "@/features/auth/session";
import { GoogleQuotaError } from "@/lib/google/backoff";
import { getDocumentRepository } from "@/lib/repository";
import { formatDateTimeWib, formatFileSize } from "@/lib/format";

export interface RouteContext {
  params: Promise<{ docId: string }>;
}

/**
 * Endpoint server untuk pratinjau berkas dokumen secara aman:
 * 1. Memeriksa izin dan cakupan Prodi di server.
 * 2. Mendukung parameter `?v=n` untuk memilih nomor versi tertentu.
 * 3. Bila `?raw=1` diminta, mengambil berkas dari repositori (Drive/Mock) dan mengalirkannya
 *    dengan `Content-Disposition: inline` (PDF) atau `attachment` (DOCX/XLSX) tanpa membocorkan ID Drive.
 */
export async function GET(request: Request, context: RouteContext) {
  const { docId } = await context.params;
  const url = new URL(request.url);
  const vParam = url.searchParams.get("v");
  const rawParam = url.searchParams.get("raw");
  const downloadParam = url.searchParams.get("download");
  const forceDownload = downloadParam === "1" || downloadParam === "true";

  const requestedVersionNumber =
    vParam !== null && vParam.trim() !== "" ? Number.parseInt(vParam, 10) : undefined;

  const user = await getServerCurrentUser();
  const repo = getDocumentRepository();

  try {
    const detail = await repo.getDocument(docId);
    if (!detail) {
      return NextResponse.json({ error: "Dokumen tidak ditemukan." }, { status: 404 });
    }

    const decision = authorize(user, "PREVIEW_FILE", {
      prodiId: detail.doc.prodiId,
      docStatus: detail.doc.status,
    });

    if (!decision.allowed) {
      return NextResponse.json(
        {
          error: decision.reason ?? "Anda tidak memiliki izin untuk melihat pratinjau berkas ini.",
        },
        { status: 403 },
      );
    }

    const targetVersion =
      requestedVersionNumber !== undefined && Number.isFinite(requestedVersionNumber)
        ? (detail.versions.find((v) => v.nomorVersi === requestedVersionNumber) ?? null)
        : (detail.versions[detail.versions.length - 1] ?? null);

    if (!targetVersion) {
      return NextResponse.json(
        { error: "Versi berkas untuk dokumen ini tidak ditemukan atau belum diunggah." },
        { status: 404 },
      );
    }

    if (rawParam === "1" || rawParam === "true") {
      const downloaded = await repo.downloadVersionFile(detail.doc.docId, targetVersion.nomorVersi);
      if (!downloaded) {
        return NextResponse.json(
          { error: "Berkas tidak ditemukan di penyimpanan." },
          { status: 404 },
        );
      }

      const dispositionType =
        !forceDownload && downloaded.version.mimeType === "application/pdf"
          ? "inline"
          : "attachment";
      const safeFilename = downloaded.version.namaBerkas.replace(/["\r\n]/g, "_");

      return new Response(Buffer.from(downloaded.content), {
        status: 200,
        headers: {
          "Content-Type": downloaded.version.mimeType,
          "Content-Disposition": `${dispositionType}; filename="${safeFilename}"`,
          "Content-Length": String(downloaded.content.byteLength),
          "X-Content-Type-Options": "nosniff",
          "Cross-Origin-Resource-Policy": "same-origin",
          "Cache-Control": "private, max-age=60",
        },
      });
    }

    return NextResponse.json(
      {
        docId: detail.doc.docId,
        namaDokumen: detail.doc.namaDokumen,
        prodiNama: detail.prodi.nama,
        kriteriaLabel: `${detail.kriteria.kriteriaId} – ${detail.kriteria.nama}`,
        subkriteriaLabel: `${detail.subkriteria.subkriteriaId} ${detail.subkriteria.nama}`,
        versionId: targetVersion.versionId,
        nomorVersi: targetVersion.nomorVersi,
        namaBerkas: targetVersion.namaBerkas,
        mimeType: targetVersion.mimeType,
        ukuranLabel: formatFileSize(targetVersion.ukuranByte),
        diunggahOleh: targetVersion.diunggahOleh,
        diunggahPadaLabel: formatDateTimeWib(targetVersion.diunggahPada),
        deskripsi: targetVersion.deskripsi || detail.doc.deskripsi,
        streamUrl: `/api/documents/${encodeURIComponent(detail.doc.docId)}/preview?v=${targetVersion.nomorVersi}&raw=1`,
        downloadUrl: `/api/documents/${encodeURIComponent(detail.doc.docId)}/preview?v=${targetVersion.nomorVersi}&raw=1&download=1`,
      },
      {
        headers: {
          "X-Content-Type-Options": "nosniff",
          "Cross-Origin-Resource-Policy": "same-origin",
        },
      },
    );
  } catch (err) {
    if (err instanceof GoogleQuotaError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat mengambil pratinjau dokumen." },
      { status: 500 },
    );
  }
}
