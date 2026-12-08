import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Building2, Lock } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { authorize } from "@/lib/authz/authorize";
import { getServerCurrentUser } from "@/features/auth/session";
import { getDocumentRepository } from "@/lib/repository";
import { formatInteger } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${STRINGS_ID.sidebarMenu.programStudi} | ${STRINGS_ID.app.shortName} — ${STRINGS_ID.app.fullName}`,
};

export default async function ProgramStudiIndexPage() {
  const user = await getServerCurrentUser();
  const repo = getDocumentRepository();
  const prodiList = await repo.listProdi();

  const items = await Promise.all(
    prodiList.map(async (prodi) => {
      const canOpen =
        prodi.aktif && authorize(user, "VIEW_PRODI_DASHBOARD", { prodiId: prodi.prodiId }).allowed;
      const stats = await repo.stats({ prodiId: prodi.prodiId });
      return { prodi, stats, canOpen };
    }),
  );

  return (
    <div
      className="mx-auto flex max-w-7xl 2xl:max-w-[1600px] flex-col gap-5"
      data-testid="program-studi-index-page"
    >
      <Breadcrumb items={[{ label: STRINGS_ID.sidebarMenu.programStudi }]} />

      <div className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xs">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-100)] text-[var(--brand-900)]">
          <Building2 aria-hidden="true" className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-[var(--text)]">
            {STRINGS_ID.shellPages.prodiIndexHeading}
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {STRINGS_ID.shellPages.prodiIndexDescription}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {items.map(({ prodi, stats, canOpen }) => {
          const uploadFraction = `${formatInteger(stats.terunggah)} / ${formatInteger(stats.kebutuhan)}`;
          const approveFraction = `${formatInteger(stats.disetujui)} / ${formatInteger(stats.kebutuhan)}`;

          return (
            <Card
              key={prodi.prodiId}
              data-testid={`prodi-index-card-${prodi.prodiId}`}
              className="flex flex-col justify-between"
            >
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-md bg-[var(--brand-900)] px-2 py-0.5 font-mono text-xs font-bold text-white">
                    {STRINGS_ID.shellPages.prodiCodePrefix} {prodi.kodeProdi}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      prodi.aktif
                        ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                        : "bg-[var(--status-unuploaded-bg)] text-[var(--status-unuploaded-fg)]"
                    }`}
                  >
                    {prodi.aktif
                      ? STRINGS_ID.pengaturanPage.prodiActiveBadge
                      : STRINGS_ID.pengaturanPage.prodiInactiveBadge}
                  </span>
                </div>
                <CardTitle className="mt-2.5 text-base">{prodi.nama}</CardTitle>
                <CardDescription className="font-mono text-[11px]">
                  {prodi.instrumenId}
                </CardDescription>
              </CardHeader>

              <CardContent className="flex flex-col gap-4">
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3 text-center text-xs tabular-nums">
                  <div>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {STRINGS_ID.shellPages.tableColRequired}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-[var(--text)]">
                      {formatInteger(stats.kebutuhan)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {STRINGS_ID.shellPages.tableColUploaded}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-[var(--brand-700)]">
                      {formatInteger(stats.terunggah)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {STRINGS_ID.shellPages.tableColApproved}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-[var(--status-approved-fg)]">
                      {formatInteger(stats.disetujui)}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <ProgressBar
                    variant="upload"
                    labelMode="full"
                    value={stats.progresUnggah}
                    fractionText={uploadFraction}
                    size="sm"
                  />
                  <ProgressBar
                    variant="approve"
                    labelMode="full"
                    value={stats.progresPersetujuan}
                    fractionText={approveFraction}
                    size="sm"
                  />
                </div>

                {canOpen ? (
                  <Link
                    href={`/program-studi/${prodi.prodiId}`}
                    data-testid={`open-prodi-${prodi.prodiId}`}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-900)] px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[var(--brand-800)]"
                  >
                    <span>{STRINGS_ID.shellPages.prodiIndexOpenButton}</span>
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <div className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-center text-xs font-medium text-[var(--text-muted)]">
                    <Lock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {!prodi.aktif
                        ? STRINGS_ID.pengaturanPage.prodiInactiveBadge
                        : STRINGS_ID.shellPages.prodiIndexRestrictedNote}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
