"use client";

import { useRouter } from "next/navigation";
import { CriteriaCard } from "@/features/dashboard/components/CriteriaCard";
import type { CriterionStats } from "@/lib/domain/types";

export interface CriteriaGridProps {
  prodiId?: string;
  criteriaStats: CriterionStats[];
}

/**
 * Grid 3x3 (desktop) / 2 kolom (tablet) / 1 kolom (mobile) untuk K1 -> K9.
 * Mengklik kartu kriteria akan langsung menuju /dokumen?prodiId=...&kriteria=Kx.
 */
export function CriteriaGrid({ prodiId, criteriaStats }: CriteriaGridProps) {
  const router = useRouter();

  const handleCardSelect = (kriteriaId: string) => {
    const params = new URLSearchParams();
    if (prodiId) {
      params.set("prodiId", prodiId);
    }
    params.set("kriteria", kriteriaId);
    router.push(`/dokumen?${params.toString()}`);
  };

  return (
    <div className="flex flex-col gap-5">
      <div role="list" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {criteriaStats.map((item) => (
          <div key={item.kriteria.kriteriaId} role="listitem" className="flex">
            <CriteriaCard item={item} onSelect={handleCardSelect} />
          </div>
        ))}
      </div>
    </div>
  );
}
