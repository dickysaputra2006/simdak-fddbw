import { expect, test } from "@playwright/test";

// Halaman kedua memakai gambar JPEG 2000 seperti yang dapat ditemukan pada PDF hasil pindai.
function buildTwoPagePdf(): Buffer {
  const content = ["1 0 0 rg 0 0 300 400 re f", "q 300 0 0 400 0 0 cm /Scan Do Q"];
  const jpeg2000 = Buffer.from(
    "/0//UQAvAAAAAAAIAAAACAAAAAAAAAAAAAAACAAAAAgAAAAAAAAAAAADBwEBBwEBBwEB/1IADAAAAAEAAwQEAAH/XAANQEBISFBISFBISFD/ZAAlAAFDcmVhdGVkIGJ5IE9wZW5KUEVHIHZlcnNpb24gMi41LjT/kAAKAAAAAAAjAAH/k9+ACAffgAgHz7QEAICAgICAgICAgP/Z",
    "base64",
  );
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << >> /Contents 5 0 R >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << /XObject << /Scan 7 0 R >> >> /Contents 6 0 R >>",
    ...content.map((stream) => `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`),
    `<< /Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /JPXDecode /Length ${jpeg2000.length} >>\nstream\n${jpeg2000.toString("latin1")}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

test("PDF ditampilkan sesuai perangkat, dengan navigasi seluler dan akses berkas asli", async ({
  page,
  isMobile,
}) => {
  test.setTimeout(60_000);
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  const pdf = buildTwoPagePdf();
  let invalidPdf = false;
  let rawRequests = 0;
  const previewPath = "/api/documents/DOC-TI-003/preview";
  await page.route(`**${previewPath}?*`, async (route) => {
    if (new URL(route.request().url()).searchParams.get("raw") !== "1") {
      await route.continue();
      return;
    }
    rawRequests += 1;
    if (!invalidPdf) {
      await route.continue();
      return;
    }
    await route.fulfill({
      contentType: "application/pdf",
      body: "%PDF-1.4\n",
    });
  });
  await page.request.post("/api/demo-role", {
    data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "demo" },
  });
  const upload = await page.request.post("/api/documents/DOC-TI-003/versions", {
    multipart: {
      file: { name: "laporan-evaluasi.pdf", mimeType: "application/pdf", buffer: pdf },
    },
  });
  expect(upload.ok()).toBe(true);
  await page.goto("/dokumen/DOC-TI-003");
  const openPreview = page.getByTestId("btn-preview-doc");
  await openPreview.click();
  const dialog = page.getByTestId("preview-dialog");
  const viewer = dialog.getByRole("region", { name: "Penampil PDF" });
  await expect(dialog.getByTestId("preview-open-tab-link")).toBeVisible({ timeout: 15_000 });

  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => {
      document.documentElement.dataset.theme = value;
    }, theme);
    if (isMobile) {
      await expect(viewer.getByRole("img", { name: "Halaman 1 dari 2" })).toBeVisible({
        timeout: 15_000,
      });
    } else {
      await expect(dialog.getByTestId("preview-pdf-iframe")).toBeVisible();
      await expect(viewer).toHaveCount(0);
    }
  }
  await expect(dialog.getByTestId("preview-open-tab-link")).toHaveAttribute(
    "href",
    `${previewPath}?v=2&raw=1`,
  );
  await expect(dialog.getByTestId("preview-download-link")).toHaveAttribute(
    "href",
    `${previewPath}?v=2&raw=1&download=1`,
  );

  if (isMobile) {
    const canvas = viewer.locator("canvas");
    const pixel = () =>
      canvas.evaluate((element: HTMLCanvasElement) =>
        Array.from(element.getContext("2d")!.getImageData(5, 5, 1, 1).data),
      );
    expect(await pixel()).toEqual([255, 0, 0, 255]);
    await expect(viewer.getByRole("button", { name: "Halaman sebelumnya" })).toBeDisabled();
    const width = await canvas.evaluate((element) => element.clientWidth);
    expect(width).toBeLessThanOrEqual(
      await page
        .getByTestId("mobile-pdf-canvas-container")
        .evaluate((element) => element.clientWidth),
    );
    await viewer.getByRole("button", { name: "Halaman berikutnya" }).click();
    await expect(viewer.getByRole("img", { name: "Halaman 2 dari 2" })).toBeVisible();
    expect(await pixel()).toEqual([0, 0, 255, 255]);
    await expect(viewer.getByRole("button", { name: "Halaman berikutnya" })).toBeDisabled();
    await viewer.getByRole("button", { name: "Perbesar tampilan" }).click();
    await expect
      .poll(() => canvas.evaluate((element) => element.clientWidth))
      .toBeGreaterThan(width);
    expect(rawRequests).toBe(1);

    await dialog.getByRole("button", { name: "Tutup Pratinjau", exact: true }).last().click();
    await expect(dialog).toBeHidden();
    invalidPdf = true;
    await openPreview.click();
    await expect(dialog.getByRole("alert")).toContainText("PDF tidak dapat ditampilkan");
    await expect(dialog.getByTestId("preview-open-tab-link")).toBeVisible();
    await expect(dialog.getByTestId("preview-download-link")).toBeVisible();
  }
  expect(consoleErrors).toEqual([]);
});
