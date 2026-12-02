import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { VerifikasiQueueClient } from "@/features/verification/components/VerifikasiQueueClient";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { ForbiddenState } from "@/components/ui/StateViews";
import { authorize } from "@/lib/authz/authorize";
import { getServerCurrentUser, isAuthenticatedUser } from "@/features/auth/session";
import { getDocumentRepository } from "@/lib/repository";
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

  const prodiId = user.prodiId ?? "TI";
  const canOpenQueue =
    authorize(user, "VERIFY_DOCUMENT", { prodiId }).allowed ||
    authorize(user, "MANAGE_USERS_AND_PRODI").allowed;
  if (!canOpenQueue) {
    return <ForbiddenState />;
  }

  const repo = getDocumentRepository();
  const [docsPage, criteria, subcriteria, stats] = await Promise.all([
    repo.listDocuments({ prodiId, page: 1, pageSize: 500 }),
    repo.listCriteria(prodiId),
    repo.listSubcriteria(),
    repo.stats({ prodiId }),
  ]);

  const subtitle =
    user.role === "DEKAN"
      ? STRINGS_ID.verifikasiPage.subtitleDekan
      : user.role === "LPM"
        ? STRINGS_ID.verifikasiPage.subtitleLpm
        : user.role === "WADEK"
          ? STRINGS_ID.verifikasiPage.subtitleWadek
          : STRINGS_ID.verifikasiPage.subtitleReadOnly;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4" data-testid="verifikasi-page">
      <Breadcrumb items={[{ label: STRINGS_ID.sidebarMenu.verifikasi }]} />
      <VerifikasiQueueClient
        documents={docsPage.items}
        criteria={criteria}
        subcriteria={subcriteria}
        stats={stats}
        subtitle={subtitle}
      />
    </div>
  );
}
