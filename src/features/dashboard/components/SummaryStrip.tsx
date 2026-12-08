"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CircleCheck,
  Clock,
  CloudUpload,
  FileX,
  Layers,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Card } from "@/components/ui/Card";
import { ProgressBar } from "@/components/ui/ProgressBar";
import type { Stats } from "@/lib/domain/types";
import { formatInteger } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

export interface SummaryStripProps {
  stats: Stats;
  prodiId?: string;
}

function buildDocumentsHref(prodiId?: string, status?: string): string {
  const params = new URLSearchParams();
  if (prodiId) {
    params.set("prodiId", prodiId);
  }
  if (status) {
    params.set("status", status);
  }
  const qs = params.toString();
  return qs ? `/dokumen?${qs}` : "/dokumen";
}

interface AnimatedMetricValueProps {
  value: number;
}

function AnimatedMetricValue({ value }: AnimatedMetricValueProps) {
  const prefersReducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(value);

  useEffect(() => {
    if (prefersReducedMotion) {
      return;
    }

    const durationMs = 520;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Kurva ease-out kubik halus dengan durasi maksimal 800 ms
      const eased = 1 - (1 - progress) ** 3;
      setDisplayValue(Math.round(value * eased));

      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        setDisplayValue(value);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [value, prefersReducedMotion]);

  return <>{formatInteger(prefersReducedMotion ? value : displayValue)}</>;
}

interface MetricItemConfig {
  key: string;
  value: number;
  href: string;
  line1: string;
  line2?: string;
  icon: LucideIcon;
  iconBoxClass: string;
}

/**
 * Strip ringkasan statistik akreditasi (6 metrik angka dan 2 bilah progres).
 * Seluruh angka berasal dari hasil perhitungan stats.ts.
 */
export function SummaryStrip({ stats, prodiId }: SummaryStripProps) {
  const prefersReducedMotion = useReducedMotion();

  const metrics: MetricItemConfig[] = [
    {
      key: "kebutuhan",
      value: stats.kebutuhan,
      href: buildDocumentsHref(prodiId),
      line1: STRINGS_ID.summaryStrip.kebutuhanLine1,
      line2: STRINGS_ID.summaryStrip.kebutuhanLine2,
      icon: Layers,
      iconBoxClass: "bg-[var(--brand-100)] text-[var(--brand-900)]",
    },
    {
      key: "terunggah",
      value: stats.terunggah,
      href: buildDocumentsHref(prodiId),
      line1: STRINGS_ID.summaryStrip.terunggahLine1,
      line2: STRINGS_ID.summaryStrip.terunggahLine2,
      icon: CloudUpload,
      iconBoxClass: "bg-[var(--brand-100)] text-[var(--brand-700)]",
    },
    {
      key: "disetujui",
      value: stats.disetujui,
      href: buildDocumentsHref(prodiId, "DISETUJUI"),
      line1: STRINGS_ID.summaryStrip.disetujuiLine1,
      line2: STRINGS_ID.summaryStrip.disetujuiLine2,
      icon: CircleCheck,
      iconBoxClass: "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]",
    },
    {
      key: "menunggu",
      value: stats.menunggu,
      href: buildDocumentsHref(prodiId, "MENUNGGU_VERIFIKASI"),
      line1: STRINGS_ID.summaryStrip.menungguLine1,
      icon: Clock,
      iconBoxClass: "bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]",
    },
    {
      key: "revisi",
      value: stats.revisi,
      href: buildDocumentsHref(prodiId, "PERLU_REVISI"),
      line1: STRINGS_ID.summaryStrip.revisiLine1,
      icon: TriangleAlert,
      iconBoxClass: "bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]",
    },
    {
      key: "belum",
      value: stats.belum,
      href: buildDocumentsHref(prodiId, "BELUM_DIUNGGAH"),
      line1: STRINGS_ID.summaryStrip.belumLine1,
      icon: FileX,
      iconBoxClass: "bg-[var(--status-unuploaded-bg)] text-[var(--status-unuploaded-fg)]",
    },
  ];

  const uploadFraction = `${formatInteger(stats.terunggah)} / ${formatInteger(stats.kebutuhan)}`;
  const approveFraction = `${formatInteger(stats.disetujui)} / ${formatInteger(stats.kebutuhan)}`;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
    >
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          {/* Enam metrik utama */}
          <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {metrics.map((metric) => {
              const Icon = metric.icon;
              return (
                <Link
                  key={metric.key}
                  href={metric.href}
                  data-metric={metric.key}
                  className="flex min-w-0 items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <div
                    aria-hidden="true"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${metric.iconBoxClass}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p
                      data-metric-value={metric.value}
                      className="tabular-nums text-xl font-bold leading-none text-[var(--text)]"
                    >
                      <AnimatedMetricValue value={metric.value} />
                    </p>
                    <p className="mt-1 text-[11px] font-medium leading-tight text-[var(--text-muted)]">
                      {metric.line1}
                      {metric.line2 ? (
                        <>
                          <br />
                          <span>{metric.line2}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Dua bilah progres di sisi kanan */}
          <div className="flex flex-col gap-2.5 border-t border-[var(--border)] pt-3 xl:w-64 xl:shrink-0 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-5">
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
        </div>
      </Card>
    </motion.div>
  );
}
