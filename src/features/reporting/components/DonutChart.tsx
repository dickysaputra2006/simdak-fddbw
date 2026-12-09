"use client";

import { useId } from "react";
import { Cell, Pie, PieChart, Tooltip } from "recharts";
import type { DocStatus, Stats } from "@/lib/domain/types";
import { formatInteger } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface DonutSegmentItem {
  status: DocStatus;
  label: string;
  count: number;
  percentage: number;
  color: string;
}

export interface DonutChartProps {
  stats: Stats;
  selectedStatus: DocStatus | null;
  onSelectStatus: (status: DocStatus | null) => void;
}

export function buildDonutSegments(stats: Stats): DonutSegmentItem[] {
  return [
    {
      status: "DISETUJUI",
      label: STRINGS_ID.rekapPage.legendApproved,
      count: stats.disetujui,
      percentage: stats.persenDisetujui,
      color: "#10b981",
    },
    {
      status: "MENUNGGU_VERIFIKASI",
      label: STRINGS_ID.rekapPage.legendPending,
      count: stats.menunggu,
      percentage: stats.persenMenunggu,
      color: "#f59e0b",
    },
    {
      status: "PERLU_REVISI",
      label: STRINGS_ID.rekapPage.legendRevision,
      count: stats.revisi,
      percentage: stats.persenRevisi,
      color: "#ef4444",
    },
    {
      status: "BELUM_DIUNGGAH",
      label: STRINGS_ID.rekapPage.legendUnuploaded,
      count: stats.belum,
      percentage: stats.persenBelum,
      color: "#94a3b8",
    },
  ];
}

export function DonutChart({ stats, selectedStatus, onSelectStatus }: DonutChartProps) {
  const srTableId = useId();
  const segments = buildDonutSegments(stats);
  const isZeroDocs = stats.kebutuhan === 0;
  const chartData = isZeroDocs
    ? [{ label: STRINGS_ID.rekapPage.legendUnuploaded, count: 1, empty: true }]
    : segments.map((s) => ({ ...s, empty: false }));

  const handleToggle = (status: DocStatus) => {
    onSelectStatus(selectedStatus === status ? null : status);
  };

  return (
    <div
      className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between"
      data-testid="rekap-donut-container"
    >
      {/* Interactive Recharts Donut Chart */}
      <div className="relative flex h-[160px] w-[160px] shrink-0 items-center justify-center">
        <PieChart width={160} height={160} aria-describedby={srTableId}>
          <Pie
            data={chartData}
            dataKey="count"
            nameKey="label"
            cx="50%"
            cy="50%"
            innerRadius={48}
            outerRadius={72}
            paddingAngle={isZeroDocs ? 0 : 2}
            stroke="var(--surface)"
            strokeWidth={2}
            isAnimationActive={false}
            onClick={(_, index) => {
              if (isZeroDocs) {
                return;
              }
              const seg = segments[index];
              if (seg) {
                handleToggle(seg.status);
              }
            }}
          >
            {isZeroDocs ? (
              <Cell fill="var(--border)" />
            ) : (
              segments.map((entry) => {
                const isSelected = selectedStatus === entry.status;
                const isDimmed = selectedStatus !== null && !isSelected;
                return (
                  <Cell
                    key={entry.status}
                    fill={entry.color}
                    opacity={isDimmed ? 0.35 : 1}
                    style={{ cursor: "pointer" }}
                  />
                );
              })
            )}
          </Pie>
          {!isZeroDocs ? (
            <Tooltip
              formatter={(value, name) => [`${String(value)} dokumen`, String(name)]}
              contentStyle={{
                borderRadius: "8px",
                border: "1px solid var(--border)",
                backgroundColor: "var(--surface)",
                color: "var(--text)",
                fontSize: "12px",
              }}
            />
          ) : null}
        </PieChart>

        {/* Center Text: 250 / Dokumen */}
        <div
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center"
          data-testid="donut-center-summary"
        >
          <span className="text-2xl font-bold tabular-nums text-[var(--text)]">
            {formatInteger(stats.kebutuhan)}
          </span>
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {STRINGS_ID.rekapPage.donutCenterSubtitle}
          </span>
        </div>
      </div>

      {/* Legenda interaktif status dokumen di sisi kanan */}
      <div className="min-w-0 w-full flex-1 space-y-2" data-testid="rekap-donut-legend">
        {segments.map((seg) => {
          const isSelected = selectedStatus === seg.status;
          return (
            <button
              key={seg.status}
              type="button"
              onClick={() => handleToggle(seg.status)}
              aria-pressed={isSelected}
              data-testid={`legend-item-${seg.status}`}
              className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs whitespace-nowrap transition-colors ${
                isSelected
                  ? "border-[var(--brand-700)] bg-[var(--brand-100)]/60 font-bold text-[var(--text)]"
                  : "border-transparent bg-[var(--surface-subtle)]/60 font-medium text-[var(--text)] hover:border-[var(--border)]"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.color }}
                  aria-hidden="true"
                />
                <span>{seg.label}</span>
              </span>
              <span className="font-bold tabular-nums text-[var(--text)]">
                {formatInteger(seg.count)} ({seg.percentage}%)
              </span>
            </button>
          );
        })}
      </div>

      {/* Tabel alternatif untuk pembaca layar (aksesibilitas) */}
      <div className="visually-hidden">
        <table id={srTableId}>
          <caption>{STRINGS_ID.rekapPage.srTableCaption}</caption>
          <thead>
            <tr>
              <th scope="col">{STRINGS_ID.documentTable.colStatus}</th>
              <th scope="col">{STRINGS_ID.shellPages.tableColRequired}</th>
              <th scope="col">{STRINGS_ID.shellPages.tableColApprovePct}</th>
            </tr>
          </thead>
          <tbody>
            {segments.map((seg) => (
              <tr key={seg.status}>
                <th scope="row">{seg.label}</th>
                <td>{seg.count}</td>
                <td>{seg.percentage}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
