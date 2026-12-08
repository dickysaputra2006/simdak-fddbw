import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HeroProdi } from "@/features/dashboard/components/HeroProdi";
import { MobileDashboardView } from "@/features/dashboard/components/MobileDashboardView";
import { ProdiDashboardClient } from "@/features/dashboard/components/ProdiDashboardClient";
import { SummaryStrip } from "@/features/dashboard/components/SummaryStrip";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { ForbiddenState } from "@/components/ui/StateViews";
import { authorize } from "@/lib/authz/authorize";
import { getServerCurrentUser } from "@/features/auth/session";
import { listVotesForDocuments, maskVotesForViewer } from "@/features/governance/store";
import { getDocumentRepository } from "@/lib/repository";
import { findProdiById } from "@/features/master-data/prodi-catalog";
import { STRINGS_ID } from "@/lib/strings.id";

export interface ProdiPageProps {
  params: Promise<{ prodiId: string }>;
}

export async function generateMetadata({ params }: ProdiPageProps): Promise<Metadata> {
  const { prodiId } = await params;
  const prodi = findProdiById(prodiId);
  return {
    title: `${prodi ? prodi.nama : prodiId} | ${STRINGS_ID.app.shortName} — ${STRINGS_ID.app.fullName}`,
  };
}

export default async function ProdiDashboardPage({ params }: ProdiPageProps) {
  const { prodiId } = await params;
  const repository = getDocumentRepository();
  const prodiList = await repository.listProdi();
  const prodi =
    prodiList.find((item) => item.prodiId.toUpperCase() === prodiId.toUpperCase()) ??
    findProdiById(prodiId);

  if (!prodi) {
    notFound();
  }

  const user = await getServerCurrentUser();
  const decision = authorize(user, "VIEW_PRODI_DASHBOARD", { prodiId: prodi.prodiId });
  if (!decision.allowed) {
    return <ForbiddenState />;
  }
  const [instrumen, stats, criteriaStats, subcriteria, documentsPage, recentDocs, recentActivity] =
    await Promise.all([
      repository.getInstrumen(prodi.instrumenId),
      repository.stats({ prodiId: prodi.prodiId }),
      repository.listCriteriaStats(prodi.prodiId),
      repository.listSubcriteria(undefined, prodi.prodiId),
      repository.listDocuments({ prodiId: prodi.prodiId, page: 1, pageSize: 300 }),
      repository.listRecentDocuments(prodi.prodiId, 5),
      repository.listRecentActivity(prodi.prodiId, 10),
    ]);

  const shouldLoadVotes =
    user.role === "SUPER_ADMIN" ||
    user.role === "DEKAN" ||
    user.role === "WADEK" ||
    user.role === "LPM";
  const votesByDocId = shouldLoadVotes
    ? maskVotesForViewer(
        await listVotesForDocuments(
          documentsPage.items.filter((doc) => doc.status === "MENUNGGU_VERIFIKASI"),
        ),
        user.role,
      )
    : undefined;

  const breadcrumbProdiLabel = prodi.nama.replace(/\s*\([^)]+\)$/, "");

  return (
    <div className="mx-auto flex max-w-7xl 2xl:max-w-[1600px] flex-col gap-4">
      <div className="hidden md:block">
        <Breadcrumb
          items={[
            {
              label: STRINGS_ID.sidebarMenu.programStudi,
              href: "/program-studi",
            },
            { label: breadcrumbProdiLabel },
          ]}
        />
      </div>

      {/* Tampilan layar ponsel (< 768 px) */}
      <div className="md:hidden">
        <MobileDashboardView prodi={prodi} stats={stats} recentDocs={recentDocs} />
      </div>

      {/* Tampilan Desktop & Tablet (>= 768 px) sesuai Mockup Desktop Dashboard TI */}
      <div className="hidden flex-col gap-4 md:flex">
        <HeroProdi prodi={prodi} instrumen={instrumen} />
        <SummaryStrip stats={stats} prodiId={prodi.prodiId} />
      </div>

      {/* Tab & Grid Kriteria K1-K9 */}
      <ProdiDashboardClient
        prodiId={prodi.prodiId}
        prodiNama={prodi.nama}
        stats={stats}
        criteriaStats={criteriaStats}
        subcriteria={subcriteria}
        documents={documentsPage.items}
        recentActivity={recentActivity}
        votesByDocId={votesByDocId}
      />
    </div>
  );
}
