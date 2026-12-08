import { describe, expect, it } from "vitest";
import {
  STATUS_COLOR_TOKENS,
  compositeOver,
  contrastRatio,
  parseHexColor,
} from "./contrast-helpers";
import { DOC_STATUSES } from "@/lib/domain/types";

const WCAG_AA_NORMAL_TEXT_MIN = 4.5;

describe("Verifikasi kontras warna WCAG AA (DESIGN_SYSTEM.md §1 & §9)", () => {
  it("memastikan seluruh pill status pada mode terang memiliki rasio kontras >= 4,5:1", () => {
    for (const status of DOC_STATUSES) {
      const token = STATUS_COLOR_TOKENS[status];
      const fg = parseHexColor(token.lightFgHex);
      const bg = parseHexColor(token.lightBgHex);
      const ratio = contrastRatio(fg, bg);

      expect(ratio, `Kontras mode terang untuk ${status}`).toBeGreaterThanOrEqual(
        WCAG_AA_NORMAL_TEXT_MIN,
      );
    }
  });

  it("memastikan seluruh pill status pada mode gelap memiliki rasio kontras >= 4,5:1 di atas surface dan bg", () => {
    const darkSurface = parseHexColor("#12201C");
    const darkBg = parseHexColor("#0B1412");

    for (const status of DOC_STATUSES) {
      const token = STATUS_COLOR_TOKENS[status];
      const dot = parseHexColor(token.dotHex);
      const fg = parseHexColor(token.darkFgHex);

      const compositedOnSurface = compositeOver(dot, token.darkAlpha, darkSurface);
      const compositedOnBg = compositeOver(dot, token.darkAlpha, darkBg);

      expect(
        contrastRatio(fg, compositedOnSurface),
        `Kontras mode gelap (surface) untuk ${status}`,
      ).toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT_MIN);

      expect(
        contrastRatio(fg, compositedOnBg),
        `Kontras mode gelap (bg) untuk ${status}`,
      ).toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT_MIN);
    }
  });

  it("memastikan teks utama, teks sekunder, dan badge emas memenuhi kontras WCAG AA", () => {
    // Light mode text
    expect(
      contrastRatio(parseHexColor("#0F172A"), parseHexColor("#F8FAFC")),
    ).toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT_MIN);
    expect(
      contrastRatio(parseHexColor("#475569"), parseHexColor("#FFFFFF")),
    ).toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT_MIN);
    expect(
      contrastRatio(parseHexColor("#475569"), parseHexColor("#F8FAFC")),
    ).toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT_MIN);

    // Dark mode text
    expect(
      contrastRatio(parseHexColor("#E6F2EE"), parseHexColor("#0B1412")),
    ).toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT_MIN);
    expect(
      contrastRatio(parseHexColor("#9FB5AD"), parseHexColor("#12201C")),
    ).toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT_MIN);

    // Gold role badge (#0F172A di atas #EAB308)
    expect(
      contrastRatio(parseHexColor("#0F172A"), parseHexColor("#EAB308")),
    ).toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT_MIN);

    // Token semantik teks/tautan hijau (--brand-fg) pada mode terang & mode gelap
    expect(
      contrastRatio(parseHexColor("#0F5D44"), parseHexColor("#FFFFFF")),
    ).toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT_MIN);
    expect(
      contrastRatio(parseHexColor("#0F5D44"), parseHexColor("#DCF5EA")),
    ).toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT_MIN);
    expect(
      contrastRatio(parseHexColor("#6EE7B7"), parseHexColor("#12201C")),
    ).toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT_MIN);
    expect(
      contrastRatio(parseHexColor("#6EE7B7"), parseHexColor("#16372D")),
    ).toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT_MIN);
  });
});
