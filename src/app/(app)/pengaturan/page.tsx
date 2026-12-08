import type { Metadata } from "next";
import { Settings, Shield } from "lucide-react";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { AdminCriteriaSectionsPanel } from "@/features/master-data/components/AdminCriteriaSectionsPanel";
import { AdminGoogleSettingsPanel } from "@/features/settings/components/AdminGoogleSettingsPanel";
import { AdminSystemHealthCard } from "@/features/settings/components/AdminSystemHealthCard";
import { AdminHistoryPanel } from "@/features/governance/components/AdminHistoryPanel";
import { AdminSystemPanel } from "@/features/master-data/components/AdminSystemPanel";
import { AdminUsersPanel } from "@/features/master-data/components/AdminUsersPanel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { ForbiddenState } from "@/components/ui/StateViews";
import { STICKY_TH_CLASS, StickyTableContainer } from "@/components/ui/StickyTableContainer";
import { PengaturanWorkspace } from "@/features/settings/components/PengaturanWorkspace";
import { authorize } from "@/lib/authz/authorize";
import { getServerCurrentUser, isAuthenticatedUser } from "@/features/auth/session";
import { getDocumentRepository } from "@/lib/repository";
import { listUploadHistory, listVerificationHistory } from "@/features/governance/store";
import { listMasterCriteria, listProdiSections } from "@/features/master-data/master-store";
import { getMaskedSettingsSummary } from "@/features/settings/settings-store";
import { getSystemHealth } from "@/features/settings/system-health";
import { listAllUserProfiles } from "@/features/master-data/user-store";
import { DEFAULT_ACTIVE_PRODI_ID } from "@/features/master-data/prodi-catalog";
import { formatDateTimeWib } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${STRINGS_ID.shellPages.pengaturanTitle} | ${STRINGS_ID.app.shortName} — ${STRINGS_ID.app.fullName}`,
};

export default async function PengaturanPage() {
  const user = await getServerCurrentUser();
  if (!isAuthenticatedUser(user)) {
    redirect("/login?next=/pengaturan");
  }

  const canManageUsers = authorize(user, "MANAGE_USERS_AND_PRODI").allowed;
  const canViewAuditLog = authorize(user, "VIEW_AUDIT_LOG").allowed;
  if (!canManageUsers) {
    return <ForbiddenState />;
  }

  const repo = getDocumentRepository();
  const [
    auditLogs,
    prodiList,
    userAccounts,
    criteriaList,
    initialSections,
    initialSettings,
    initialUploads,
    initialVerifications,
    initialHealth,
  ] = await Promise.all([
    canViewAuditLog ? repo.listAuditLogs(50) : Promise.resolve([]),
    repo.listProdi(),
    listAllUserProfiles(),
    listMasterCriteria(true),
    listProdiSections(DEFAULT_ACTIVE_PRODI_ID, true),
    getMaskedSettingsSummary(),
    canViewAuditLog ? listUploadHistory({ limit: 100 }) : Promise.resolve([]),
    canViewAuditLog ? listVerificationHistory({ limit: 100 }) : Promise.resolve([]),
    getSystemHealth(false),
  ]);
  const roleLabel = STRINGS_ID.roles[user.role];

  const profilCard = (
    <Card>
      <CardHeader>
        <CardTitle>{STRINGS_ID.pengaturanPage.activeProfileHeading}</CardTitle>
        <CardDescription>{STRINGS_ID.shellPages.pengaturanDescription}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3 text-xs">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[var(--text)]">{user.nama}</p>
            <p className="font-medium text-[var(--text-muted)]">{user.email}</p>
          </div>
          <span className="rounded-full bg-[var(--accent-500)] px-3 py-1 font-bold text-[var(--accent-on-gold)]">
            {roleLabel}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="font-semibold text-[var(--text)]">{STRINGS_ID.theme.groupLabel}</span>
          <ThemeToggle />
        </div>
      </CardContent>
    </Card>
  );

  const riwayatSection = (
    <>
      {canViewAuditLog ? (
        <AdminHistoryPanel
          initialUploads={initialUploads}
          initialVerifications={initialVerifications}
          prodiList={prodiList}
        />
      ) : null}

      <Card data-testid="audit-log-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield aria-hidden="true" className="h-4 w-4 text-[var(--brand-700)]" />
            <span>{STRINGS_ID.pengaturanPage.auditLogHeading}</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!canViewAuditLog ? (
            <p className="text-xs text-[var(--text-muted)]" data-testid="audit-log-denied">
              {STRINGS_ID.pengaturanPage.auditLogDenied}
            </p>
          ) : (
            <StickyTableContainer>
              <table
                className="w-full border-collapse text-left text-xs"
                data-testid="audit-log-table"
              >
                <caption className="visually-hidden">
                  {STRINGS_ID.pengaturanPage.auditLogHeading}
                </caption>
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                      {STRINGS_ID.pengaturanPage.colTime}
                    </th>
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                      {STRINGS_ID.pengaturanPage.colUser}
                    </th>
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                      {STRINGS_ID.pengaturanPage.colAction}
                    </th>
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                      {STRINGS_ID.pengaturanPage.colEntity}
                    </th>
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                      {STRINGS_ID.pengaturanPage.colBefore}
                    </th>
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                      {STRINGS_ID.pengaturanPage.colAfter}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {auditLogs.length === 0 ? (
                    <tr data-testid="audit-log-empty-row">
                      <td colSpan={6} className="px-3 py-6 text-center text-[var(--text-muted)]">
                        Belum ada catatan perubahan status yang tercatat.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.logId} data-testid={`audit-row-${log.entitasId}-${log.aksi}`}>
                        <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-[var(--text-muted)]">
                          {formatDateTimeWib(log.waktu)}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[var(--text)]">{log.userId}</td>
                        <td className="px-3 py-2.5 font-semibold text-[var(--brand-700)]">
                          {log.aksi}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-bold text-[var(--text)]">
                          {log.entitasId}
                        </td>
                        <td className="px-3 py-2.5 text-[var(--text-muted)]">{log.sebelum}</td>
                        <td className="px-3 py-2.5 font-semibold text-[var(--text)]">
                          {log.sesudah}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </StickyTableContainer>
          )}
        </CardContent>
      </Card>
    </>
  );

  return (
    <div
      className="mx-auto flex max-w-7xl 2xl:max-w-[1600px] flex-col gap-5"
      data-testid="pengaturan-page"
    >
      <Breadcrumb items={[{ label: STRINGS_ID.sidebarMenu.pengaturan }]} />
      <h1 className="flex items-center gap-2 text-xl font-bold text-[var(--text)]">
        <Settings aria-hidden="true" className="h-5 w-5 text-[var(--brand-700)]" />
        <span>{STRINGS_ID.shellPages.pengaturanTitle}</span>
      </h1>

      <Suspense fallback={null}>
        <PengaturanWorkspace
          userCount={userAccounts.length}
          prodiCount={prodiList.length}
          akunSlot={
            <AdminUsersPanel
              initialUsers={userAccounts}
              prodiList={prodiList}
              currentUserId={user.userId}
            />
          }
          prodiSlot={<AdminSystemPanel initialProdiList={prodiList} />}
          kriteriaSlot={
            <AdminCriteriaSectionsPanel
              initialCriteria={criteriaList}
              prodiList={prodiList}
              initialSectionsProdiId={DEFAULT_ACTIVE_PRODI_ID}
              initialSections={initialSections}
            />
          }
          googleSlot={
            <div className="flex flex-col gap-5">
              <AdminSystemHealthCard initialHealth={initialHealth} />
              <AdminGoogleSettingsPanel initialSettings={initialSettings} />
            </div>
          }
          riwayatSlot={riwayatSection}
          profilSlot={profilCard}
        />
      </Suspense>
    </div>
  );
}
