import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RekapClient } from "@/features/reporting/components/RekapClient";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { ForbiddenState } from "@/components/ui/StateViews";
import { authorize } from "@/lib/authz/authorize";
import { getServerCurrentUser, isAuthenticatedUser } from "@/features/auth/session";
import { formatDateTimeWib } from "@/lib/format";
import { getDocumentRepository } from "@/lib/repository";
import { STRINGS_ID } from "@/lib/strings.id";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${STRINGS_ID.rekapPage.headerTitle} | ${STRINGS_ID.app.shortName} — ${STRINGS_ID.app.fullName}`,
};

interface RekapPageProps {
  searchParams: Promise<{ prodiId?: string }>;
}

export default async function RekapPage({ searchParams }: RekapPageProps) {
  const [user, resolvedSearch] = await Promise.all([getServerCurrentUser(), searchParams]);
  if (!isAuthenticatedUser(user)) {
    redirect("/login?next=/rekap");
  }
  const repo = getDocumentRepository();
  const prodiList = await repo.listProdi();

  const isProdiScoped = user.role === "OPERATOR_PRODI";
  const ownProdiId = user.prodiId ?? "TI";
  const requestedProdiId = resolvedSearch.prodiId?.trim();
  const matchedRequested =
    !isProdiScoped && requestedProdiId
      ? prodiList.find((p) => p.prodiId.toUpperCase() === requestedProdiId.toUpperCase() && p.aktif)
      : undefined;
  const fallbackProdiId = isProdiScoped
    ? ownProdiId
    : (user.prodiId ?? prodiList.find((p) => p.aktif)?.prodiId ?? "TI");
  const prodiId = matchedRequested?.prodiId ?? fallbackProdiId;

  const decision = authorize(user, "EXPORT_REPORT", { prodiId });
  if (!decision.allowed) {
    return <ForbiddenState />;
  }

  const [stats, criteriaStats] = await Promise.all([
    repo.stats({ prodiId }),
    repo.listCriteriaStats(prodiId),
  ]);

  const activeProdi =
    prodiList.find((p) => p.prodiId.toUpperCase() === prodiId.toUpperCase()) ?? prodiList[0]!;
  const visibleProdiList = isProdiScoped ? [activeProdi] : prodiList;
  const printedAtWib = formatDateTimeWib(new Date());

  return (
    <div className="mx-auto flex max-w-7xl 2xl:max-w-[1600px] flex-col gap-4 print:block print:max-w-none print:m-0 print:p-0">
      <Breadcrumb items={[{ label: STRINGS_ID.sidebarMenu.rekap }]} />
      <RekapClient
        prodiList={visibleProdiList}
        activeProdi={activeProdi}
        stats={stats}
        criteriaStats={criteriaStats}
        canSelectProdi={!isProdiScoped}
        canExportAll={!isProdiScoped}
        printedAtWib={printedAtWib}
      />
    </div>
  );
}
