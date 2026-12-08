"use client";

import { useRouter } from "next/navigation";
import { CriteriaCard } from "@/features/dashboard/components/CriteriaCard";
import type { CriterionStats, Doc, Subkriteria } from "@/lib/domain/types";

export interface CriteriaGridProps {
  prodiId?: string;
  criteriaStats: CriterionStats[];
  subcriteria?: Subkriteria[];
  documents?: Doc[];
  selectedKriteriaId?: string | null;
  onSelectKriteria?: (kriteriaId: string | null) => void;
}

/**
 * Grid 3x3 (desktop) / 2 kolom (tablet) / 1 kolom (mobile) untuk K1 -> K9.
 * Mengklik kartu kriteria akan langsung menuju /dokumen?prodiId=...&kriteria=Kx.
 */
export function CriteriaGrid({ prodiId, criteriaStats, selectedKriteriaId }: CriteriaGridProps) {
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
      <div
        role="list"
        className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
      >
        {criteriaStats.map((item) => (
          <div key={item.kriteria.kriteriaId} role="listitem">
            <CriteriaCard
              item={item}
              selected={
                selectedKriteriaId?.toUpperCase() === item.kriteria.kriteriaId.toUpperCase()
              }
              onSelect={handleCardSelect}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
