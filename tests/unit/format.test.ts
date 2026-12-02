import { describe, expect, it } from "vitest";
import { formatDateTimeWib, formatFileSize, formatInteger, formatPercent } from "@/lib/format";

describe("Pemformatan lokal Indonesia (src/lib/format.ts)", () => {
  it("memformat bilangan bulat dengan pemisah ribuan titik", () => {
    expect(formatInteger(250)).toBe("250");
    expect(formatInteger(1250)).toBe("1.250");
  });

  it("memformat persentase bulat tanpa spasi sebelum tanda persen", () => {
    expect(formatPercent(62)).toBe("62%");
    expect(formatPercent(77.6)).toBe("78%");
    expect(formatPercent(Number.NaN)).toBe("0%");
  });

  it("memformat ukuran berkas dengan koma desimal Indonesia", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1536)).toBe("1,5 KB");
    expect(formatFileSize(Math.round(2.8 * 1024 * 1024))).toBe("2,8 MB");
  });

  it("memformat waktu ISO UTC ke zona Asia/Jakarta (WIB) sesuai mockup DOC-TI-003", () => {
    // 03:15 UTC = 10:15 WIB (UTC+7)
    expect(formatDateTimeWib("2026-11-03T03:15:00.000Z")).toBe("3 Nov 2026, 10.15 WIB");
  });
});
