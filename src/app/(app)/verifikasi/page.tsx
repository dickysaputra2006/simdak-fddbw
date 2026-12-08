import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { VerifikasiQueueClient } from "@/features/verification/components/VerifikasiQueueClient";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { ForbiddenState } from "@/components/ui/StateViews";
import { authorize } from "@/lib/authz/authorize";
import { getServerCurrentUser, isAuthenticatedUser } from "@/features/auth/session";
import { listVotesForDocuments, maskVotesForViewer } from "@/features/governance/store";
import { listMasterCriteria } from "@/features/master-data/master-store";
import { getDocumentRepository } from "@/lib/repository";
import { calculateStats } from "@/lib/stats";
import { STRINGS_ID } from "@/lib/strings.id";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${STRINGS_ID.verifikasiPage.heading} | ${STRINGS_ID.app.shortName} — ${STRINGS_ID.app.fullName}`,
};

export default async function VerifikasiPage() {
  const user = await getServerCurrentUser();
  if (!isAuthenticatedUser(user)) {
    redirect("/login?next=/verifikasi");
  }

  const canOpenQueue =
    authorize(user, "VERIFY_DOCUMENT", { prodiId: user.prodiId ?? "TI" }).allowed ||
    authorize(user, "MANAGE_USERS_AND_PRODI").allowed;
  if (!canOpenQueue) {
    return <ForbiddenState />;
  }

  const repo = getDocumentRepository();
  const prodiList = await repo.listProdi();
  const activeProdis = prodiList.filter((p) => p.aktif);

  const [docPages, criteria, subcriteria] = await Promise.all([
    Promise.all(
      activeProdis.map((p) => repo.listDocuments({ prodiId: p.prodiId, page: 1, pageSize: 500 })),
    ),
    listMasterCriteria(true),
    repo.listSubcriteria(),
  ]);

  const allDocs = docPages.flatMap((page) => page.items);
  const stats = calculateStats(allDocs);

  const votesByDocId = maskVotesForViewer(
    await listVotesForDocuments(allDocs.filter((doc) => doc.status === "MENUNGGU_VERIFIKASI")),
    user.role,
  );

  const subtitle =
    user.role === "DEKAN"
      ? STRINGS_ID.verifikasiPage.subtitleDekan
      : user.role === "LPM"
        ? STRINGS_ID.verifikasiPage.subtitleLpm
        : user.role === "WADEK"
          ? STRINGS_ID.verifikasiPage.subtitleWadek
          : STRINGS_ID.verifikasiPage.subtitleReadOnly;

  return (
    <div
      className="mx-auto flex max-w-7xl 2xl:max-w-[1600px] flex-col gap-4"
      data-testid="verifikasi-page"
    >
      <Breadcrumb items={[{ label: STRINGS_ID.sidebarMenu.verifikasi }]} />
      <VerifikasiQueueClient
        documents={allDocs}
        criteria={criteria}
        subcriteria={subcriteria}
        prodiList={activeProdis}
        stats={stats}
        subtitle={subtitle}
        votesByDocId={votesByDocId}
      />
    </div>
  );
}
