import { NextResponse } from "next/server";
import { exportReportQuerySchema } from "@/features/reporting/schemas";
import { forbiddenJsonResponse, requireAuthenticatedApiUser } from "@/lib/authz/api-guard";
import { authorize } from "@/lib/authz/authorize";
import { getDocumentRepository } from "@/lib/repository";
import { listMasterCriteria } from "@/features/master-data/master-store";
import { DEFAULT_ACTIVE_PRODI_ID } from "@/features/master-data/prodi-catalog";
import type { Doc, VerificationVote } from "@/lib/domain/types";
import {
  buildAccreditationCsv,
  buildExportFileName,
  type CsvExportRow,
} from "@/features/reporting/csv-builder";
import {
  buildAccreditationExcelBuffer,
  buildExcelExportFileName,
} from "@/features/reporting/excel-builder";
import { formatDateTimeCsvWib } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

function formatVoteSummary(
  vote: VerificationVote | undefined,
  includeVerifierName: boolean,
): string {
  if (!vote) {
    return "-";
  }
  const decisionLabel = vote.keputusan === "SETUJU" ? "Setuju" : "Tolak";
  return includeVerifierName ? `${vote.userNama} (${decisionLabel})` : decisionLabel;
}

export async function GET(request: Request) {
  const authCheck = await requireAuthenticatedApiUser();
  if (authCheck.response) {
    return authCheck.response;
  }
  const user = authCheck.user;

  const { searchParams } = new URL(request.url);
  const parsedQuery = exportReportQuerySchema.safeParse({
    prodiId: searchParams.get("prodiId")?.trim() || undefined,
    format: searchParams.get("format")?.trim().toLowerCase() || undefined,
  });
  const rawProdiParam = parsedQuery.success ? parsedQuery.data.prodiId : undefined;
  const exportFormat = parsedQuery.success ? parsedQuery.data.format : "xlsx";
  const isExportAll = rawProdiParam?.toUpperCase() === "ALL";
  const targetProdiId = rawProdiParam || user.prodiId || DEFAULT_ACTIVE_PRODI_ID;

  const decision = authorize(
    user,
    "EXPORT_REPORT",
    isExportAll ? undefined : { prodiId: targetProdiId },
  );
  if (!decision.allowed) {
    return forbiddenJsonResponse(
      decision.reason ?? "Anda tidak memiliki izin mengunduh laporan rekapitulasi.",
    );
  }

  const repo = getDocumentRepository();
  const [prodiList, criteriaList, subcriteriaList] = await Promise.all([
    repo.listProdi(),
    listMasterCriteria(true),
    repo.listSubcriteria(),
  ]);

  const targetProdis = isExportAll
    ? prodiList.filter((p) => p.aktif)
    : prodiList.filter((p) => p.prodiId.toUpperCase() === targetProdiId.toUpperCase());

  if (targetProdis.length === 0) {
    return NextResponse.json({ error: "Program studi tidak ditemukan." }, { status: 404 });
  }

  const criteriaMap = new Map(criteriaList.map((c) => [c.kriteriaId.toUpperCase(), c]));
  const subcriteriaMap = new Map(subcriteriaList.map((s) => [s.subkriteriaId.toUpperCase(), s]));

  const rows: CsvExportRow[] = [];
  const prodiGroups: Array<{
    prodiNama: string;
    docs: Doc[];
    rows: CsvExportRow[];
  }> = [];

  for (const prodi of targetProdis) {
    const [prodiSubcriteria, docsPage] = await Promise.all([
      repo.listSubcriteria(undefined, prodi.prodiId),
      repo.listDocuments({ prodiId: prodi.prodiId, page: 1, pageSize: 1000 }),
    ]);

    const prodiSubMap = new Map(prodiSubcriteria.map((s) => [s.subkriteriaId.toUpperCase(), s]));

    const details = await Promise.all(
      docsPage.items.map((doc) =>
        doc.status !== "BELUM_DIUNGGAH" ? repo.getDocument(doc.docId) : Promise.resolve(null),
      ),
    );

    const groupRows: CsvExportRow[] = [];

    for (let idx = 0; idx < docsPage.items.length; idx += 1) {
      const doc = docsPage.items[idx]!;
      const detail = details[idx];
      const crit = criteriaMap.get(doc.kriteriaId.toUpperCase());
      const sub =
        prodiSubMap.get(doc.subkriteriaId.toUpperCase()) ??
        subcriteriaMap.get(doc.subkriteriaId.toUpperCase());

      const latestVersion =
        detail && detail.versions.length > 0
          ? detail.versions[detail.versions.length - 1]
          : undefined;
      const latestNote =
        detail && detail.notes.length > 0 ? detail.notes[detail.notes.length - 1] : undefined;

      const pimpinanVote = detail?.verifications?.find((v) => v.sisi === "PIMPINAN");
      const lpmVote = detail?.verifications?.find((v) => v.sisi === "LPM");

      const includeVerifierName = user.role === "SUPER_ADMIN";
      const row: CsvExportRow = {
        prodiNama: prodi.nama,
        kriteriaUrutan: crit?.urutan ?? 999,
        kriteriaLabel: crit ? `${crit.kriteriaId} — ${crit.nama}` : doc.kriteriaId,
        subkriteriaLabel: sub ? sub.nama : doc.subkriteriaId,
        kodeDokumen: doc.docId,
        namaDokumen: doc.namaDokumen,
        diunggahOleh: latestVersion?.diunggahOleh,
        tanggalUpload: formatDateTimeCsvWib(latestVersion?.diunggahPada ?? doc.diperbaruiPada),
        statusLabel: STRINGS_ID.status[doc.status],
        verifikatorPimpinan: formatVoteSummary(pimpinanVote, includeVerifierName),
        verifikatorLpm: formatVoteSummary(lpmVote, includeVerifierName),
        catatan: latestNote?.isi,
      };
      rows.push(row);
      groupRows.push(row);
    }

    prodiGroups.push({
      prodiNama: prodi.nama,
      docs: docsPage.items,
      rows: groupRows,
    });
  }

  const fileScopeName = isExportAll
    ? "Fakultas Dharma Duta dan Brahma Widya"
    : targetProdis[0]?.nama;

  if (exportFormat === "csv") {
    const csvBody = buildAccreditationCsv(rows);
    return new NextResponse(csvBody, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${buildExportFileName(fileScopeName)}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const excelBytes = await buildAccreditationExcelBuffer({
    scopeLabel: fileScopeName || "Fakultas Dharma Duta dan Brahma Widya",
    exportedAtWib: formatDateTimeCsvWib(new Date().toISOString()),
    prodiGroups,
  });

  return new NextResponse(Buffer.from(excelBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${buildExcelExportFileName(fileScopeName)}"`,
      "Cache-Control": "no-store",
    },
  });
}
