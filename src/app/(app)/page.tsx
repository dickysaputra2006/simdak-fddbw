import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { FacultyHomeView } from "@/features/dashboard/components/FacultyHomeView";
import { HeroProdi } from "@/features/dashboard/components/HeroProdi";
import { MobileDashboardView } from "@/features/dashboard/components/MobileDashboardView";
import { ProdiDashboardClient } from "@/features/dashboard/components/ProdiDashboardClient";
import { SummaryStrip } from "@/features/dashboard/components/SummaryStrip";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { ForbiddenState } from "@/components/ui/StateViews";
import { authorize, isAuthenticatedUser } from "@/lib/authz/authorize";
import { getServerCurrentUser } from "@/features/auth/session";
import { listVotesForDocuments, maskVotesForViewer } from "@/features/governance/store";
import { getDocumentRepository } from "@/lib/repository";
import { getSystemHealth, type SystemHealthSnapshot } from "@/features/settings/system-health";
import { DEFAULT_ACTIVE_PRODI_ID } from "@/features/master-data/prodi-catalog";
import { calculateStats } from "@/lib/stats";
import { STRINGS_ID } from "@/lib/strings.id";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Dashboard Program Studi | ${STRINGS_ID.app.shortName} — ${STRINGS_ID.app.fullName}`,
};

export default async function HomePage() {
  const user = await getServerCurrentUser();
  if (!isAuthenticatedUser(user)) {
    redirect("/program-studi");
  }

  const repository = getDocumentRepository();
  const prodiList = await repository.listProdi();

  const isFacultyWideRole =
    user.role === "SUPER_ADMIN" ||
    user.role === "DEKAN" ||
    user.role === "WADEK" ||
    user.role === "LPM";

  if (isFacultyWideRole) {
    const activeProdis = prodiList.filter((item) => item.aktif);
    const prodiCards = await Promise.all(
      activeProdis.map(async (item) => ({
        prodi: item,
        stats: await repository.stats({ prodiId: item.prodiId }),
      })),
    );

    const docPages = await Promise.all(
      activeProdis.map((item) =>
        repository.listDocuments({ prodiId: item.prodiId, page: 1, pageSize: 500 }),
      ),
    );
    const prodiNameMap = new Map(activeProdis.map((item) => [item.prodiId, item.nama]));
    const allDocs = docPages.flatMap((page) => page.items);
    const facultyStats = calculateStats(allDocs);

    const pendingDocs = allDocs.filter((doc) => doc.status === "MENUNGGU_VERIFIKASI");
    const approvedDocs = allDocs
      .filter((doc) => doc.status === "DISETUJUI")
      .sort((a, b) => b.diperbaruiPada.localeCompare(a.diperbaruiPada))
      .slice(0, 6);
    const selectedDocs = [...pendingDocs, ...approvedDocs].slice(0, 24);

    let systemHealth: SystemHealthSnapshot | null = null;
    if (user.role === "SUPER_ADMIN") {
      try {
        systemHealth = await getSystemHealth(false);
      } catch {
        systemHealth = null;
      }
    }

    const maskedVotes = maskVotesForViewer(
      await listVotesForDocuments(
        selectedDocs.filter((doc) => doc.status === "MENUNGGU_VERIFIKASI"),
      ),
      user.role,
    );

    const verificationItems = selectedDocs.map((doc) => ({
      doc,
      prodiNama: prodiNameMap.get(doc.prodiId) ?? doc.prodiId,
      votes: maskedVotes[doc.docId] ?? [],
    }));

    return (
      <div className="mx-auto flex max-w-7xl 2xl:max-w-[1600px] flex-col gap-4">
        <Breadcrumb items={[]} />
        <FacultyHomeView
          userRole={user.role}
          facultyStats={facultyStats}
          prodiCards={prodiCards}
          verificationItems={verificationItems}
          systemHealth={systemHealth}
        />
      </div>
    );
  }

  const targetProdiId = user.prodiId ?? DEFAULT_ACTIVE_PRODI_ID;
  const prodi =
    prodiList.find((item) => item.prodiId.toUpperCase() === targetProdiId.toUpperCase()) ??
    prodiList[0];

  if (!prodi) {
    notFound();
  }

  const decision = authorize(user, "VIEW_PRODI_DASHBOARD", { prodiId: prodi.prodiId });
  if (!decision.allowed) {
    return <ForbiddenState />;
  }

  const [instrumen, stats, criteriaStats, subcriteria, documentsPage, recentActivity] =
    await Promise.all([
      repository.getInstrumen(prodi.instrumenId),
      repository.stats({ prodiId: prodi.prodiId }),
      repository.listCriteriaStats(prodi.prodiId),
      repository.listSubcriteria(undefined, prodi.prodiId),
      repository.listDocuments({ prodiId: prodi.prodiId, page: 1, pageSize: 300 }),
      repository.listRecentActivity(prodi.prodiId, 10),
    ]);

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
        <MobileDashboardView prodi={prodi} stats={stats} />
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
      />
    </div>
  );
}
