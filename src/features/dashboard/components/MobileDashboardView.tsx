import {
  ChevronRight,
  CircleCheck,
  Hourglass,
  Layers,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { PavilionSvgFallback } from "@/features/dashboard/components/three/PavilionSvgFallback";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { Doc, Prodi, Stats } from "@/lib/domain/types";
import { formatInteger } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface MobileDashboardViewProps {
  prodi: Prodi;
  stats: Stats;
  recentDocs: readonly Doc[];
  className?: string;
}

interface MobileSummaryCardConfig {
  key: string;
  href: string;
  label: string;
  value: number;
  percentText: string | null;
  icon: LucideIcon;
  articleClass: string;
  iconBoxClass: string;
  labelClass: string;
  percentClass: string;
}

export function MobileDashboardView({
  prodi,
  stats,
  recentDocs,
  className = "",
}: MobileDashboardViewProps) {
  const shortProdiName = prodi.nama.replace(/\s*\([^)]+\)$/, "");
  const prodiQuery = `prodiId=${encodeURIComponent(prodi.prodiId)}`;

  const summaryCards: MobileSummaryCardConfig[] = [
    {
      key: "kebutuhan",
      href: `/dokumen?${prodiQuery}`,
      label: STRINGS_ID.mobileDashboard.kebutuhanLabel,
      value: stats.kebutuhan,
      percentText: null,
      icon: Layers,
      articleClass: "bg-[var(--surface)] hover:border-[var(--brand-700)]",
      iconBoxClass: "bg-[var(--brand-100)] text-[var(--brand-700)]",
      labelClass: "text-[var(--text-muted)]",
      percentClass: "",
    },
    {
      key: "disetujui",
      href: `/dokumen?${prodiQuery}&status=DISETUJUI`,
      label: STRINGS_ID.mobileDashboard.disetujuiLabel,
      value: stats.disetujui,
      percentText: `(${stats.persenDisetujui}%)`,
      icon: CircleCheck,
      articleClass: "bg-[var(--status-approved-bg)] hover:opacity-90",
      iconBoxClass: "bg-[var(--surface)] text-[var(--status-approved-fg)] shadow-2xs",
      labelClass: "text-[var(--status-approved-fg)]",
      percentClass: "text-[var(--status-approved-fg)]",
    },
    {
      key: "menunggu",
      href: `/dokumen?${prodiQuery}&status=MENUNGGU_VERIFIKASI`,
      label: STRINGS_ID.mobileDashboard.menungguLabel,
      value: stats.menunggu,
      percentText: `(${stats.persenMenunggu}%)`,
      icon: Hourglass,
      articleClass: "bg-[var(--status-pending-bg)] hover:opacity-90",
      iconBoxClass: "bg-[var(--surface)] text-[var(--status-pending-fg)] shadow-2xs",
      labelClass: "text-[var(--status-pending-fg)]",
      percentClass: "text-[var(--status-pending-fg)]",
    },
    {
      key: "revisi",
      href: `/dokumen?${prodiQuery}&status=PERLU_REVISI`,
      label: STRINGS_ID.mobileDashboard.revisiLabel,
      value: stats.revisi,
      percentText: `(${stats.persenRevisi}%)`,
      icon: TriangleAlert,
      articleClass: "bg-[var(--status-revision-bg)] hover:opacity-90",
      iconBoxClass: "bg-[var(--surface)] text-[var(--status-revision-fg)] shadow-2xs",
      labelClass: "text-[var(--status-revision-fg)]",
      percentClass: "text-[var(--status-revision-fg)]",
    },
  ];

  return (
    <div data-testid="mobile-dashboard-view" className={`space-y-4 ${className}`.trim()}>
      {/* Hero Ringkas Mobile dengan Ilustrasi Paviliun SVG Statis (Tanpa WebGL) */}
      <section
        aria-label={`${STRINGS_ID.mobileDashboard.heroTitle} ${prodi.nama}`}
        style={{ backgroundImage: "linear-gradient(110deg, #0b4f3a 0%, #146c4e 100%)" }}
        className="relative overflow-hidden rounded-xl p-4 text-white shadow-sm"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-[52%] opacity-95"
        >
          <PavilionSvgFallback compact className="h-full w-full" />
        </div>

        <div className="relative z-10 max-w-[68%] space-y-1 pr-2">
          <h2 className="text-[1.375rem] leading-tight font-extrabold tracking-[-0.02em] text-white">
            {STRINGS_ID.mobileDashboard.heroTitle}
          </h2>
          <p className="text-xs leading-snug font-medium text-white/85">
            {STRINGS_ID.mobileDashboard.heroSubtitle}
          </p>
          <p className="pt-0.5 text-sm leading-snug font-bold text-[var(--accent-500)]">
            {STRINGS_ID.mobileDashboard.prodiPrefix} {shortProdiName}
          </p>
        </div>
      </section>

      {/* Kisi 2x2 kartu ringkasan status */}
      <section
        aria-label={STRINGS_ID.mobileDashboard.heroSubtitle}
        className="grid grid-cols-2 gap-3"
      >
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <article
              key={card.key}
              className={`rounded-xl border border-[var(--border)] shadow-xs transition-all ${card.articleClass}`}
            >
              <Link href={card.href} className="flex flex-col gap-2 p-3">
                <div className="flex items-center gap-2">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${card.iconBoxClass}`}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4" />
                  </div>
                  <p className={`text-xs leading-snug font-semibold ${card.labelClass}`}>
                    {card.label}
                  </p>
                </div>
                <p className="flex flex-wrap items-baseline gap-x-1 gap-y-0.5 text-xl leading-none font-extrabold tracking-[-0.02em] text-[var(--text)] tabular-nums">
                  <span>{formatInteger(card.value)}</span>
                  {card.percentText ? (
                    <span className={`text-xs font-bold ${card.percentClass}`}>
                      {card.percentText}
                    </span>
                  ) : null}
                </p>
              </Link>
            </article>
          );
        })}
      </section>

      {/* Bagian daftar dokumen terbaru */}
      <section
        aria-label={STRINGS_ID.mobileDashboard.recentDocumentsTitle}
        className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[var(--text)]">
            {STRINGS_ID.mobileDashboard.recentDocumentsTitle}
          </h3>
          <Link
            href={`/dokumen?${prodiQuery}`}
            className="inline-flex min-h-9 items-center gap-0.5 rounded-md px-2 py-1 text-xs font-bold text-[var(--brand-700)] transition-colors hover:bg-[var(--surface-subtle)]"
          >
            <span>{STRINGS_ID.mobileDashboard.seeAllLink}</span>
            <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentDocs.length === 0 ? (
          <p className="py-3 text-xs text-[var(--text-muted)]">
            {STRINGS_ID.states.emptyDefaultTitle}.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {recentDocs.map((doc) => (
              <li key={doc.docId} className="py-2.5 first:pt-0 last:pb-0">
                <Link
                  href={`/dokumen/${doc.docId}`}
                  className="flex flex-col gap-1.5 rounded-lg py-1 transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--status-revision-bg)] text-[0.65rem] font-extrabold tracking-tight text-[var(--status-revision-fg)]"
                      >
                        {STRINGS_ID.mobileDashboard.pdfBadge}
                      </span>
                      <span
                        data-testid={`mobile-recent-doc-id-${doc.docId}`}
                        className="shrink-0 text-xs font-extrabold text-[var(--brand-700)]"
                      >
                        {doc.docId}
                      </span>
                    </div>
                    <StatusBadge status={doc.status} className="shrink-0" />
                  </div>
                  <div className="min-w-0 pl-9">
                    <p className="line-clamp-2 text-xs leading-snug font-semibold text-[var(--text)]">
                      {doc.namaDokumen}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                      {doc.kriteriaId} &bull; {doc.subkriteriaId}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
