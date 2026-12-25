import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DocumentTable } from "@/features/documents/components/DocumentTable";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { ForbiddenState } from "@/components/ui/StateViews";
import { authorize } from "@/lib/authz/authorize";
import { getServerCurrentUser } from "@/features/auth/session";
import { listVotesForDocuments, maskVotesForViewer } from "@/features/governance/store";
import { listMasterCriteria } from "@/features/master-data/master-store";
import { getDocumentRepository } from "@/lib/repository";
import { DOC_STATUSES, type DocStatus } from "@/lib/domain/types";
import { STRINGS_ID } from "@/lib/strings.id";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${STRINGS_ID.shellPages.dokumenTabTitle} | ${STRINGS_ID.app.shortName} — ${STRINGS_ID.app.fullName}`,
};

interface DokumenPageProps {
  searchParams: Promise<{
    prodiId?: string;
    status?: string;
    kriteria?: string;
    q?: string;
  }>;
}

export default async function DokumenPage({ searchParams }: DokumenPageProps) {
  const [user, resolvedSearchParams] = await Promise.all([getServerCurrentUser(), searchParams]);
  const repo = getDocumentRepository();
  const prodiList = await repo.listProdi();

  const requestedProdiId = resolvedSearchParams.prodiId?.trim();
  const matchedProdi = requestedProdiId
    ? prodiList.find((p) => p.prodiId.toUpperCase() === requestedProdiId.toUpperCase())
    : undefined;
  const fallbackProdiId = matchedProdi?.prodiId ?? user.prodiId ?? "TI";

  const decision = authorize(user, "VIEW_DOCUMENTS", { prodiId: fallbackProdiId });
  if (!decision.allowed) {
    return <ForbiddenState />;
  }

  const isFacultyWideRole =
    user.role === "SUPER_ADMIN" ||
    user.role === "DEKAN" ||
    user.role === "WADEK" ||
    user.role === "LPM";
  const activeProdis = isFacultyWideRole ? prodiList.filter((p) => p.aktif) : [];

  const { documents, criteria, subcriteria } = isFacultyWideRole
    ? await (async () => {
        const [docPages, masterCriteria, allSubcriteria] = await Promise.all([
          Promise.all(
            activeProdis.map((p) =>
              repo.listDocuments({ prodiId: p.prodiId, page: 1, pageSize: 500 }),
            ),
          ),
          listMasterCriteria(true),
          repo.listSubcriteria(),
        ]);
        return {
          documents: docPages.flatMap((page) => page.items),
          criteria: masterCriteria,
          subcriteria: allSubcriteria,
        };
      })()
    : await (async () => {
        const [docsPage, prodiCriteria, prodiSubcriteria] = await Promise.all([
          repo.listDocuments({ prodiId: fallbackProdiId, page: 1, pageSize: 500 }),
          repo.listCriteria(fallbackProdiId),
          repo.listSubcriteria(undefined, fallbackProdiId),
        ]);
        return {
          documents: docsPage.items,
          criteria: prodiCriteria,
          subcriteria: prodiSubcriteria,
        };
      })();

  const votesByDocId = isFacultyWideRole
    ? maskVotesForViewer(
        await listVotesForDocuments(
          documents.filter((doc) => doc.status === "MENUNGGU_VERIFIKASI"),
        ),
        user.role,
      )
    : undefined;

  const rawStatus = resolvedSearchParams.status?.trim().toUpperCase();
  const initialStatus: DocStatus | "ALL" =
    rawStatus && (DOC_STATUSES as readonly string[]).includes(rawStatus)
      ? (rawStatus as DocStatus)
      : "ALL";

  const rawKriteria = resolvedSearchParams.kriteria?.trim().toUpperCase();
  const initialCriterion =
    rawKriteria && criteria.some((c) => c.kriteriaId.toUpperCase() === rawKriteria)
      ? rawKriteria
      : "ALL";

  const initialQuery = resolvedSearchParams.q?.trim() ?? "";

  const breadcrumbLabel =
    user.role === "OPERATOR_PRODI"
      ? STRINGS_ID.sidebarMenu.dokumenSaya
      : STRINGS_ID.prodiTabs.dokumen;

  const backHref =
    isFacultyWideRole && !matchedProdi
      ? "/program-studi"
      : `/program-studi/${encodeURIComponent(fallbackProdiId)}#kriteria-akreditasi`;

  const tableHeading = matchedProdi
    ? `${STRINGS_ID.shellPages.dokumenTabTitle} — ${matchedProdi.nama}`
    : isFacultyWideRole
      ? STRINGS_ID.documentTable.headingGeneral
      : undefined;

  return (
    <div className="mx-auto flex max-w-7xl 2xl:max-w-[1600px] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Breadcrumb items={[{ label: breadcrumbLabel }]} />
        <Link
          href={backHref}
          data-testid="back-to-criteria-cards"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-bold text-[var(--brand-fg)] shadow-2xs transition-colors hover:border-[var(--brand-700)] hover:bg-[var(--brand-100)]/40"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          <span>{STRINGS_ID.documentTable.backToCriteriaCards}</span>
        </Link>
      </div>

      <DocumentTable
        key={matchedProdi?.prodiId ?? "ALL"}
        prodiId={matchedProdi?.prodiId ?? activeProdis[0]?.prodiId ?? fallbackProdiId}
        initialProdiId={isFacultyWideRole ? (matchedProdi?.prodiId ?? "ALL") : "ALL"}
        documents={documents}
        criteria={criteria}
        subcriteria={subcriteria}
        prodiList={isFacultyWideRole ? activeProdis : undefined}
        initialCriterion={initialCriterion}
        initialStatus={initialStatus}
        initialQuery={initialQuery}
        votesByDocId={votesByDocId}
        heading={tableHeading}
        liveRefresh
      />
    </div>
  );
}
