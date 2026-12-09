import { describe, expect, it } from "vitest";
import { buildPrintDonutArcs } from "@/features/reporting/components/RekapPrintSheet";
import type { Stats } from "@/lib/domain/types";

function makeStats(overrides: Partial<Stats>): Stats {
  return {
    kebutuhan: 0,
    terunggah: 0,
    disetujui: 0,
    menunggu: 0,
    revisi: 0,
    belum: 0,
    progresUnggah: 0,
    progresPersetujuan: 0,
    persenDisetujui: 0,
    persenMenunggu: 0,
    persenRevisi: 0,
    persenBelum: 0,
    ...overrides,
  };
}

describe("buildPrintDonutArcs", () => {
  it("mengembalikan array kosong jika kebutuhan dokumen adalah 0 atau radius <= 0", () => {
    expect(buildPrintDonutArcs(makeStats({ kebutuhan: 0 }), 50)).toEqual([]);
    expect(buildPrintDonutArcs(makeStats({ kebutuhan: 10, disetujui: 10 }), 0)).toEqual([]);
  });

  it("menghasilkan 4 segmen berwarna dengan offset berurutan untuk distribusi 155/30/10/55", () => {
    const stats = makeStats({
      kebutuhan: 250,
      terunggah: 195,
      disetujui: 155,
      menunggu: 30,
      revisi: 10,
      belum: 55,
      progresUnggah: 78,
      progresPersetujuan: 62,
      persenDisetujui: 62,
      persenMenunggu: 12,
      persenRevisi: 4,
      persenBelum: 22,
    });

    const arcs = buildPrintDonutArcs(stats, 50);
    expect(arcs).toHaveLength(4);
    expect(arcs.map((a) => a.color)).toEqual(["#10b981", "#f59e0b", "#ef4444", "#94a3b8"]);
    expect(arcs[0]?.dashOffset).toBe(0);

    for (let i = 0; i < arcs.length; i += 1) {
      const [dashLenStr, circStr] = arcs[i]!.dashArray.split(" ");
      expect(Number(dashLenStr)).toBeGreaterThan(0);
      expect(Number(circStr)).toBeCloseTo(2 * Math.PI * 50, 1);
      if (i > 0) {
        expect(arcs[i]!.dashOffset).toBeLessThan(arcs[i - 1]!.dashOffset);
      }
    }
  });

  it("menutup lingkaran penuh tanpa celah bila hanya ada 1 status aktif (100%)", () => {
    const radius = 50;
    const circumference = 2 * Math.PI * radius;
    const stats = makeStats({
      kebutuhan: 20,
      terunggah: 20,
      disetujui: 20,
      progresUnggah: 100,
      progresPersetujuan: 100,
      persenDisetujui: 100,
    });

    const arcs = buildPrintDonutArcs(stats, radius);
    expect(arcs).toHaveLength(1);
    expect(arcs[0]?.status).toBe("DISETUJUI");
    expect(arcs[0]?.dashOffset).toBe(0);
    const [dashLenStr, circStr] = arcs[0]!.dashArray.split(" ");
    expect(Number(dashLenStr)).toBeCloseTo(circumference, 2);
    expect(Number(circStr)).toBeCloseTo(circumference, 2);
  });
});
