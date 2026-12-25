import path from "node:path";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR =
  "C:/Users/dikyk/.gemini/antigravity/brain/5b1f2c3c-a921-4e07-9a7b-a91ca2a411a0/scratch/screenshots";

test.describe("Tahap 2 — Dashboard Prodi TI, Perhitungan Stats, dan 3D Halus (Light & Dark)", () => {
  test("menampilkan Dashboard Prodi TI dengan angka persis mockup, 3D/fallback SVG, dan tilt kartu tanpa galat konsol", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    const isMobile = testInfo.project.name.includes("mobile");

    // Pastikan state repositori mock berada pada kondisi seed awal & peran OPERATOR_PRODI
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true },
    });

    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.goto("/program-studi/TI");

    // Pastikan keempat pill status atau titik status tampil lengkap
    await expect(page.locator('[data-kriteria-id="K1"]')).toBeVisible();
    await expect(page.locator('[data-kriteria-id="K9"]')).toBeVisible();

    // Pastikan tidak ada overflow horizontal
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    // Pastikan warna latar mode terang sesuai token (#F8FAFC)
    const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(lightBg).toBe("rgb(248, 250, 252)");

    if (isMobile) {
      // Pada mobile (390x844): menu bawah telah dihapus; tombol menu hamburger tampil dan >= 44px
      await expect(page.getByRole("navigation", { name: "Menu bawah" })).toHaveCount(0);
      const mobileMenuBtn = page.getByRole("button", { name: "Buka menu navigasi" });
      await expect(mobileMenuBtn).toBeVisible();
      const mobileMenuBox = await mobileMenuBtn.boundingBox();
      expect(mobileMenuBox?.height ?? 0).toBeGreaterThanOrEqual(44);

      // Verifikasi tampilan Mobile Dashboard sesuai Mockup 09
      const mobileView = page.getByTestId("mobile-dashboard-view");
      await expect(mobileView).toBeVisible();
      await expect(mobileView.getByRole("heading", { name: "Dasbor" })).toBeVisible();
      await expect(mobileView.getByText("Program Studi Teknologi Informasi")).toBeVisible();

      // Pastikan di mobile memakai SVG statis dan tidak memuat kanvas WebGL
      await expect(mobileView.getByTestId("pavilion-svg-fallback")).toBeVisible();
      await expect(page.locator("canvas")).toHaveCount(0);

      // Verifikasi angka 2x2 kartu mobile sesuai SEED_DATA.md (250, 155 (62%), 30 (12%), 10 (4%))
      await expect(mobileView.getByText("250")).toBeVisible();
      await expect(mobileView.getByText("155")).toBeVisible();
      await expect(mobileView.getByText("(62%)")).toBeVisible();
      await expect(mobileView.getByText("30")).toBeVisible();
      await expect(mobileView.getByText("(12%)")).toBeVisible();
      await expect(mobileView.getByText("10")).toBeVisible();
      await expect(mobileView.getByText("(4%)")).toBeVisible();

      // Pastikan label kartu 2x2 dan sub-judul Topbar tampil utuh tanpa terpotong di 390x844 & 360x800
      for (const widthHeight of [
        { width: 390, height: 844 },
        { width: 360, height: 800 },
      ]) {
        await page.setViewportSize(widthHeight);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(overflow).toBe(false);

        for (const label of ["Kebutuhan", "Disetujui", "Menunggu", "Perlu Revisi"]) {
          const el = mobileView.getByText(label, { exact: true }).first();
          await expect(el).toBeVisible();
          const clipped = await el.evaluate((node) => node.scrollWidth > node.clientWidth + 1);
          expect(clipped).toBe(false);
        }

        const subtitleEl = page
          .locator("header")
          .getByText("Sistem Dokumen Akreditasi", { exact: true })
          .first();
        await expect(subtitleEl).toBeVisible();
        const subtitleClipped = await subtitleEl.evaluate(
          (node) => node.scrollWidth > node.clientWidth + 1,
        );
        expect(subtitleClipped).toBe(false);
      }
      await page.setViewportSize({ width: 390, height: 844 });

      // Pastikan tilt 3D tidak aktif pada sentuhan (pointerType: "touch")
      const k1Card = page.locator('[data-kriteria-id="K1"]');
      await k1Card.dispatchEvent("pointermove", {
        pointerType: "touch",
        clientX: 180,
        clientY: 500,
      });
      await expect(k1Card).toHaveAttribute("data-tilt-active", "false");
    } else {
      // Pada desktop (1280x720): Sidebar utama tampil
      await expect(page.getByRole("navigation", { name: "Menu utama" })).toBeVisible();

      // Verifikasi Hero Prodi TI & stabilitas WebGL saat kursor bergerak cepat di atas Hero
      const heroHeading = page.getByRole("heading", { name: "Teknologi Informasi" });
      await expect(heroHeading).toBeVisible();
      await expect(
        page.getByText("Instrumen: Instrumen Akreditasi Program Studi (IAPS) – LAM (Simulasi)"),
      ).toBeVisible();
      const heroBox = await heroHeading.locator("..").locator("..").locator("..").boundingBox();
      if (heroBox) {
        for (let step = 0; step < 30; step += 1) {
          const offsetX = (step / 29) * heroBox.width;
          const offsetY = ((step % 5) / 4) * heroBox.height;
          await page.mouse.move(heroBox.x + offsetX, heroBox.y + offsetY);
        }
        await page.mouse.move(10, 10);
      }
      await expect(page.locator("[data-hero-visual]").first()).toBeVisible();

      // Verifikasi Summary Strip (250 / 195 / 155 / 30 / 10 / 55, 78% dan 62%)
      await expect(page.locator('[data-metric="kebutuhan"] [data-metric-value="250"]')).toHaveText(
        "250",
      );
      await expect(page.locator('[data-metric="terunggah"] [data-metric-value="195"]')).toHaveText(
        "195",
      );
      await expect(page.locator('[data-metric="disetujui"] [data-metric-value="155"]')).toHaveText(
        "155",
      );
      await expect(page.locator('[data-metric="menunggu"] [data-metric-value="30"]')).toHaveText(
        "30",
      );
      await expect(page.locator('[data-metric="revisi"] [data-metric-value="10"]')).toHaveText(
        "10",
      );
      await expect(page.locator('[data-metric="belum"] [data-metric-value="55"]')).toHaveText("55");
      await expect(page.getByText("195 / 250")).toBeVisible();
      await expect(page.getByText("155 / 250")).toBeVisible();
      await expect(page.getByText("78%", { exact: true })).toBeVisible();
      await expect(page.getByText("62%", { exact: true })).toBeVisible();

      // Verifikasi kartu K1, K5, K9 sesuai SEED_DATA.md
      const k1Card = page.locator('[data-kriteria-id="K1"]');
      await expect(k1Card).toContainText("Visi, Misi, Tujuan, Strategi");
      await expect(k1Card).toContainText("80%");
      await expect(k1Card).toContainText("64%");

      const k5Card = page.locator('[data-kriteria-id="K5"]');
      await expect(k5Card).toContainText("Keuangan & Sarana Prasarana");
      await expect(k5Card).toContainText("80%");
      await expect(k5Card).toContainText("63%");

      const k9Card = page.locator('[data-kriteria-id="K9"]');
      await expect(k9Card).toContainText("Luaran & Capaian");
      await expect(k9Card).toContainText("72%");
      await expect(k9Card).toContainText("56%");

      // Verifikasi tilt 3D aktif saat pointer mouse bergerak di atas kartu kriteria
      const k1Box = await k1Card.boundingBox();
      expect(k1Box).not.toBeNull();
      if (k1Box) {
        await page.mouse.move(k1Box.x + k1Box.width * 0.75, k1Box.y + k1Box.height * 0.25);
        await expect(k1Card).toHaveAttribute("data-tilt-active", "true");
        await page.mouse.move(10, 10);
        await expect(k1Card).toHaveAttribute("data-tilt-active", "false");
      }

      // Klik kartu K1 untuk langsung membuka /dokumen?kriteria=K1 lalu kembali tepat ke kartu kriteria di beranda
      await k1Card.click();
      await page.waitForURL(
        (url) => url.pathname === "/dokumen" && url.searchParams.get("kriteria") === "K1",
      );
      await expect(page.getByTestId("document-filter-criterion")).toHaveValue("K1");
      await expect(page.getByTestId("doc-row-DOC-TI-004")).toBeVisible();

      await page.getByTestId("back-to-criteria-cards").click();
      await page.waitForURL(
        (url) => url.pathname === "/program-studi/TI" && url.hash === "#kriteria-akreditasi",
      );
      const criteriaSectionBox = await page.locator("#kriteria-akreditasi").boundingBox();
      expect(criteriaSectionBox).not.toBeNull();
      expect(criteriaSectionBox?.y ?? 999).toBeLessThan(260);

      await page.goto("/program-studi/TI");
      await expect(
        page.locator('[data-metric="kebutuhan"] [data-metric-value="250"]'),
      ).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));

      // Verifikasi anggaran performa navigasi (DOMContentLoaded tetap cepat saat 3D dimuat dinamis)
      const domContentLoadedMs = await page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0] as
          PerformanceNavigationTiming | undefined;
        return nav ? nav.domContentLoadedEventEnd - nav.startTime : 0;
      });
      expect(domContentLoadedMs).toBeLessThan(4000);
    }

    // Tangkapan layar Mode Terang Tahap 2
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `tahap2-${testInfo.project.name}-light.png`),
      fullPage: false,
    });

    // Uji pengalih tema ke Mode Gelap dan tunggu transisi warna kontrol selesai
    const darkModeButton = page.getByRole("button", { name: "Mode gelap" });
    await darkModeButton.click();
    await expect(darkModeButton).toHaveAttribute("aria-pressed", "true");
    await expect(darkModeButton).toHaveCSS("background-color", "rgb(234, 179, 8)");

    const searchTrigger = page
      .locator("button:visible", { hasText: "Cari dokumen, kriteria, atau kode..." })
      .first();
    await expect(searchTrigger).toHaveCSS(
      "background-color",
      isMobile ? "rgb(18, 32, 28)" : "rgb(11, 20, 18)",
    );

    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).toBe("rgb(11, 20, 18)");

    // Tangkapan layar Mode Gelap Tahap 2
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `tahap2-${testInfo.project.name}-dark.png`),
      fullPage: false,
    });

    // Verifikasi fallback SVG ketika prefers-reduced-motion: reduce diaktifkan
    if (!isMobile) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(page.locator('[data-hero-visual="svg-fallback"]')).toBeVisible();
    }

    expect(consoleErrors).toEqual([]);
  });
});

test.describe("Tahap 3 — Daftar Dokumen, Detail DOC-TI-003, Rekapitulasi, dan Alur Multi-Role", () => {
  test("memverifikasi Daftar Dokumen, DOC-TI-003, Rekapitulasi 155/30/10/55, dan alur Operator -> Dekan (revisi) -> Operator (v2) -> Dekan (setuju)", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    const isMobile = testInfo.project.name.includes("mobile");
    const roleTriggerTestId = isMobile
      ? "topbar-notifications-trigger-mobile"
      : "topbar-notifications-trigger-desktop";
    const unreadBadgeTestId = isMobile ? "unread-badge-mobile" : "unread-badge-desktop";

    // Pastikan state repositori mock berada pada kondisi seed awal & peran OPERATOR_PRODI
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true },
    });

    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });

    // 1. Verifikasi Halaman Daftar Dokumen (/dokumen): cari, filter, paginasi 25 baris
    await page.goto("/dokumen");
    const tableSection = page.getByTestId("document-table-section");
    await expect(tableSection).toBeVisible();
    await expect(tableSection).toContainText("1–25");
    await expect(tableSection).toContainText("250");
    await expect(page.getByTestId("document-pagination")).toContainText("10");

    // Cari DOC-TI-003 dan filter K6 + PERLU_REVISI
    await page.getByTestId("document-search-input").fill("DOC-TI-003");
    await page.getByTestId("document-filter-criterion").selectOption("K6");
    await page.getByTestId("document-filter-status").selectOption("PERLU_REVISI");
    await expect(page.getByTestId("doc-row-DOC-TI-003")).toBeVisible();
    await expect(page.getByTestId("doc-row-DOC-TI-003")).toContainText(
      "Laporan Evaluasi Pembelajaran",
    );
    await page.getByTestId("document-filter-reset").click();
    await expect(tableSection).toContainText("1–25");

    // 2. Verifikasi Detail Dokumen DOC-TI-003 persis seperti Mockup 09 layar tengah
    await page.goto("/dokumen/DOC-TI-003");
    const detailView = page.getByTestId("document-detail-view");
    await expect(detailView).toBeVisible();
    await expect(page.getByTestId("detail-doc-id")).toHaveText("DOC-TI-003");
    await expect(page.getByTestId("detail-doc-name")).toHaveText("Laporan Evaluasi Pembelajaran");
    await expect(detailView).toContainText("Perlu Revisi");

    // Verifikasi ke-7 baris metadata DOC-TI-003
    await expect(detailView.locator('[data-meta-row="prodi"]')).toContainText(
      "Teknologi Informasi",
    );
    await expect(detailView.locator('[data-meta-row="kriteria"]')).toContainText("K6 – Pendidikan");
    await expect(detailView.locator('[data-meta-row="subkriteria"]')).toContainText(
      "K6.3 Evaluasi Pembelajaran",
    );
    await expect(detailView.locator('[data-meta-row="versi"]')).toContainText(
      "v1 (3 Nov 2026, 10.15 WIB)",
    );
    await expect(detailView.locator('[data-meta-row="pengunggah"]')).toContainText("Operator TI");
    await expect(detailView.locator('[data-meta-row="ukuran"]')).toContainText("2,8 MB (PDF)");
    await expect(detailView.locator('[data-meta-row="deskripsi"]')).toContainText(
      "Laporan evaluasi pelaksanaan pembelajaran Semester Ganjil 2025/2026.",
    );

    // Verifikasi 3 tombol aksi untuk OPERATOR_PRODI pada DOC-TI-003
    await expect(page.getByTestId("btn-preview-doc")).toBeVisible();
    await expect(page.getByTestId("btn-upload-version")).toBeVisible();
    await expect(page.getByTestId("btn-add-note")).toBeVisible();
    await expect(page.getByTestId("btn-approve-doc")).toHaveCount(0);

    // Tangkapan layar Mode Terang Tahap 3 (DOC-TI-003 pada mobile)
    if (testInfo.project.name.includes("mobile")) {
      await detailView.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `tahap3-${testInfo.project.name}-light.png`),
        fullPage: false,
      });
      const darkBtn = page.getByRole("button", { name: "Mode gelap" });
      await darkBtn.click();
      await expect(darkBtn).toHaveAttribute("aria-pressed", "true");
      const searchTrigger = page
        .locator("button:visible", { hasText: "Cari dokumen, kriteria, atau kode..." })
        .first();
      await expect(searchTrigger).toHaveCSS("background-color", "rgb(18, 32, 28)");
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `tahap3-${testInfo.project.name}-dark.png`),
        fullPage: false,
      });
      await page.getByRole("button", { name: "Mode terang" }).click();
    }

    // 3. Verifikasi Halaman Rekapitulasi (/rekap): Donut 155 / 30 / 10 / 55, Progres 62%, Export CSV
    await page.goto("/rekap");
    const rekapView = page.getByTestId("rekap-view");
    await expect(rekapView).toBeVisible();
    await expect(page.getByTestId("donut-center-summary")).toContainText("250");
    await expect(page.getByTestId("donut-center-summary")).toContainText("Dokumen");
    await expect(page.getByTestId("legend-item-DISETUJUI")).toContainText("155 (62%)");
    await expect(page.getByTestId("legend-item-MENUNGGU_VERIFIKASI")).toContainText("30 (12%)");
    await expect(page.getByTestId("legend-item-PERLU_REVISI")).toContainText("10 (4%)");
    await expect(page.getByTestId("legend-item-BELUM_DIUNGGAH")).toContainText("55 (22%)");
    await expect(page.getByTestId("rekap-progress-pct")).toHaveText("62%");
    await expect(page.getByTestId("export-report-btn")).toBeVisible();

    // Klik item legenda untuk menguji interaktivitas donut/legenda
    await page.getByTestId("legend-item-DISETUJUI").click();
    await expect(page.getByTestId("rekap-selected-status-banner")).toBeVisible();

    // Verifikasi endpoint Export Excel (.xlsx) & CSV fallback
    const xlsxRes = await page.request.get("/api/export?prodiId=TI");
    expect(xlsxRes.status()).toBe(200);
    expect(xlsxRes.headers()["content-type"]).toContain(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );

    const csvRes = await page.request.get("/api/export?prodiId=TI&format=csv");
    expect(csvRes.status()).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText.startsWith("\uFEFF")).toBe(true);
    expect(csvText).toContain(
      "Program Studi,Kriteria,Bagian / Subkriteria,Kode Dokumen,Nama Dokumen",
    );
    expect(csvText).toContain("Teknologi Informasi");
    expect(csvText).toContain("DOC-TI-001");
    expect(csvText).not.toContain("FDDBW");

    // Tangkapan layar Mode Terang & Gelap Tahap 3 untuk Desktop pada halaman Rekapitulasi
    if (!testInfo.project.name.includes("mobile")) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `tahap3-${testInfo.project.name}-light.png`),
        fullPage: false,
      });
      const darkBtn = page.getByRole("button", { name: "Mode gelap" });
      await darkBtn.click();
      await expect(darkBtn).toHaveAttribute("aria-pressed", "true");
      const searchTrigger = page
        .locator("button:visible", { hasText: "Cari dokumen, kriteria, atau kode..." })
        .first();
      await expect(searchTrigger).toHaveCSS("background-color", "rgb(11, 20, 18)");
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `tahap3-${testInfo.project.name}-dark.png`),
        fullPage: false,
      });
      await page.getByRole("button", { name: "Mode terang" }).click();
    }

    // 4. Alur E2E Lengkap: Operator (unggah v1) -> Dekan (minta revisi) -> Operator (unggah v2) -> Dekan (setujui)
    await page.goto("/dokumen/DOC-TI-007");
    await expect(page.getByTestId("detail-doc-id")).toHaveText("DOC-TI-007");
    await expect(page.getByTestId("document-detail-view")).toContainText("Belum Diunggah");

    // Langkah 4a: Operator mengunggah versi pertama (v1) — pastikan tombol unggah terkunci sebelum memilih berkas nyata
    await page.getByTestId("btn-upload-version").click();
    await expect(page.getByTestId("upload-dialog")).toBeVisible();
    await expect(page.getByTestId("upload-submit-button")).toBeDisabled();
    await page.getByTestId("upload-file-input").setInputFiles({
      name: "DOC-TI-007_v1_bukti.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% SIMDAK E2E v1 test file\n"),
    });
    await expect(page.getByTestId("upload-submit-button")).toBeEnabled();
    await page.getByTestId("upload-submit-button").click();
    await expect(page.getByTestId("document-detail-view")).toContainText("Menunggu Verifikasi");
    await expect(page.locator('[data-meta-row="versi"]')).toContainText("v1");

    // Langkah 4b: Ganti peran ke DEKAN menggunakan RoleSwitcher
    await page.getByTestId(roleTriggerTestId).click();
    await expect(page.getByTestId("role-switcher-dialog")).toBeVisible();
    await page.getByTestId("role-option-DEKAN").click();
    await expect(page.getByTestId("btn-approve-doc")).toBeVisible();
    await expect(page.getByTestId("btn-request-revision")).toBeVisible();

    // Uji validasi: Minta Revisi tanpa catatan harus ditolak dengan pesan galat
    await page.getByTestId("btn-request-revision").click();
    await expect(page.getByTestId("verify-dialog")).toBeVisible();
    await page.getByTestId("verify-submit-button").click();
    await expect(page.getByTestId("verify-dialog-error")).toBeVisible();

    // Isi catatan revisi lalu kirim -> status berubah menjadi Perlu Revisi
    await page
      .getByTestId("verify-dialog")
      .locator('textarea[name="note"]')
      .fill("Mohon lengkapi tanda tangan pengesahan Dekan pada lembar kedua.");
    await page.getByTestId("verify-submit-button").click();
    await expect(page.getByTestId("document-detail-view")).toContainText("Perlu Revisi");

    // Langkah 4c: Ganti peran kembali ke OPERATOR_PRODI untuk mengunggah versi baru (v2)
    await page.getByTestId(roleTriggerTestId).click();
    await page.getByTestId("role-option-OPERATOR_PRODI").click();
    await expect(page.getByTestId("btn-upload-version")).toBeVisible();
    await expect(page.getByTestId(unreadBadgeTestId)).toBeVisible();

    await page.getByTestId("btn-upload-version").click();
    await expect(page.getByTestId("upload-dialog")).toBeVisible();
    await page.getByTestId("upload-file-input").setInputFiles({
      name: "DOC-TI-007_v2_revisi.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% SIMDAK E2E v2 revision test file\n"),
    });
    await page
      .getByTestId("upload-dialog")
      .locator('textarea[name="replyNote"]')
      .fill("Lembar pengesahan halaman kedua telah ditandatangani lengkap pada v2.");
    await page.getByTestId("upload-submit-button").click();
    await expect(page.getByTestId("document-detail-view")).toContainText("Menunggu Verifikasi");
    await expect(page.locator('[data-meta-row="versi"]')).toContainText("v2");

    // Pastikan versi lama (v1) dan versi baru (v2) keduanya tetap tersimpan di tab Riwayat
    await page.locator("#detail-tab-riwayat").click();
    const riwayatPanel = page.locator("#detail-tabpanel-riwayat");
    await expect(riwayatPanel).toContainText("v2");
    await expect(riwayatPanel).toContainText("v1");

    // Langkah 4d: Ganti peran ke DEKAN (sisi Pimpinan) -> suara Setuju tercatat, status masih Menunggu LPM
    await page.getByTestId(roleTriggerTestId).click();
    await page.getByTestId("role-option-DEKAN").click();
    await expect(page.getByTestId("btn-approve-doc")).toBeVisible();
    await page.getByTestId("btn-approve-doc").click();
    await expect(page.getByTestId("verify-dialog")).toBeVisible();
    await page.getByTestId("verify-submit-button").click();
    await expect(page.getByTestId("vote-card-PIMPINAN")).toContainText("Setuju");
    await expect(page.getByTestId("document-detail-view")).toContainText("Menunggu Verifikasi");

    // Langkah 4e: Ganti peran ke LPM -> setelah LPM ikut menyetujui, status menjadi Disetujui
    await page.getByTestId(roleTriggerTestId).click();
    await page.getByTestId("role-option-LPM").click();
    await expect(page.getByTestId("btn-approve-doc")).toBeVisible();
    await page.getByTestId("btn-approve-doc").click();
    await expect(page.getByTestId("verify-dialog")).toBeVisible();
    await page.getByTestId("verify-submit-button").click();
    await expect(page.getByTestId("vote-card-LPM")).toContainText("Setuju");
    await expect(page.getByTestId("document-detail-view")).toContainText("Disetujui");

    // Verifikasi AuditLog tercatat di halaman /pengaturan (khusus Super Admin sesuai RBAC Fase 2)
    await page.getByTestId(roleTriggerTestId).click();
    await page.getByTestId("role-option-SUPER_ADMIN").click();
    await expect(page.getByTestId("admin-detail-actions")).toBeVisible();
    await page.goto("/pengaturan?tab=riwayat");
    const auditTable = page.getByTestId("audit-log-table");
    await expect(auditTable).toBeVisible();
    await expect(auditTable).toContainText("DOC-TI-007");
    await expect(auditTable).toContainText("REQUEST_REVISION");
    await expect(auditTable).toContainText("APPROVE");

    // Kembalikan state repositori mock ke kondisi awal seed
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true },
    });

    expect(consoleErrors).toEqual([]);
  });
});

test.describe("Tahap 4 — Pratinjau Server, Allowlist Login Google, dan Keamanan Sesi", () => {
  test("memverifikasi endpoint pratinjau biner (/api/documents/DOC-TI-003/preview?raw=1) dan alur login allowlist Users (Light & Dark)", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    // Pastikan state awal seed
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true },
    });

    // 1. Verifikasi pratinjau lewat endpoint server (/api/documents/DOC-TI-003/preview?v=1&raw=1)
    const previewRawRes = await page.request.get("/api/documents/DOC-TI-003/preview?v=1&raw=1");
    expect(previewRawRes.status()).toBe(200);
    expect(previewRawRes.headers()["content-type"]).toBe("application/pdf");
    expect(previewRawRes.headers()["content-disposition"]).toContain(
      'inline; filename="DOC-TI-003_v1_laporan-evaluasi-pembelajaran.pdf"',
    );
    expect(previewRawRes.headers()["x-content-type-options"]).toBe("nosniff");
    const pdfBytes = await previewRawRes.body();
    expect(pdfBytes.byteLength).toBeGreaterThan(20);

    // 2. Verifikasi halaman Login (/login) dengan penolakan email di luar allowlist Users
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.goto("/login");
    await page.evaluate(() => {
      localStorage.removeItem("color-scheme");
      delete document.documentElement.dataset.theme;
    });

    const loginCard = page.getByTestId("login-card");
    await expect(loginCard).toBeVisible();
    await expect(page.getByTestId("google-oauth-link")).toBeVisible();
    await expect(page.getByTestId("login-email-input")).toHaveCount(0);

    // Uji API allowlist di mode demo: email tidak terdaftar ditolak
    const unregisteredRes = await page.request.post("/api/auth/google", {
      data: { email: "tidak.terdaftar@fddbw.ac.id" },
    });
    expect(unregisteredRes.status()).toBe(200);
    const unregisteredJson = (await unregisteredRes.json()) as { allowed: boolean };
    expect(unregisteredJson.allowed).toBe(false);

    // Uji tampilan alert error di /login saat callback error=unregistered
    await page.goto("/login?error=unregistered");
    const errorAlert = page.getByTestId("login-error-alert");
    await expect(errorAlert).toBeVisible();
    await expect(errorAlert).toContainText("Akun belum terdaftar");
    await page.mouse.move(5, 5);

    // Pastikan tidak ada overflow horizontal pada /login
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    // Tangkapan layar Mode Terang Tahap 4 (/login dengan alert allowlist)
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `tahap4-${testInfo.project.name}-light.png`),
      fullPage: false,
    });

    // Beralih ke Mode Gelap pada /login dan ambil tangkapan layar
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "dark";
    });
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).toBe("rgb(11, 20, 18)");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `tahap4-${testInfo.project.name}-dark.png`),
      fullPage: false,
    });

    // Kembalikan ke Mode Terang, lalu verifikasi sesi Google allowlist terdaftar (dekan@fddbw.ac.id)
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.evaluate(() => {
      delete document.documentElement.dataset.theme;
    });

    const allowRes = await page.request.post("/api/auth/google", {
      data: { email: "dekan@fddbw.ac.id" },
    });
    expect(allowRes.status()).toBe(200);
    const allowJson = (await allowRes.json()) as { allowed: boolean };
    expect(allowJson.allowed).toBe(true);

    // Setelah allowlist terverifikasi, buka Dashboard (/) dengan sesi DEKAN aktif
    const backgroundCheck = page.waitForResponse("**/api/documents/changes");
    await page.goto("/");
    await expect(page.locator(":visible", { hasText: "Dekan 👋" }).first()).toBeVisible();
    // Tunggu pemeriksaan latar selesai agar tidak dijawab 401 setelah keluar sesi.
    await backgroundCheck;

    // Keluar sesi (signout) dan kembalikan ke kondisi awal
    const signoutRes = await page.request.post("/api/auth/signout");
    expect(signoutRes.status()).toBe(200);
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true },
    });

    expect(consoleErrors).toEqual([]);
  });
});

test.describe("Tahap 5 — Keamanan (Header, Fetch Metadata, Rate Limit), Aksesibilitas, Cadangan 10 Tab, dan 5 Prodi", () => {
  test("memverifikasi header keamanan, Fetch Metadata, navigasi keyboard aksesibilitas, cadangan spreadsheet 10 tab, dan panel 5 Prodi (Light & Dark)", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    const isMobile = testInfo.project.name.includes("mobile");

    // Pastikan state awal seed
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true },
    });

    // 1. Verifikasi Header Keamanan pada respons halaman dan API
    const docPageRes = await page.request.get("/program-studi/TI");
    expect(docPageRes.status()).toBe(200);
    const headers = docPageRes.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'self'");

    // 2. Verifikasi isolasi Fetch Metadata menolak permintaan lintas-situs (Sec-Fetch-Site: cross-site)
    const crossSiteRes = await page.request.post("/api/documents/DOC-TI-003/notes", {
      headers: {
        "Sec-Fetch-Site": "cross-site",
        "Sec-Fetch-Mode": "cors",
        "Sec-Fetch-Dest": "empty",
      },
      data: {
        message: "Percobaan pengiriman lintas situs",
      },
    });
    expect(crossSiteRes.status()).toBe(403);

    // 3. Audit Aksesibilitas pada /program-studi/TI (lang="id", judul unik, skip link, keyboard tablist, tanpa input tanpa label)
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.goto("/program-studi/TI");

    const htmlLang = await page.getAttribute("html", "lang");
    expect(htmlLang).toBe("id");

    const pageTitle = await page.title();
    expect(pageTitle).toContain("Fakultas Dharma Duta dan Brahma Widya");
    expect(pageTitle).not.toContain("FDDBW");

    // Pastikan seluruh kontrol form yang tampil memiliki nama aksesibel
    const unlabeledCount = await page.evaluate(() => {
      const controls = Array.from(document.querySelectorAll("input, select, textarea"));
      return controls.filter((el) => {
        const htmlEl = el as HTMLElement;
        if (htmlEl.getAttribute("type") === "hidden") return false;
        const ariaLabel = htmlEl.getAttribute("aria-label");
        const ariaLabelledBy = htmlEl.getAttribute("aria-labelledby");
        const id = htmlEl.id;
        const explicitLabel = id ? document.querySelector(`label[for="${id}"]`) : null;
        const implicitLabel = htmlEl.closest("label");
        return !ariaLabel && !ariaLabelledBy && !explicitLabel && !implicitLabel;
      }).length;
    });
    expect(unlabeledCount).toBe(0);

    // Uji navigasi keyboard ArrowRight / ArrowLeft pada tablist Dashboard Prodi (Desktop)
    if (!isMobile) {
      const tabKriteria = page.locator("#prodi-tab-kriteria");
      const tabDokumen = page.locator("#prodi-tab-dokumen");
      await tabKriteria.focus();
      await expect(tabKriteria).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("ArrowRight");
      await expect(tabDokumen).toHaveAttribute("aria-selected", "true");
      await expect(tabDokumen).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(tabKriteria).toHaveAttribute("aria-selected", "true");
      await expect(tabKriteria).toBeFocused();
    }

    // 4. Beralih ke peran SUPER_ADMIN dan buka /pengaturan untuk memverifikasi 5 Prodi & Cadangan 10 Tab
    await page.request.post("/api/demo-role", {
      data: { role: "SUPER_ADMIN" },
    });
    await page.goto("/pengaturan?tab=prodi");

    const manageProdiCard = page.getByTestId("manage-prodi-card");
    const backupCard = page.getByTestId("backup-recovery-card");
    await expect(manageProdiCard).toBeVisible();
    await expect(backupCard).toBeVisible();

    // Pastikan kelima baris Prodi FDDBW (Kode 4 TI + Kode 1, 2, 3, 5) tampil & tombol tidak terpotong di mobile
    await expect(page.getByTestId("prodi-row-TI")).toBeVisible();
    await expect(page.getByTestId("prodi-row-PRODI-1")).toBeVisible();
    await expect(page.getByTestId("prodi-row-PRODI-2")).toBeVisible();
    await expect(page.getByTestId("prodi-row-PRODI-3")).toBeVisible();
    await expect(page.getByTestId("prodi-row-PRODI-5")).toBeVisible();
    const toggleProdi1Box = await page.getByTestId("toggle-prodi-PRODI-1").boundingBox();
    expect(toggleProdi1Box).not.toBeNull();
    if (toggleProdi1Box && isMobile) {
      expect(toggleProdi1Box.x + toggleProdi1Box.width).toBeLessThanOrEqual(390);
    }

    // Klik tombol Verifikasi Integritas 10 Tab dan pastikan status integritas tampil
    await page.getByTestId("verify-backup-btn").click();
    const verifyStatus = page.getByTestId("backup-verify-status");
    await expect(verifyStatus).toBeVisible();
    await expect(verifyStatus).toContainText("lolos verifikasi integritas SHA-256");

    // Pastikan tidak ada overflow horizontal
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    // Tangkapan layar Mode Terang Tahap 5 (/pengaturan dengan panel 5 Prodi & Cadangan 10 Tab)
    await manageProdiCard.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `tahap5-${testInfo.project.name}-light.png`),
      fullPage: false,
    });

    // Beralih ke Mode Gelap dan ambil tangkapan layar
    const darkBtn = page.getByRole("button", { name: "Mode gelap" }).first();
    await darkBtn.click();
    await expect(darkBtn).toHaveAttribute("aria-pressed", "true");
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).toBe("rgb(11, 20, 18)");

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `tahap5-${testInfo.project.name}-dark.png`),
      fullPage: false,
    });

    // Kembalikan ke Mode Terang dan reset ke kondisi awal seed
    await page.getByRole("button", { name: "Mode terang" }).first().click();

    // Verifikasi perbaikan interaktivitas (CommandPalette pencarian dokumen, filter URL, antrean Verifikasi)
    const searchBtn = page
      .locator("button:visible", { hasText: "Cari dokumen, kriteria, atau kode..." })
      .first();
    await searchBtn.click();
    const cmdInput = page.getByPlaceholder(
      "Ketik kode dokumen (DOC-TI-...), nama dokumen, atau kriteria...",
    );
    await expect(cmdInput).toBeVisible();
    await cmdInput.fill("DOC-TI-003");
    await expect(page.getByTestId("cmd-doc-DOC-TI-003")).toBeVisible();
    await page.keyboard.press("Escape");

    // Verifikasi filter URL /dokumen?status=PERLU_REVISI menampilkan DOC-TI-003
    await page.goto("/dokumen?status=PERLU_REVISI");
    await expect(page.getByTestId("document-filter-status")).toHaveValue("PERLU_REVISI");
    await expect(page.getByTestId("doc-row-DOC-TI-003")).toBeVisible();

    // Verifikasi tombol chip antrean pada /verifikasi mengubah filter status
    await page.goto("/verifikasi");
    await expect(page.getByTestId("queue-filter-MENUNGGU_VERIFIKASI")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.getByTestId("queue-filter-PERLU_REVISI").click();
    await expect(page.getByTestId("queue-filter-PERLU_REVISI")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByTestId("doc-row-DOC-TI-003")).toBeVisible();

    // Verifikasi halaman indeks /program-studi menampilkan 5 Prodi resmi dan tautan TI berfungsi
    await page.goto("/program-studi");
    await expect(page.getByTestId("program-studi-index-page")).toBeVisible();
    await expect(page.getByTestId("prodi-index-card-TI")).toBeVisible();
    await expect(page.getByTestId("prodi-index-card-PRODI-1")).toBeVisible();
    await expect(page.getByTestId("prodi-index-card-PRODI-2")).toContainText(
      "Pramuwisata dan Keagamaan",
    );
    await expect(page.getByTestId("prodi-index-card-PRODI-5")).toContainText("Ilmu Komunikasi");
    await expect(page.getByTestId("open-prodi-TI")).toBeVisible();

    // Verifikasi mode kosong (Opsi B: 0 dokumen) & penambahan kebutuhan dokumen manual
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "empty" },
    });
    await page.goto("/dokumen");
    await expect(page.getByTestId("document-table-section")).toContainText("0–0 dari 0");
    await page.getByTestId("btn-open-create-doc").click();
    await expect(page.getByTestId("create-document-dialog")).toBeVisible();
    await page
      .getByTestId("create-doc-name-input")
      .fill("SK Penetapan Tim Akreditasi Prodi TI 2026");
    await page.getByTestId("create-doc-submit-button").click();
    await expect(page.getByTestId("doc-row-DOC-TI-001")).toBeVisible();
    await expect(page.getByTestId("doc-row-DOC-TI-001")).toContainText(
      "SK Penetapan Tim Akreditasi Prodi TI 2026",
    );

    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "env" },
    });

    expect(consoleErrors).toEqual([]);
  });
});

test.describe("Fase 2 — Beranda Publik (Read-Only), Login Password, dan RBAC Server", () => {
  test("memverifikasi mode publik tanpa tombol mutasi, proteksi 401/403, dan login kata sandi sesuai peran", async ({
    page,
    context,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    const isMobile = testInfo.project.name.includes("mobile");

    // Reset seed mock lalu hapus seluruh kuki agar berada pada kondisi Pengunjung Publik
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true },
    });
    await context.clearCookies();

    // 1. Beranda publik membuka daftar Program Studi sebelum pengunjung memilih dasbor.
    const headerLoginBtn = page.getByTestId(
      isMobile ? "header-login-btn-mobile" : "header-login-btn",
    );
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto("/");
      await expect(page).toHaveURL(/\/program-studi$/);
      await expect(page.getByTestId("program-studi-index-page")).toBeVisible();
      await expect(headerLoginBtn).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      await page.getByTestId("open-prodi-PRODI-1").click();
      await expect(page).toHaveURL(/\/program-studi\/PRODI-1$/);
      await expect(page).toHaveTitle(/Filsafat/);
    }
    await expect(page.getByTestId("btn-open-create-doc")).toHaveCount(0);
    await expect(page.getByTestId("btn-upload-version")).toHaveCount(0);
    await expect(page.getByTestId("btn-approve-doc")).toHaveCount(0);

    // Pengunjung Publik bisa melihat detail & preview DOC-TI-003 tanpa tombol mutasi
    await page.goto("/dokumen/DOC-TI-003");
    await expect(page.getByTestId("detail-doc-id")).toHaveText("DOC-TI-003");
    await expect(page.getByTestId("btn-preview-doc")).toBeVisible();
    await expect(page.getByTestId("btn-upload-version")).toHaveCount(0);
    await expect(page.getByTestId("btn-approve-doc")).toHaveCount(0);
    await expect(page.getByTestId("btn-request-revision")).toHaveCount(0);
    await expect(page.getByTestId("btn-add-note")).toHaveCount(0);

    // 2. Rute terproteksi mengarahkan pengunjung publik ke /login dan API mengembalikan 401
    await page.goto("/verifikasi");
    await page.waitForURL((url) => url.pathname === "/login");
    await page.goto("/pengaturan");
    await page.waitForURL((url) => url.pathname === "/login");

    const unauthCreateRes = await page.request.post("/api/documents", {
      data: {
        prodiId: "TI",
        kriteriaId: "K1",
        subkriteriaId: "K1.1",
        namaDokumen: "Percobaan Tanpa Login",
      },
    });
    expect(unauthCreateRes.status()).toBe(401);

    // 3. Login Dosen Prodi TI (dosen1.ti / Simdak2026!) -> diarahkan ke /program-studi/TI & ditolak 403 untuk Prodi lain
    await page.goto("/login");
    await page.getByTestId("login-identifier-input").fill("dosen1.ti");
    await page.getByTestId("login-password-input").fill("Simdak2026!");
    await page.getByTestId("login-password-submit").click();
    await page.waitForURL((url) => url.pathname === "/program-studi/TI");
    await expect(
      page.locator(":visible", { hasText: "Dosen 1 Teknologi Informasi" }).first(),
    ).toBeVisible();

    const wrongProdiRes = await page.request.post("/api/documents", {
      data: {
        prodiId: "PRODI-1",
        kriteriaId: "K1",
        subkriteriaId: "K1.1",
        namaDokumen: "Percobaan Lintas Prodi",
      },
    });
    expect(wrongProdiRes.status()).toBe(403);

    // 4. Keluar lalu login Super Admin (superadmin / Simdak2026!) -> diarahkan ke /pengaturan dan melihat daftar 23 akun
    await page.request.post("/api/auth/signout");
    await page.goto("/login");
    await page.getByTestId("login-identifier-input").fill("superadmin");
    await page.getByTestId("login-password-input").fill("Simdak2026!");
    await page.getByTestId("login-password-submit").click();
    await page.waitForURL((url) => url.pathname === "/pengaturan");

    await expect(page.getByTestId("manage-users-card")).toBeVisible();
    await expect(page.getByTestId("user-account-row-usr-superadmin-1")).toBeVisible();
    await expect(page.getByTestId("user-account-row-usr-lpm-1")).toBeVisible();
    await expect(page.getByTestId("user-account-row-usr-dosen-ti-1")).toBeVisible();

    // Kembalikan state & kuki bersih
    await page.request.post("/api/auth/signout");
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "env" },
    });

    expect(consoleErrors).toEqual([]);
  });
});

test.describe("Fase 3 — Verifikasi Dua Sisi, Hapus Admin, dan Riwayat Append-Only", () => {
  test("memverifikasi alur suara Pimpinan + LPM, reset/hapus oleh Super Admin, serta riwayat append-only & RBAC API", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    const isMobile = testInfo.project.name.includes("mobile");
    const roleTriggerTestId = isMobile
      ? "topbar-notifications-trigger-mobile"
      : "topbar-notifications-trigger-desktop";

    // Reset seed demo bersih dengan peran OPERATOR_PRODI
    await page.request.post("/api/auth/signout");
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "demo" },
    });

    // 1. Operator unggah v1 pada DOC-TI-007
    await page.goto("/dokumen/DOC-TI-007");
    await page.getByTestId("btn-upload-version").click();
    await page.getByTestId("upload-file-input").setInputFiles({
      name: "DOC-TI-007_v1_governance.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% SIMDAK governance v1\n"),
    });
    await page.getByTestId("upload-submit-button").click();
    await expect(page.getByTestId("document-detail-view")).toContainText("Menunggu Verifikasi");

    // 2. WADEK (Pimpinan) setuju v1 -> masih Menunggu LPM
    await page.getByTestId(roleTriggerTestId).click();
    await page.getByTestId("role-option-WADEK").click();
    await page.getByTestId("btn-approve-doc").click();
    await page.getByTestId("verify-submit-button").click();
    await expect(page.getByTestId("vote-card-PIMPINAN")).toContainText("Setuju");
    await expect(page.getByTestId("document-detail-view")).toContainText("Menunggu Verifikasi");

    // 3. LPM meminta revisi v1 -> status menjadi Perlu Revisi
    await page.getByTestId(roleTriggerTestId).click();
    await page.getByTestId("role-option-LPM").click();
    await page.getByTestId("btn-request-revision").click();
    await page
      .getByTestId("verify-dialog")
      .locator('textarea[name="note"]')
      .fill("Mohon lengkapi lampiran pengesahan.");
    await page.getByTestId("verify-submit-button").click();
    await expect(page.getByTestId("vote-card-LPM")).toContainText("Tolak");
    await expect(page.getByTestId("document-detail-view")).toContainText("Perlu Revisi");

    // 4. Operator unggah v2 -> suara v2 kosong kembali (Menunggu Keputusan)
    await page.getByTestId(roleTriggerTestId).click();
    await page.getByTestId("role-option-OPERATOR_PRODI").click();
    await page.getByTestId("btn-upload-version").click();
    await page.getByTestId("upload-file-input").setInputFiles({
      name: "DOC-TI-007_v2_governance.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% SIMDAK governance v2\n"),
    });
    await page.getByTestId("upload-submit-button").click();
    await expect(page.locator('[data-meta-row="versi"]')).toContainText("v2");
    await expect(page.getByTestId("vote-card-PIMPINAN")).toContainText("Menunggu Keputusan");
    await expect(page.getByTestId("vote-card-LPM")).toContainText("Menunggu Keputusan");

    // 5. DEKAN & LPM setuju v2 -> Disetujui
    await page.getByTestId(roleTriggerTestId).click();
    await page.getByTestId("role-option-DEKAN").click();
    await page.getByTestId("btn-approve-doc").click();
    await page.getByTestId("verify-submit-button").click();

    await page.getByTestId(roleTriggerTestId).click();
    await page.getByTestId("role-option-LPM").click();
    await page.getByTestId("btn-approve-doc").click();
    await page.getByTestId("verify-submit-button").click();
    await expect(page.getByTestId("document-detail-view")).toContainText("Disetujui");

    const documentApi = "/api/documents/DOC-TI-007";
    for (const role of ["LPM", "DEKAN", "WADEK"]) {
      await page.request.post("/api/demo-role", { data: { role } });
      await page.goto("/dokumen/DOC-TI-007");
      for (const colorScheme of ["light", "dark"] as const) {
        await page.evaluate((theme) => {
          document.documentElement.dataset.theme = theme;
        }, colorScheme);
        await expect(page.getByTestId("vote-card-PIMPINAN")).toContainText("Setuju");
        await expect(page.getByTestId("vote-card-LPM")).toContainText("Setuju");
        await expect(page.getByTestId("btn-revoke-approval")).toHaveCount(0);
        await expect(page.getByTestId("btn-request-revision")).toHaveCount(0);
      }
      const revoke = await page.request.post(`${documentApi}/transition`, {
        data: { action: "REVOKE_APPROVAL", note: "Periksa kembali lampiran." },
      });
      expect(revoke.status()).toBe(400);
      const reset = await page.request.delete(`${documentApi}/verification`, {
        data: { reason: "Periksa kembali lampiran." },
      });
      expect(reset.status()).toBe(403);
    }

    // 6. Operator tidak boleh mengakses API riwayat admin (403)
    await page.getByTestId(roleTriggerTestId).click();
    await page.getByTestId("role-option-OPERATOR_PRODI").click();
    const forbiddenHistoryRes = await page.request.get("/api/admin/history/uploads");
    expect(forbiddenHistoryRes.status()).toBe(403);

    // 7. Super Admin reset verifikasi & hapus berkas v2 -> mundur ke v1
    await page.getByTestId(roleTriggerTestId).click();
    await page.getByTestId("role-option-SUPER_ADMIN").click();
    await expect(page.getByTestId("admin-detail-actions")).toBeVisible();

    await page.getByTestId("btn-admin-reset-verification").click();
    await expect(page.getByTestId("admin-confirm-dialog")).toBeVisible();
    const noReason = await page.request.delete(`${documentApi}/verification`, {
      data: { side: "LPM", reason: "   " },
    });
    expect(noReason.status()).toBe(400);
    await page.getByLabel("Sisi Verifikasi").selectOption("LPM");
    await page.getByTestId("admin-confirm-reason").fill("Periksa kembali lampiran pengesahan.");
    await page.getByTestId("admin-confirm-submit").click();
    await expect(page.getByTestId("document-detail-view")).toContainText("Menunggu Verifikasi");
    await expect(page.getByTestId("vote-card-PIMPINAN")).toContainText("Setuju");
    await expect(page.getByTestId("vote-card-LPM")).toContainText("Menunggu Keputusan");

    await page.getByTestId("btn-admin-delete-file").click();
    await expect(page.getByTestId("admin-confirm-dialog")).toBeVisible();
    await page.getByTestId("admin-confirm-submit").click();
    await expect(page.locator('[data-meta-row="versi"]')).toContainText("v1");

    // 8. Super Admin memeriksa panel Riwayat Append-Only di /pengaturan (upload & verifikasi tetap tersimpan)
    await page.goto("/pengaturan?tab=riwayat");
    await expect(page.getByTestId("admin-history-panel")).toBeVisible();
    await expect(page.getByTestId("history-uploads-table")).toContainText("DOC-TI-007");
    await page.getByTestId("history-filter-prodi").selectOption("TI");
    await page.getByTestId("history-apply-filter-btn").click();
    await expect(page.getByTestId("history-uploads-table")).toContainText("DOC-TI-007");

    await page.getByTestId("history-tab-verifications").click();
    await expect(page.getByTestId("history-verifications-table")).toContainText("DOC-TI-007");
    await expect(page.getByTestId("history-verifications-table")).toContainText("Reset Admin");

    // 9. Pengunjung tanpa login ditolak 401 pada API riwayat admin
    await page.request.post("/api/auth/signout");
    const unauthHistoryRes = await page.request.get("/api/admin/history/uploads");
    expect(unauthHistoryRes.status()).toBe(401);

    // Kembalikan state bersih
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "env" },
    });

    expect(consoleErrors).toEqual([]);
  });
});

test.describe("Fase 4 — CRUD Super Admin (Akun, Prodi, Kriteria, Bagian per Prodi, dan Pengaturan Google)", () => {
  test("mengelola akun semua peran, kriteria K10, bagian dinamis K1.1 TI, dan pengaturan Google Drive/Sheets terenkripsi", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await page.request.post("/api/auth/signout");
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "demo" },
    });
    await page.request.post("/api/auth/signout");

    // 1. Login sebagai Super Admin -> masuk ke /pengaturan
    await page.goto("/login");
    await page.getByTestId("login-identifier-input").fill("superadmin");
    await page.getByTestId("login-password-input").fill("Simdak2026!");
    await page.getByTestId("login-password-submit").click();
    await page.waitForURL((url) => url.pathname === "/pengaturan");

    // 2. CRUD Akun: Tambah akun LPM baru melalui dialog Super Admin
    await page.getByTestId("btn-add-user").click();
    await expect(page.getByTestId("user-form-dialog")).toBeVisible();
    await page.getByTestId("user-form-nama").fill("Tim LPM Uji Fase 4");
    await page.getByTestId("user-form-username").fill("lpm.uji");
    await page.getByTestId("user-form-email").fill("lpm.uji@fddbw.ac.id");
    await page.getByTestId("user-form-role").selectOption("LPM");
    await page.getByTestId("user-form-password").fill("SandiLpm2026!");
    await page.getByTestId("user-form-submit").click();
    await expect(page.getByTestId("manage-users-table")).toContainText("lpm.uji");

    // 3. CRUD Kriteria: Pindah ke tab Kriteria & Bagian lalu tambah Kriteria K10
    await page.getByTestId("settings-tab-kriteria").click();
    await page.getByTestId("btn-add-criterion").click();
    await expect(page.getByTestId("criterion-form-dialog")).toBeVisible();
    await page.getByTestId("criterion-form-id").fill("K10");
    await page.getByTestId("criterion-form-nama").fill("Transformasi Digital Fakultas");
    await page.getByTestId("criterion-form-submit").click();
    await expect(page.getByTestId("criteria-crud-table")).toContainText("K10");

    // 4. CRUD Bagian Dinamis per Prodi: hapus K1.1 (Visi) pada TI lalu aktifkan kembali
    await page.getByTestId("tab-manage-sections").click();
    await page.getByTestId("section-prodi-select").selectOption("TI");
    await expect(page.getByTestId("section-row-K1.1")).toContainText("Aktif");

    await page.getByTestId("btn-delete-section-K1.1").click();
    await expect(page.getByTestId("master-delete-dialog")).toBeVisible();
    await page.getByTestId("master-delete-confirm-submit").click();
    await expect(page.getByTestId("section-row-K1.1")).toContainText("Nonaktif");

    await page.getByTestId("btn-restore-section-K1.1").click();
    await expect(page.getByTestId("section-row-K1.1")).toContainText("Aktif");

    // 5. Pengaturan Google Drive & Sheets terenkripsi + masker + Uji Koneksi
    await page.getByTestId("settings-tab-google").click();
    await page.waitForURL((url) => url.searchParams.get("tab") === "google");
    await page.getByTestId("setting-input-DRIVE_ROOT_FOLDER_ID").fill("drive-test-folder-444");
    await page.getByTestId("setting-input-SHEETS_SPREADSHEET_ID").fill("sheet-test-id-444");
    await page
      .getByTestId("setting-input-GOOGLE_OAUTH_REFRESH_TOKEN")
      .fill("1//token-rahasia-xyz9");
    await page.getByTestId("btn-save-google-settings").click();
    await expect(page.getByTestId("google-settings-feedback")).toBeVisible();

    await page.reload();
    await expect(page.getByTestId("setting-input-DRIVE_ROOT_FOLDER_ID")).toHaveValue(
      "drive-test-folder-444",
    );
    await expect(page.getByTestId("setting-input-SHEETS_SPREADSHEET_ID")).toHaveValue(
      "sheet-test-id-444",
    );
    await expect(page.getByTestId("setting-mask-GOOGLE_OAUTH_REFRESH_TOKEN")).toContainText(
      "••••xyz9",
    );
    await expect(page.getByTestId("setting-mask-GOOGLE_OAUTH_REFRESH_TOKEN")).not.toContainText(
      "token-rahasia",
    );

    await page.getByTestId("btn-test-google-connection").click();
    await expect(page.getByTestId("google-connection-test-result")).toBeVisible();

    // 6. RBAC Server: Dosen TI harus ditolak 403 di seluruh endpoint admin Fase 4
    await page.request.post("/api/auth/signout");
    await page.goto("/login");
    await page.getByTestId("login-identifier-input").fill("dosen1.ti");
    await page.getByTestId("login-password-input").fill("Simdak2026!");
    await page.getByTestId("login-password-submit").click();
    await page.waitForURL((url) => url.pathname === "/program-studi/TI");

    for (const adminEndpoint of [
      "/api/admin/users",
      "/api/admin/criteria",
      "/api/admin/prodi-sections",
      "/api/admin/settings",
    ]) {
      const res = await page.request.get(adminEndpoint);
      expect(res.status()).toBe(403);
    }

    // Kembalikan state bersih
    await page.request.post("/api/auth/signout");
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "env" },
    });

    expect(consoleErrors).toEqual([]);
  });
});

test.describe("Fase 5 — Tanpa Singkatan FDDBW/Prodi di UI dan Format Export CSV Rapi", () => {
  test("menghilangkan singkatan FDDBW pada seluruh rute UI dan menghasilkan CSV rapi ber-BOM untuk Excel", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await page.request.post("/api/auth/signout");
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "demo" },
    });
    await page.request.post("/api/auth/signout");

    // 1. Periksa halaman publik dan pastikan tidak ada singkatan "FDDBW" pada DOM maupun title
    for (const routePath of ["/", "/program-studi", "/program-studi/TI", "/dokumen"]) {
      await page.goto(routePath);
      if (routePath === "/") {
        // Pengunjung tanpa sesi dialihkan oleh peramban setelah halaman dimuat; tunggu sampai selesai
        // agar tidak membatalkan navigasi berikutnya.
        await expect(page).toHaveURL(/\/program-studi$/);
        await expect(page.getByTestId("program-studi-index-page")).toBeVisible();
      }
      const title = await page.title();
      expect(title).not.toContain("FDDBW");

      const bodyText = await page.evaluate(() => document.body.innerText);
      expect(bodyText).not.toContain("FDDBW");
      expect(bodyText).toContain("Fakultas Dharma Duta dan Brahma Widya");

      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow).toBe(false);
    }

    // Pastikan kelima nama resmi Prodi lengkap tampil di /program-studi
    await page.goto("/program-studi");
    const indexText = await page.evaluate(() => document.body.innerText);
    for (const fullProdiName of [
      "Filsafat",
      "Pramuwisata dan Keagamaan",
      "Kepanditaan",
      "Teknologi Informasi",
      "Ilmu Komunikasi",
    ]) {
      expect(indexText).toContain(fullProdiName);
    }

    // 2. Periksa halaman /login, /rekap, dan /pengaturan bebas dari "FDDBW"
    await page.goto("/login");
    const loginText = await page.evaluate(() => document.body.innerText);
    expect(loginText).not.toContain("FDDBW");
    expect(loginText).toContain("Fakultas Dharma Duta dan Brahma Widya");

    await page.getByTestId("login-identifier-input").fill("superadmin");
    await page.getByTestId("login-password-input").fill("Simdak2026!");
    await page.getByTestId("login-password-submit").click();
    await page.waitForURL((url) => url.pathname === "/pengaturan");

    for (const authRoute of ["/rekap", "/pengaturan"]) {
      await page.goto(authRoute);
      expect(await page.title()).not.toContain("FDDBW");
      const authText = await page.evaluate(() => document.body.innerText);
      expect(authText).not.toContain("FDDBW");
      expect(authText).toContain("Fakultas Dharma Duta dan Brahma Widya");
    }

    // 3. Verifikasi format Export Excel (.xlsx) & fallback CSV per Prodi & Lintas Prodi (ALL)
    const tiXlsxRes = await page.request.get("/api/export?prodiId=TI");
    expect(tiXlsxRes.status()).toBe(200);
    expect(tiXlsxRes.headers()["content-type"]).toContain(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    const tiXlsxDisp = tiXlsxRes.headers()["content-disposition"] ?? "";
    expect(tiXlsxDisp).toContain("Teknologi_Informasi.xlsx");
    expect(tiXlsxDisp).not.toContain("FDDBW");
    const tiXlsxBytes = await tiXlsxRes.body();
    expect(tiXlsxBytes[0]).toBe(0x50);
    expect(tiXlsxBytes[1]).toBe(0x4b);

    const tiCsvRes = await page.request.get("/api/export?prodiId=TI&format=csv");
    expect(tiCsvRes.status()).toBe(200);
    const tiDisp = tiCsvRes.headers()["content-disposition"] ?? "";
    expect(tiDisp).toContain("Teknologi_Informasi.csv");
    expect(tiDisp).not.toContain("FDDBW");

    const tiCsv = await tiCsvRes.text();
    expect(tiCsv.startsWith("\uFEFF")).toBe(true);
    expect(tiCsv).toContain(
      "Program Studi,Kriteria,Bagian / Subkriteria,Kode Dokumen,Nama Dokumen,Diunggah Oleh,Tanggal Upload,Status,Diverifikasi Oleh (Pimpinan),Diverifikasi Oleh (LPM),Catatan",
    );
    expect(tiCsv).toContain("Teknologi Informasi");
    expect(tiCsv).not.toContain("FDDBW");
    expect(tiCsv).not.toContain("undefined");

    // Tambahkan 1 dokumen di PRODI-1 (Filsafat) agar ekspor lintas prodi mencakup multi-prodi
    const createFilDoc = await page.request.post("/api/documents", {
      data: {
        prodiId: "PRODI-1",
        kriteriaId: "K1",
        subkriteriaId: "K1.1",
        namaDokumen: "Dokumen Visi Misi Filsafat",
      },
    });
    expect(createFilDoc.status()).toBe(201);

    const allXlsxRes = await page.request.get("/api/export?prodiId=ALL");
    expect(allXlsxRes.status()).toBe(200);
    expect(allXlsxRes.headers()["content-type"]).toContain(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );

    const allCsvRes = await page.request.get("/api/export?prodiId=ALL&format=csv");
    expect(allCsvRes.status()).toBe(200);
    const allCsv = await allCsvRes.text();
    expect(allCsv.startsWith("\uFEFF")).toBe(true);
    expect(allCsv).toContain("Filsafat");
    expect(allCsv).toContain("Teknologi Informasi");
    expect(allCsv).not.toContain("FDDBW");

    // 4. Dosen TI membuka dashboard PRODI-1 (Filsafat) -> klik K1 masuk ke dokumen Filsafat dalam mode baca
    await page.request.post("/api/auth/signout");
    await page.goto("/login");
    await page.getByTestId("login-identifier-input").fill("dosen1.ti");
    await page.getByTestId("login-password-input").fill("Simdak2026!");
    await page.getByTestId("login-password-submit").click();
    await page.waitForURL((url) => url.pathname === "/program-studi/TI");

    await page.goto("/program-studi/PRODI-1");
    await page.locator('[data-kriteria-id="K1"]').click();
    await page.waitForURL(
      (url) =>
        url.pathname === "/dokumen" &&
        url.searchParams.get("prodiId") === "PRODI-1" &&
        url.searchParams.get("kriteria") === "K1",
    );
    await expect(page.getByTestId("document-table-section")).toContainText("Filsafat");
    await expect(page.getByTestId("btn-open-create-doc")).toHaveCount(0);

    // Kembalikan state bersih
    await page.request.post("/api/auth/signout");
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "env" },
    });

    expect(consoleErrors).toEqual([]);
  });

  test("tab pintas /pengaturan dan header tabel sticky berfungsi pada desktop & mobile", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    await page.request.post("/api/auth/signout");
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "demo" },
    });
    await page.request.post("/api/auth/signout");

    await page.goto("/login");
    await page.getByTestId("login-identifier-input").fill("superadmin");
    await page.getByTestId("login-password-input").fill("Simdak2026!");
    await page.getByTestId("login-password-submit").click();
    await page.waitForURL((url) => url.pathname === "/pengaturan");

    const tabNav = page.getByTestId("settings-tab-nav");
    await expect(tabNav).toBeVisible();
    const navSticky = await tabNav.evaluate((el) => getComputedStyle(el).position);
    expect(navSticky).toBe("sticky");

    // Cek header tabel Akun Pengguna memiliki position: sticky
    const userTableTh = page.locator('[data-testid="manage-users-table"] thead th').first();
    await expect(userTableTh).toBeVisible();
    expect(await userTableTh.evaluate((el) => getComputedStyle(el).position)).toBe("sticky");

    // Navigasi seluruh tab pintas & verifikasi sinkronisasi ?tab=
    await page.getByTestId("settings-tab-prodi").click();
    await page.waitForURL((u) => u.searchParams.get("tab") === "prodi");
    await expect(page.getByTestId("manage-prodi-card")).toBeVisible();

    await page.getByTestId("settings-tab-kriteria").click();
    await page.waitForURL((u) => u.searchParams.get("tab") === "kriteria");
    await expect(page.getByTestId("criteria-crud-table")).toBeVisible();

    await page.getByTestId("settings-tab-google").click();
    await page.waitForURL((u) => u.searchParams.get("tab") === "google");
    await expect(page.getByTestId("setting-input-DRIVE_ROOT_FOLDER_ID")).toBeVisible();

    await page.getByTestId("settings-tab-riwayat").click();
    await page.waitForURL((u) => u.searchParams.get("tab") === "riwayat");
    const auditTh = page.locator('[data-testid="audit-log-table"] thead th').first();
    await expect(auditTh).toBeVisible();
    expect(await auditTh.evaluate((el) => getComputedStyle(el).position)).toBe("sticky");

    await page.getByTestId("settings-tab-profil").click();
    await page.waitForURL((u) => u.searchParams.get("tab") === "profil");
    await expect(page.getByRole("button", { name: "Mode gelap" }).first()).toBeVisible();

    await page.getByTestId("settings-tab-semua").click();
    await page.waitForURL((u) => u.searchParams.get("tab") === "semua");
    await expect(page.getByTestId("manage-users-card")).toBeVisible();
    await expect(page.getByTestId("manage-prodi-card")).toBeVisible();
    await expect(page.getByTestId("admin-history-panel")).toBeVisible();

    const overflowPengaturan = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowPengaturan).toBe(false);

    // Periksa sticky thead tabel dokumen pada tampilan desktop
    if (!testInfo.project.name.includes("mobile")) {
      await page.goto("/dokumen");
      const docThead = page.locator('[data-testid="document-table"] thead');
      await expect(docThead).toBeVisible();
      expect(await docThead.evaluate((el) => getComputedStyle(el).position)).toBe("sticky");
    }

    await page.request.post("/api/auth/signout");
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "env" },
    });

    expect(consoleErrors).toEqual([]);
  });
});

test.describe("Fix #23 — Cetak / Simpan PDF Rekapitulasi A4 Bersih & Tema Terang", () => {
  test("mencetak dokumen A4 bertema terang khusus konten rekap tanpa elemen navigasi di desktop dan mobile", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    const isMobile = testInfo.project.name.includes("mobile");

    await page.request.post("/api/auth/signout");
    await page.request.post("/api/demo-role", {
      data: { role: "SUPER_ADMIN", resetSeed: true, seedMode: "demo" },
    });

    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.goto("/rekap?prodiId=TI");
    await expect(page.getByTestId("rekap-view")).toBeVisible();

    // Aktifkan Mode Gelap di layar terlebih dahulu untuk memverifikasi cetak tetap memakai tema Terang
    const darkBtn = page.locator('button[aria-label="Mode gelap"]:visible').first();
    await darkBtn.click();
    await expect(darkBtn).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(
      "rgb(11, 20, 18)",
    );

    // Simulasikan mode cetak pada ukuran A4 portrait
    await page.emulateMedia({ media: "print" });

    // Seluruh elemen UI layar & navigasi harus tersembunyi saat cetak
    await expect(page.locator("header").first()).toBeHidden();
    await expect(page.locator("aside").first()).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Menu bawah" })).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Jejak navigasi" })).toBeHidden();
    await expect(page.getByTestId("rekap-view")).toBeHidden();

    // Komponen cetak khusus harus tampil dengan tema terang
    const printSheet = page.getByTestId("rekap-print-sheet");
    await expect(printSheet).toBeVisible();

    const printColors = await page.evaluate(() => {
      const sheet = document.querySelector('[data-testid="rekap-print-sheet"]') as HTMLElement;
      return {
        bodyBg: getComputedStyle(document.body).backgroundColor,
        sheetBg: getComputedStyle(sheet).backgroundColor,
        sheetText: getComputedStyle(sheet).color,
      };
    });
    expect(printColors.bodyBg).toBe("rgb(255, 255, 255)");
    expect(printColors.sheetBg).toBe("rgb(255, 255, 255)");
    expect(printColors.sheetText).toBe("rgb(15, 23, 42)");

    // Verifikasi isi kop, donat, progres, dan tabel K1-K9 + Total
    await expect(page.getByTestId("print-kop")).toContainText(
      "Sistem Dokumen Akreditasi — Fakultas Dharma Duta dan Brahma Widya",
    );
    await expect(page.getByTestId("print-prodi-name")).toContainText("Teknologi Informasi");
    await expect(page.getByTestId("print-date")).toContainText("WIB");
    expect(await printSheet.innerText()).not.toContain("FDDBW");

    await expect(page.getByTestId("print-donut-svg")).toBeVisible();
    await expect(page.getByTestId("print-donut-box")).toContainText("250");
    await expect(page.getByTestId("print-donut-box")).toContainText("Dokumen");
    const printLegend = page.getByTestId("print-donut-legend");
    await expect(printLegend).toContainText("Disetujui");
    await expect(printLegend).toContainText("155 (62%)");
    await expect(printLegend).toContainText("Menunggu");
    await expect(printLegend).toContainText("30 (12%)");
    await expect(printLegend).toContainText("Revisi");
    await expect(printLegend).toContainText("10 (4%)");
    await expect(printLegend).toContainText("Belum");
    await expect(printLegend).toContainText("55 (22%)");

    await expect(page.getByTestId("print-progress-akreditasi")).toContainText("Progres Akreditasi");
    await expect(page.getByTestId("print-progress-akreditasi")).toContainText("62%");
    await expect(page.getByTestId("print-progress-unggah")).toContainText("Progres Unggah Bukti");
    await expect(page.getByTestId("print-progress-unggah")).toContainText("195 / 250 (78%)");

    const printTable = page.getByTestId("print-criteria-table");
    await expect(printTable).toContainText("K1");
    await expect(printTable).toContainText("K9");
    await expect(printTable).toContainText("Total (Teknologi Informasi)");

    // Uji tata letak dokumen A4 portrait (sejajar 2 kolom & muat 1 halaman A4)
    await page.setViewportSize({ width: 794, height: 1123 });
    const a4Metrics = await page.evaluate(() => {
      const sheet = document.querySelector('[data-testid="rekap-print-sheet"]') as HTMLElement;
      const donutBox = document.querySelector('[data-testid="print-donut-box"]') as HTMLElement;
      const progressBox = document.querySelector(
        '[data-testid="print-progress-box"]',
      ) as HTMLElement;
      const dRect = donutBox.getBoundingClientRect();
      const pRect = progressBox.getBoundingClientRect();
      const sRect = sheet.getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        sheetHeight: sRect.height,
        donutY: dRect.y,
        progressY: pRect.y,
        donutX: dRect.x,
        progressX: pRect.x,
      };
    });
    expect(a4Metrics.overflow).toBe(false);
    expect(Math.abs(a4Metrics.donutY - a4Metrics.progressY)).toBeLessThan(10);
    expect(a4Metrics.progressX).toBeGreaterThan(a4Metrics.donutX);
    expect(a4Metrics.sheetHeight).toBeLessThanOrEqual(1122);

    // Hasilkan PDF biner nyata pada Chromium desktop dan pastikan valid
    if (!isMobile) {
      const pdfBuf = await page.pdf({ format: "A4", printBackground: true });
      expect(pdfBuf.byteLength).toBeGreaterThan(5000);
      expect(pdfBuf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    }

    // Kembalikan viewport & media screen lalu uji Prodi lain (PRODI-1 / Filsafat)
    await page.setViewportSize(
      isMobile ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    );
    await page.emulateMedia({ media: "screen" });
    await page.goto("/rekap?prodiId=PRODI-1");
    await expect(page.getByTestId("rekap-view")).toBeVisible();

    await page.emulateMedia({ media: "print" });
    await expect(page.getByTestId("rekap-print-sheet")).toBeVisible();
    await expect(page.getByTestId("print-prodi-name")).toContainText("Filsafat");
    await expect(page.getByTestId("print-criteria-table")).toContainText("K1");
    await expect(page.getByTestId("print-criteria-table")).toContainText("K9");
    await expect(page.getByTestId("print-criteria-table")).toContainText("Total (Filsafat)");

    // Kembalikan ke Mode Terang, media screen, dan seed bersih
    await page.emulateMedia({ media: "screen" });
    await page.locator('button[aria-label="Mode terang"]:visible').first().click();
    await page.request.post("/api/auth/signout");
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "env" },
    });

    expect(consoleErrors).toEqual([]);
  });
});
