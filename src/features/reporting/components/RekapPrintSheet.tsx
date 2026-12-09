import type { CriterionStats, DocStatus, Prodi, Stats } from "@/lib/domain/types";
import { formatInteger } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";
import { buildDonutSegments } from "./DonutChart";

export interface PrintDonutArc {
  status: DocStatus;
  label: string;
  color: string;
  dashArray: string;
  dashOffset: number;
}

/**
 * Menghitung segmen busur SVG (stroke-dasharray & stroke-dashoffset) untuk diagram donat cetak.
 */
export function buildPrintDonutArcs(stats: Stats, radius: number): PrintDonutArc[] {
  if (stats.kebutuhan <= 0 || radius <= 0) {
    return [];
  }

  const circumference = 2 * Math.PI * radius;
  const nonZeroSegments = buildDonutSegments(stats).filter((seg) => seg.count > 0);
  if (nonZeroSegments.length === 0) {
    return [];
  }

  let cumulativeLength = 0;
  return nonZeroSegments.map((seg) => {
    const rawLength = (seg.count / stats.kebutuhan) * circumference;
    const gap = nonZeroSegments.length > 1 ? Math.min(1.8, rawLength * 0.3) : 0;
    const dashLength = Math.max(rawLength - gap, 0.5);
    const dashOffset = -cumulativeLength;
    cumulativeLength += rawLength;

    return {
      status: seg.status,
      label: seg.label,
      color: seg.color,
      dashArray: `${dashLength.toFixed(2)} ${circumference.toFixed(2)}`,
      dashOffset: Number(dashOffset.toFixed(2)),
    };
  });
}

export interface RekapPrintSheetProps {
  activeProdi: Prodi;
  stats: Stats;
  criteriaStats: readonly CriterionStats[];
  printedAtLabel: string;
}

/**
 * Tata letak dokumen A4 portrait khusus cetak PDF (/rekap).
 * Selalu memakai palet tema terang dan tata letak desktop 1 halaman di perangkat apa pun.
 */
export function RekapPrintSheet({
  activeProdi,
  stats,
  criteriaStats,
  printedAtLabel,
}: RekapPrintSheetProps) {
  const segments = buildDonutSegments(stats);
  const arcs = buildPrintDonutArcs(stats, 50);
  const approvalPct = Math.max(0, Math.min(100, stats.progresPersetujuan));
  const uploadPct = Math.max(0, Math.min(100, stats.progresUnggah));

  return (
    <article
      className="simdak-print-sheet hidden print:block"
      data-testid="rekap-print-sheet"
      aria-label={`${STRINGS_ID.rekapPage.headerTitle} — ${activeProdi.nama}`}
    >
      {/* Kop Dokumen Resmi */}
      <header data-testid="print-kop" className="border-b-2 border-[#0b4f3a] pb-2.5">
        <p className="text-[13px] font-bold tracking-tight text-[#0b4f3a]">
          {STRINGS_ID.rekapPage.printKopTitle}
        </p>
        <div className="mt-1.5 flex items-baseline justify-between gap-4 text-[11px] text-[#334155]">
          <p data-testid="print-prodi-name">
            {STRINGS_ID.rekapPage.prodiSelectLabel}:{" "}
            <strong className="font-bold text-[#0f172a]">{activeProdi.nama}</strong>
          </p>
          <p data-testid="print-date">
            {STRINGS_ID.rekapPage.printDateLabel}:{" "}
            <strong className="font-bold text-[#0f172a]">{printedAtLabel}</strong>
          </p>
        </div>
      </header>

      {/* Bagian 1: Rekapitulasi (Diagram Donat + Progres) */}
      <section className="simdak-print-avoid-break mt-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[13px] font-bold text-[#0f172a]">
            {STRINGS_ID.rekapPage.headerTitle}
          </h2>
          <span className="text-[11px] font-semibold text-[#0f5d44]">{activeProdi.nama}</span>
        </div>

        <div className="mt-2 grid grid-cols-[minmax(0,1.28fr)_minmax(0,0.72fr)] items-stretch gap-3.5">
          {/* Kolom Kiri: Diagram Donat + Legenda */}
          <div
            data-testid="print-donut-box"
            className="flex items-center gap-3.5 rounded-lg border border-[#cbd5e1] bg-white p-3"
          >
            <div className="relative flex h-[136px] w-[136px] shrink-0 items-center justify-center">
              <svg
                viewBox="0 0 136 136"
                width={136}
                height={136}
                role="img"
                aria-label={STRINGS_ID.rekapPage.srTableCaption}
                data-testid="print-donut-svg"
              >
                <circle cx={68} cy={68} r={50} fill="none" stroke="#e2e8f0" strokeWidth={20} />
                {arcs.map((arc) => (
                  <circle
                    key={arc.status}
                    cx={68}
                    cy={68}
                    r={50}
                    fill="none"
                    stroke={arc.color}
                    strokeWidth={20}
                    strokeDasharray={arc.dashArray}
                    strokeDashoffset={arc.dashOffset}
                    transform="rotate(-90 68 68)"
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[19px] font-bold leading-tight tabular-nums text-[#0f172a]">
                  {formatInteger(stats.kebutuhan)}
                </span>
                <span className="text-[10px] font-medium text-[#475569]">
                  {STRINGS_ID.rekapPage.donutCenterSubtitle}
                </span>
              </div>
            </div>

            <ul data-testid="print-donut-legend" className="min-w-0 flex-1 space-y-1.5">
              {segments.map((seg) => (
                <li
                  key={seg.status}
                  className="flex items-center justify-between gap-2 rounded border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-1.5 text-[10.5px] text-[#0f172a]"
                >
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span>{seg.label}</span>
                  </span>
                  <span className="font-bold tabular-nums text-[#0f172a]">
                    {formatInteger(seg.count)} ({seg.percentage}%)
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Kolom Kanan: Progres Akreditasi & Progres Unggah Bukti */}
          <div
            data-testid="print-progress-box"
            className="flex flex-col justify-center gap-3 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] p-3"
          >
            <div data-testid="print-progress-akreditasi">
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <span className="text-[11px] font-bold text-[#0f172a]">
                  {STRINGS_ID.rekapPage.accreditationProgressTitle}
                </span>
                <span className="text-[15px] font-bold tabular-nums text-[#0f5d44]">
                  {stats.progresPersetujuan}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${approvalPct}%`, backgroundColor: "#0f5d44" }}
                />
              </div>
            </div>

            <div data-testid="print-progress-unggah" className="border-t border-[#e2e8f0] pt-2.5">
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <span className="text-[11px] font-bold text-[#0f172a]">
                  {STRINGS_ID.rekapPage.uploadProgressTitle}
                </span>
                <span className="text-[11px] font-bold tabular-nums text-[#0f172a]">
                  {formatInteger(stats.terunggah)} / {formatInteger(stats.kebutuhan)} (
                  {stats.progresUnggah}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${uploadPct}%`, backgroundColor: "#10b981" }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bagian 2: Ringkasan Capaian per Kriteria (K1 - K9 + Total) */}
      <section className="mt-4">
        <h2 className="text-[13px] font-bold text-[#0f172a]">
          {STRINGS_ID.shellPages.summaryTabTitle}
        </h2>
        <p className="mt-0.5 text-[10.5px] text-[#475569]">
          {STRINGS_ID.shellPages.summaryTabDescription}
        </p>

        <table
          data-testid="print-criteria-table"
          className="mt-2 w-full border-collapse border border-[#cbd5e1] text-left text-[10.5px] text-[#0f172a]"
        >
          <thead>
            <tr className="border-b border-[#cbd5e1] bg-[#f1f5f9] text-[#334155]">
              <th scope="col" className="px-2.5 py-2 font-semibold">
                {STRINGS_ID.shellPages.tableColCriterion}
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                {STRINGS_ID.shellPages.tableColRequired}
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                {STRINGS_ID.shellPages.tableColApproved}
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                {STRINGS_ID.rekapPage.legendPending}
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                {STRINGS_ID.rekapPage.legendRevision}
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                {STRINGS_ID.rekapPage.legendUnuploaded}
              </th>
              <th scope="col" className="px-2.5 py-2 text-right font-semibold">
                {STRINGS_ID.shellPages.tableColApprovePct}
              </th>
            </tr>
          </thead>
          <tbody>
            {criteriaStats.map((item) => (
              <tr
                key={item.kriteria.kriteriaId}
                className="border-b border-[#e2e8f0] even:bg-[#f8fafc]"
              >
                <th scope="row" className="px-2.5 py-1.5 font-semibold text-[#0f172a]">
                  <span className="font-bold text-[#0f5d44]">{item.kriteria.kriteriaId}</span> —{" "}
                  {item.kriteria.nama}
                </th>
                <td className="px-2 py-1.5 text-right tabular-nums">
                  {formatInteger(item.stats.kebutuhan)}
                </td>
                <td className="px-2 py-1.5 text-right font-semibold text-[#065f46] tabular-nums">
                  {formatInteger(item.stats.disetujui)}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">
                  {formatInteger(item.stats.menunggu)}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">
                  {formatInteger(item.stats.revisi)}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">
                  {formatInteger(item.stats.belum)}
                </td>
                <td className="px-2.5 py-1.5 text-right font-bold tabular-nums">
                  {item.stats.progresPersetujuan}%
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-[#0b4f3a] bg-[#f1f5f9] font-bold text-[#0f172a]">
              <th scope="row" className="px-2.5 py-2">
                {STRINGS_ID.rekapPage.printTotalPrefix} ({activeProdi.nama})
              </th>
              <td className="px-2 py-2 text-right tabular-nums">
                {formatInteger(stats.kebutuhan)}
              </td>
              <td className="px-2 py-2 text-right tabular-nums">
                {formatInteger(stats.disetujui)}
              </td>
              <td className="px-2 py-2 text-right tabular-nums">{formatInteger(stats.menunggu)}</td>
              <td className="px-2 py-2 text-right tabular-nums">{formatInteger(stats.revisi)}</td>
              <td className="px-2 py-2 text-right tabular-nums">{formatInteger(stats.belum)}</td>
              <td className="px-2.5 py-2 text-right tabular-nums">{stats.progresPersetujuan}%</td>
            </tr>
          </tfoot>
        </table>
      </section>
    </article>
  );
}
