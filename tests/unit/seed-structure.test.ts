import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Inisialisasi data awal SIMDAK FDDBW", () => {
  it("memiliki berkas data/documents.seed.csv dengan header dan 250 baris dokumen", () => {
    const csvPath = path.resolve(process.cwd(), "data/documents.seed.csv");
    expect(fs.existsSync(csvPath)).toBe(true);

    const content = fs.readFileSync(csvPath, "utf-8").trim();
    const lines = content.split(/\r?\n/);

    expect(lines[0]).toBe(
      "doc_id,prodi_id,kriteria_id,subkriteria_id,nama_dokumen,status,versi_terkini",
    );
    expect(lines.length - 1).toBe(250);
  });
});
