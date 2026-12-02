"use client";

import { useId, useState, type CSSProperties, type PointerEvent } from "react";
import {
  BookOpen,
  ChevronRight,
  Database,
  FlaskConical,
  HandHeart,
  Network,
  Target,
  Trophy,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useReducedMotion } from "motion/react";
import { StatusDot } from "@/components/ui/StatusDot";
import type { CriteriaIconName, CriterionStats } from "@/lib/domain/types";
import { formatInteger, formatPercent } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";

const MAX_TILT_DEG = 4; // Batas kemiringan maksimal +-4 derajat agar tetap nyaman dibaca

export const CRITERIA_ICON_MAP: Record<CriteriaIconName, LucideIcon> = {
  target: Target,
  network: Network,
  users: Users,
  "user-check": UserCheck,
  database: Database,
  "book-open": BookOpen,
  "flask-conical": FlaskConical,
  "hand-heart": HandHeart,
  trophy: Trophy,
};

export interface CriteriaCardProps {
  item: CriterionStats;
  selected?: boolean;
  onSelect: (kriteriaId: string) => void;
}

/**
 * Kartu ringkasan per Kriteria Akreditasi (K1 s.d. K9) dengan efek interaksi halus:
 * 1. Ikon dalam kotak --brand-100 di kiri
 * 2. Badge kode hijau tua berteks putih (K1) + nama kriteria + chevron > di kanan atas
 * 3. Baris angka: Kebutuhan, Terunggah, Disetujui
 * 4. Dua bilah tipis bertumpuk (hijau Unggah di atas, emas Setuju di bawah) + "80% | 64%"
 * 5. Baris titik status (Disetujui, Menunggu, Revisi, Belum) dengan tooltip
 * 6. Efek tilt 3D halus saat kursor mouse bergerak (nonaktif pada sentuhan dan reduced-motion)
 */
export function CriteriaCard({ item, selected = false, onSelect }: CriteriaCardProps) {
  const { kriteria, stats } = item;
  const Icon = CRITERIA_ICON_MAP[kriteria.ikon];
  const uploadLabelId = useId();
  const approveLabelId = useId();
  const prefersReducedMotion = useReducedMotion();

  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, active: false });

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    // Tilt 3D hanya aktif untuk pointer mouse dan saat reduced-motion tidak aktif
    if (event.pointerType !== "mouse" || prefersReducedMotion) {
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const offsetX = (event.clientX - rect.left) / rect.width - 0.5;
    const offsetY = (event.clientY - rect.top) / rect.height - 0.5;

    setTilt({
      rotateX: Number((-offsetY * MAX_TILT_DEG * 2).toFixed(2)),
      rotateY: Number((offsetX * MAX_TILT_DEG * 2).toFixed(2)),
      active: true,
    });
  };

  const handlePointerLeave = () => {
    if (tilt.active) {
      setTilt({ rotateX: 0, rotateY: 0, active: false });
    }
  };

  const cardStyle: CSSProperties = tilt.active
    ? {
        transform: `perspective(900px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) translateY(-2px)`,
        transition: "transform 160ms ease-out, box-shadow 160ms ease-out",
      }
    : {
        transform: "perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px)",
        transition: "transform 180ms ease-out, box-shadow 180ms ease-out",
      };

  const uploadFillStyle: CSSProperties = {
    "--progress-bar-fill": "var(--progress-upload-fill)",
  } as CSSProperties;

  const approveFillStyle: CSSProperties = {
    "--progress-bar-fill": "var(--progress-approve-fill)",
  } as CSSProperties;

  return (
    <button
      type="button"
      onClick={() => onSelect(kriteria.kriteriaId)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      data-kriteria-id={kriteria.kriteriaId}
      data-tilt-active={tilt.active ? "true" : "false"}
      aria-pressed={selected}
      style={cardStyle}
      className={`group flex w-full cursor-pointer flex-col justify-between gap-3 rounded-xl border bg-[var(--surface)] p-4 text-left shadow-sm hover:shadow-md ${
        selected
          ? "border-[var(--brand-700)] ring-2 ring-[var(--brand-700)]/25"
          : "border-[var(--border)] hover:border-[var(--brand-700)]/60"
      }`}
    >
      {/* Bagian atas: Ikon kriteria, Kode + Nama, dan Chevron */}
      <div className="flex items-start gap-3">
        <div
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-100)] text-[var(--brand-700)]"
        >
          <Icon className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="inline-flex shrink-0 items-center justify-center rounded-md bg-[var(--brand-900)] px-2 py-0.5 text-xs font-bold text-white">
                {kriteria.kriteriaId}
              </span>
              <h3 className="text-sm font-semibold leading-snug text-[var(--text)]">
                {kriteria.nama}
              </h3>
            </div>
            <ChevronRight
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--brand-700)]"
            />
          </div>

          {/* Baris angka: Kebutuhan | Terunggah | Disetujui */}
          <p className="tabular-nums mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
            <span>
              {STRINGS_ID.criteriaCard.kebutuhanPrefix}{" "}
              <strong className="font-semibold text-[var(--text)]">
                {formatInteger(stats.kebutuhan)}
              </strong>
            </span>
            <span aria-hidden="true" className="text-[var(--border)]">
              |
            </span>
            <span>
              {STRINGS_ID.criteriaCard.terunggahPrefix}{" "}
              <strong className="font-semibold text-[var(--text)]">
                {formatInteger(stats.terunggah)}
              </strong>
            </span>
            <span aria-hidden="true" className="text-[var(--border)]">
              |
            </span>
            <span>
              {STRINGS_ID.criteriaCard.disetujuiPrefix}{" "}
              <strong className="font-semibold text-[var(--text)]">
                {formatInteger(stats.disetujui)}
              </strong>
            </span>
          </p>
        </div>
      </div>

      {/* Dua bar tipis bertumpuk (Unggah di atas, Setuju di bawah) + "80% | 64%" di kanan */}
      <div className="flex items-center gap-3 pl-14">
        <div className="flex flex-1 flex-col gap-1">
          <span id={uploadLabelId} className="visually-hidden">
            {STRINGS_ID.progress.upload} {kriteria.kriteriaId}
          </span>
          <progress
            aria-labelledby={uploadLabelId}
            max={100}
            value={stats.progresUnggah}
            style={uploadFillStyle}
            className="simdak-progress h-1.5 w-full"
          />

          <span id={approveLabelId} className="visually-hidden">
            {STRINGS_ID.progress.approve} {kriteria.kriteriaId}
          </span>
          <progress
            aria-labelledby={approveLabelId}
            max={100}
            value={stats.progresPersetujuan}
            style={approveFillStyle}
            className="simdak-progress h-1.5 w-full"
          />
        </div>

        <div className="tabular-nums shrink-0 text-xs font-bold">
          <span className="visually-hidden">{STRINGS_ID.progress.upload}: </span>
          <span className="text-[var(--text)]">{formatPercent(stats.progresUnggah)}</span>
          <span aria-hidden="true" className="mx-1 font-normal text-[var(--text-muted)]">
            |
          </span>
          <span className="visually-hidden">{STRINGS_ID.progress.approve}: </span>
          <span className="text-[var(--accent-600)]">
            {formatPercent(stats.progresPersetujuan)}
          </span>
        </div>
      </div>

      {/* Baris 4 titik status: Disetujui, Menunggu, Revisi, Belum */}
      <div className="flex flex-wrap items-center gap-3.5 pl-14">
        <StatusDot status="DISETUJUI" count={stats.disetujui} />
        <StatusDot status="MENUNGGU_VERIFIKASI" count={stats.menunggu} />
        <StatusDot status="PERLU_REVISI" count={stats.revisi} />
        <StatusDot status="BELUM_DIUNGGAH" count={stats.belum} />
      </div>
    </button>
  );
}
