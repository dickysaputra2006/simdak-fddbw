"use client";

import { useState, type PointerEvent } from "react";
import { CodeXml, Monitor } from "lucide-react";
import { HeroPavilion3D } from "@/features/dashboard/components/three/HeroPavilion3D";
import type { Instrumen, Prodi } from "@/lib/domain/types";
import { formatInteger } from "@/lib/format";
import { STRINGS_ID } from "@/lib/strings.id";
import { createHeroPointerStore } from "@/lib/three-support";

export interface HeroProdiProps {
  prodi: Prodi;
  instrumen: Instrumen;
}

/**
 * Spanduk utama Program Studi berisi ringkasan capaian dan visualisasi kanvas:
 * - Kiri: kotak putih membulat berisi ikon monitor < />, label Program Studi, nama Prodi,
 *   dan dua baris info dari entitas Instrumen.
 * - Kanan: kanvas 3D prosedural dengan efek parallax kursor (+-6 derajat) dan fallback SVG.
 */
export function HeroProdi({ prodi, instrumen }: HeroProdiProps) {
  const [pointerStore] = useState(createHeroPointerStore);

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch") {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const normX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const normY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    pointerStore.set(Math.max(-1, Math.min(1, normX)), Math.max(-1, Math.min(1, normY)));
  };

  const handlePointerLeave = () => {
    pointerStore.set(0, 0);
  };

  return (
    <section
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ backgroundImage: "linear-gradient(110deg, #0b4f3a 0%, #146c4e 100%)" }}
      className="relative min-h-[112px] overflow-hidden rounded-xl px-5 py-4 text-white shadow-sm sm:px-6 sm:py-5"
    >
      <HeroPavilion3D pointerStore={pointerStore} />

      <div className="relative z-10 flex items-center gap-4 pr-0 md:pr-56 lg:pr-72">
        <div
          aria-hidden="true"
          className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white text-[var(--brand-900)] shadow-xs"
        >
          <Monitor className="h-8 w-8 stroke-[1.75]" />
          <CodeXml className="absolute -mt-1 h-3.5 w-3.5 stroke-[2.25]" />
        </div>

        <div className="min-w-0">
          <p className="text-xs font-medium text-white/85">
            {STRINGS_ID.shellPages.prodiLabel} · {STRINGS_ID.shellPages.prodiCodePrefix}{" "}
            {prodi.kodeProdi}
          </p>
          <h1 className="text-xl font-bold leading-snug tracking-tight text-white sm:text-[28px]">
            {prodi.nama}
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-white/90">
            {STRINGS_ID.shellPages.instrumentPrefix} {instrumen.nama}
          </p>
          <p className="mt-0.5 text-xs text-white/90">
            {STRINGS_ID.shellPages.versionPrefix} {instrumen.versi} &nbsp;|&nbsp;{" "}
            {STRINGS_ID.shellPages.criteriaCountPrefix}{" "}
            <span className="tabular-nums font-semibold">
              {formatInteger(instrumen.jumlahKriteria)}
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}
