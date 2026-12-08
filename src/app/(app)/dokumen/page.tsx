import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { DocumentTable } from "@/features/documents/components/DocumentTable";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ForbiddenState } from "@/components/ui/StateViews";
import { authorize } from "@/lib/authz/authorize";
import { getServerCurrentUser } from "@/features/auth/session";
import { listVotesForDocuments, maskVotesForViewer } from "@/features/governance/store";
import { getDocumentRepository } from "@/lib/repository";
import { DOC_STATUSES, type DocStatus } from "@/lib/domain/types";
import { formatInteger } from "@/lib/format";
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
  const prodiId = matchedProdi?.prodiId ?? user.prodiId ?? "TI";

  const decision = authorize(user, "VIEW_DOCUMENTS", { prodiId });
  if (!decision.allowed) {
    return <ForbiddenState />;
  }

  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const activeProdis = isSuperAdmin ? prodiList.filter((p) => p.aktif) : [];

  const [docsPage, criteria, subcriteria, superAdminProdiCards] = await Promise.all([
    repo.listDocuments({ prodiId, page: 1, pageSize: 500 }),
    repo.listCriteria(prodiId),
    repo.listSubcriteria(undefined, prodiId),
    isSuperAdmin
      ? Promise.all(
          activeProdis.map(async (p) => ({
            prodi: p,
            stats: await repo.stats({ prodiId: p.prodiId }),
          })),
        )
      : Promise.resolve([]),
  ]);

  const shouldLoadVotes =
    user.role === "SUPER_ADMIN" ||
    user.role === "DEKAN" ||
    user.role === "WADEK" ||
    user.role === "LPM";
  const votesByDocId = shouldLoadVotes
    ? maskVotesForViewer(
        await listVotesForDocuments(
          docsPage.items.filter((doc) => doc.status === "MENUNGGU_VERIFIKASI"),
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

  const resolvedProdi =
    matchedProdi ?? prodiList.find((p) => p.prodiId.toUpperCase() === prodiId.toUpperCase());
  const prodiDisplayName = resolvedProdi?.nama ?? prodiId;

  return (
    <div className="mx-auto flex max-w-7xl 2xl:max-w-[1600px] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Breadcrumb items={[{ label: STRINGS_ID.sidebarMenu.dokumenSaya }]} />
        <Link
          href={`/program-studi/${encodeURIComponent(prodiId)}#kriteria-akreditasi`}
          data-testid="back-to-criteria-cards"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-bold text-[var(--brand-fg)] shadow-2xs transition-colors hover:border-[var(--brand-700)] hover:bg-[var(--brand-100)]/40"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          <span>{STRINGS_ID.documentTable.backToCriteriaCards}</span>
        </Link>
      </div>
      {isSuperAdmin && superAdminProdiCards.length > 0 ? (
        <section
          aria-label={STRINGS_ID.shellPages.prodiIndexHeading}
          data-testid="superadmin-doc-prodi-cards"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {superAdminProdiCards.map(({ prodi: item, stats }) => {
            const isSelected = item.prodiId.toUpperCase() === prodiId.toUpperCase();
            return (
              <Link
                key={item.prodiId}
                href={`/dokumen?prodiId=${encodeURIComponent(item.prodiId)}`}
                data-testid={`dokumen-prodi-card-${item.prodiId}`}
                aria-current={isSelected ? "page" : undefined}
                className={`group flex flex-col justify-between gap-2.5 rounded-xl border bg-[var(--surface)] p-4 shadow-2xs transition-all ${
                  isSelected
                    ? "border-[var(--brand-700)] ring-2 ring-[var(--brand-700)]/20"
                    : "border-[var(--border)] hover:border-[var(--brand-700)]/60 hover:shadow-sm"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center rounded-md bg-[var(--brand-900)] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                        {STRINGS_ID.shellPages.prodiCodePrefix} {item.kodeProdi}
                      </span>
                      {isSelected ? (
                        <span className="inline-flex items-center rounded-full bg-[var(--status-approved-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--status-approved-fg)]">
                          Dibuka
                        </span>
                      ) : null}
                    </div>
                    <h2 className="text-sm font-bold text-[var(--text)]">{item.nama}</h2>
                  </div>
                  <ArrowRight
                    aria-hidden="true"
                    className="mt-1 h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--brand-fg)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <ProgressBar
                    variant="upload"
                    labelMode="full"
                    value={stats.progresUnggah}
                    fractionText={`${formatInteger(stats.terunggah)} / ${formatInteger(stats.kebutuhan)}`}
                    size="sm"
                  />
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                    <span>
                      Disetujui:{" "}
                      <strong className="font-semibold text-[var(--status-approved-fg)]">
                        {formatInteger(stats.disetujui)}
                      </strong>
                    </span>
                    <span>
                      Menunggu:{" "}
                      <strong className="font-semibold text-[var(--status-pending-fg)]">
                        {formatInteger(stats.menunggu)}
                      </strong>
                    </span>
                    <span>
                      Revisi:{" "}
                      <strong className="font-semibold text-[var(--status-revision-fg)]">
                        {formatInteger(stats.revisi)}
                      </strong>
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </section>
      ) : null}

      <DocumentTable
        key={prodiId}
        prodiId={prodiId}
        documents={docsPage.items}
        criteria={criteria}
        subcriteria={subcriteria}
        initialCriterion={initialCriterion}
        initialStatus={initialStatus}
        initialQuery={initialQuery}
        votesByDocId={votesByDocId}
        heading={`${STRINGS_ID.shellPages.dokumenTabTitle} — ${prodiDisplayName}`}
      />
    </div>
  );
}
