import { expect, test, type Locator, type Page } from "@playwright/test";
import { contrastRatio, type RgbColor } from "../unit/contrast-helpers";

const WCAG_AA_NORMAL_TEXT_MIN = 4.5;
const LIGHT_BG = "rgb(248, 250, 252)";
const DARK_BG = "rgb(11, 20, 18)";

/** Membaca warna teks, garis tepi, dan latar efektif sebagaimana dirender peramban. */
function readColors(target: Locator) {
  return target.evaluate((element) => {
    const context = document.createElement("canvas").getContext("2d", {
      willReadFrequently: true,
    })!;
    const paint = (layers: string[]): { r: number; g: number; b: number } => {
      context.clearRect(0, 0, 1, 1);
      for (const layer of layers) {
        context.fillStyle = layer;
        context.fillRect(0, 0, 1, 1);
      }
      const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
      return { r, g, b };
    };
    const backgrounds: string[] = [];
    for (let node: Element | null = element; node; node = node.parentElement) {
      backgrounds.unshift(getComputedStyle(node).backgroundColor);
    }
    const style = getComputedStyle(element);
    return {
      text: paint([...backgrounds, style.color]),
      border: paint([...backgrounds, style.borderTopColor]),
      background: paint(backgrounds),
    };
  });
}

const themes: Array<{
  name: string;
  bodyBackground: string;
  apply: (page: Page) => Promise<void>;
}> = [
  {
    name: "terang dari perangkat",
    bodyBackground: LIGHT_BG,
    apply: (page) => page.emulateMedia({ colorScheme: "light" }),
  },
  {
    name: "gelap dari perangkat",
    bodyBackground: DARK_BG,
    apply: (page) => page.emulateMedia({ colorScheme: "dark" }),
  },
  {
    name: "gelap dari tombol",
    bodyBackground: DARK_BG,
    apply: async (page) => {
      await page.emulateMedia({ colorScheme: "light" });
      await page.getByRole("button", { name: /gelap/i }).filter({ visible: true }).click();
    },
  },
  {
    name: "terang dari tombol",
    bodyBackground: LIGHT_BG,
    apply: async (page) => {
      await page.emulateMedia({ colorScheme: "dark" });
      await page
        .getByRole("button", { name: /terang/i })
        .filter({ visible: true })
        .click();
    },
  },
];

for (const theme of themes) {
  test(`teks hijau Rekap terbaca: ${theme.name}`, async ({ page }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    await page.request.post("/api/demo-role", {
      data: { role: "DEKAN", resetSeed: true, seedMode: "demo" },
    });
    await page.goto("/rekap");
    await expect(page.getByTestId("rekap-progress-pct")).toBeVisible();
    await theme.apply(page);
    await expect(page.locator("body")).toHaveCSS("background-color", theme.bodyBackground);
    // Transisi warna tombol harus selesai sebelum warnanya diukur.
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))),
    );

    const firstRow = page.getByTestId("rekap-criteria-table").locator("tbody tr").first();
    const exportButton = page.getByTestId("export-report-btn");
    const targets: Record<string, Locator> = {
      "persentase progres": page.getByTestId("rekap-progress-pct"),
      "tombol unduh": exportButton,
      "kode kriteria": firstRow.locator("th span"),
      "jumlah disetujui": firstRow.locator("td").nth(1),
    };
    const expectReadable = (label: string, foreground: RgbColor, background: RgbColor) =>
      expect
        .soft(contrastRatio(foreground, background), label)
        .toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT_MIN);
    for (const [label, target] of Object.entries(targets)) {
      const colors = await readColors(target);
      expectReadable(label, colors.text, colors.background);
    }
    const button = await readColors(exportButton);
    expectReadable("garis tepi tombol unduh", button.border, button.background);

    await page.screenshot({ path: testInfo.outputPath("rekap.png"), fullPage: true });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });
}
