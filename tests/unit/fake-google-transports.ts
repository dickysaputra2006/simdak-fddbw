import type { AllowedMimeType } from "@/lib/domain/types";
import type {
  DriveFileDownloaded,
  DriveTransport,
  ResumableChunkDescriptor,
} from "@/lib/google/drive-client";
import type { SheetTabName } from "@/lib/google/sheets-schema";
import type { SheetRangeValues, SheetsTransport } from "@/lib/google/sheets-client";

interface ParsedA1Range {
  tabName: string;
  startRow: number;
  endRow: number;
  startColumn: number;
  endColumn: number;
}

function columnToIndex(letter: string): number {
  return letter.charCodeAt(0) - "A".charCodeAt(0);
}

/** Mengurai rentang A1 satu huruf kolom, mis. `AuditLog!A2:Z`, `Documents!A5:K5`, atau `Users!A1`. */
function parseA1Range(range: string): ParsedA1Range {
  const match = /^([^!]+)!([A-Z])(\d+)(?::([A-Z])(\d+)?)?$/.exec(range);
  if (!match) {
    throw new Error(`Unable to parse range: ${range}`);
  }
  const [, tabName, startColumn, startRow, endColumn, endRow] = match;
  return {
    tabName: tabName!,
    startRow: Number(startRow),
    endRow: endRow ? Number(endRow) : Number.POSITIVE_INFINITY,
    startColumn: columnToIndex(startColumn!),
    endColumn: endColumn ? columnToIndex(endColumn) : Number.POSITIVE_INFINITY,
  };
}

function trimTrailingEmptyRows(rows: string[][]): string[][] {
  let length = rows.length;
  while (length > 0 && rows[length - 1]!.every((cell) => cell === "")) {
    length -= 1;
  }
  return rows.slice(0, length);
}

export interface HeldRead {
  /** Selesai ketika transport sudah mengambil datanya tetapi belum mengembalikannya. */
  started: Promise<void>;
  release: () => void;
}

/**
 * Cara sebuah penulisan gagal:
 * - `rejected`: Google menolak, tidak ada yang tertulis.
 * - `timeout-landed`: datanya tertulis, tetapi jawabannya tidak pernah sampai.
 * - `timeout-lost`: jawaban tidak sampai dan datanya belum tertulis (lihat `land`).
 */
export type WriteFault = "rejected" | "timeout-landed" | "timeout-lost";

export interface FailedWrite {
  /** Menuliskan data yang tertahan, seperti permintaan yang baru diproses Google setelah timeout. */
  land: () => void;
}

/**
 * Transport Sheets palsu yang meniru perilaku GoogleApisSheetsTransport:
 * kunci hasil = rentang yang diminta, batas baris pada rentang dipatuhi, dan baris baru masuk di bawah.
 */
export class FakeSheetsTransport implements SheetsTransport {
  readonly tabs = new Map<string, string[][]>();
  networkDown = false;
  private heldRead: { onStarted: () => void; released: Promise<void> } | null = null;
  private readonly plannedFaults: Array<{
    tabName: string;
    fault: WriteFault;
    thenOffline: boolean;
    failed: FailedWrite;
  }> = [];

  /** Menggagalkan penulisan berikutnya ke sebuah tab; `thenOffline` memutus jaringan sesudahnya. */
  failNextWrite(
    tabName: SheetTabName,
    fault: WriteFault,
    options: { thenOffline?: boolean } = {},
  ): FailedWrite {
    const failed: FailedWrite = { land: () => {} };
    this.plannedFaults.push({
      tabName,
      fault,
      thenOffline: options.thenOffline ?? false,
      failed,
    });
    return failed;
  }

  private async write(tabName: string, apply: () => void): Promise<void> {
    this.assertOnline();
    const index = this.plannedFaults.findIndex((planned) => planned.tabName === tabName);
    if (index < 0) {
      apply();
      return;
    }
    const [planned] = this.plannedFaults.splice(index, 1);
    this.networkDown = planned!.thenOffline;
    if (planned!.fault === "rejected") {
      throw Object.assign(new Error("Backend Error"), { status: 500 });
    }
    if (planned!.fault === "timeout-landed") {
      apply();
    } else {
      planned!.failed.land = apply;
    }
    // Jawaban tidak pernah datang; batas waktu pemanggil yang mengakhirinya.
    await new Promise<never>(() => {});
  }

  /** Menahan pembacaan berikutnya: datanya diambil sekarang, tetapi baru dikembalikan saat dilepas. */
  holdNextRead(): HeldRead {
    let onStarted!: () => void;
    let release!: () => void;
    const started = new Promise<void>((resolve) => {
      onStarted = resolve;
    });
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.heldRead = { onStarted, released };
    return { started, release };
  }

  private assertOnline(): void {
    if (this.networkDown) {
      throw Object.assign(new Error("getaddrinfo ENOTFOUND sheets.googleapis.com"), {
        code: "ENOTFOUND",
      });
    }
  }

  rows(tabName: SheetTabName): string[][] {
    return this.tabs.get(tabName) ?? [];
  }

  async listTabNames(): Promise<string[]> {
    return [...this.tabs.keys()];
  }

  async createTabs(tabNames: readonly string[]): Promise<void> {
    for (const name of tabNames) {
      if (!this.tabs.has(name)) {
        this.tabs.set(name, []);
      }
    }
  }

  async batchGetRanges(ranges: readonly string[]): Promise<Record<string, string[][]>> {
    this.assertOnline();
    const output: Record<string, string[][]> = {};
    for (const range of ranges) {
      const parsed = parseA1Range(range);
      const rows = (this.tabs.get(parsed.tabName) ?? [])
        .slice(parsed.startRow - 1, parsed.endRow)
        .map((row) => row.slice(parsed.startColumn, parsed.endColumn + 1));
      output[range] = trimTrailingEmptyRows(rows);
    }

    const held = this.heldRead;
    if (held) {
      this.heldRead = null;
      held.onStarted();
      await held.released;
    }
    return output;
  }

  async batchUpdateRanges(updates: readonly SheetRangeValues[]): Promise<void> {
    const firstRange = updates[0]?.range;
    if (!firstRange) {
      return;
    }
    await this.write(parseA1Range(firstRange).tabName, () => this.applyUpdates(updates));
  }

  private applyUpdates(updates: readonly SheetRangeValues[]): void {
    for (const update of updates) {
      const { tabName, startRow, startColumn } = parseA1Range(update.range);
      const rows = this.tabs.get(tabName) ?? [];
      update.values.forEach((values, rowOffset) => {
        const rowIndex = startRow - 1 + rowOffset;
        while (rows.length <= rowIndex) {
          rows.push([]);
        }
        const row = rows[rowIndex]!;
        values.forEach((value, columnOffset) => {
          row[startColumn + columnOffset] = value;
        });
      });
      this.tabs.set(tabName, rows);
    }
  }

  async appendRows(tabName: SheetTabName, rows: readonly string[][]): Promise<void> {
    await this.write(tabName, () => {
      const existing = trimTrailingEmptyRows(this.tabs.get(tabName) ?? []);
      this.tabs.set(tabName, [...existing, ...rows.map((row) => [...row])]);
    });
  }
}

export class FakeDriveTransport implements DriveTransport {
  private sessionCount = 0;

  async findFolder(): Promise<string | null> {
    return null;
  }

  async createFolder(_parentId: string, folderName: string): Promise<string> {
    return `FOLDER-${folderName}`;
  }

  async initiateResumableUpload(params: {
    parentId: string;
    fileName: string;
    mimeType: AllowedMimeType;
    totalBytes: number;
    description: string;
  }): Promise<{ sessionUri: string }> {
    this.sessionCount += 1;
    return { sessionUri: `https://upload.example.test/${this.sessionCount}/${params.fileName}` };
  }

  async uploadResumableChunk(
    sessionUri: string,
    chunk: ResumableChunkDescriptor,
  ): Promise<{ completed: boolean; driveFileId?: string }> {
    const completed = chunk.endByteInclusive + 1 >= chunk.totalBytes;
    return completed ? { completed, driveFileId: `DRIVE-${sessionUri}` } : { completed };
  }

  async downloadFile(driveFileId: string): Promise<DriveFileDownloaded> {
    return {
      fileId: driveFileId,
      name: `${driveFileId}.pdf`,
      mimeType: "application/pdf",
      content: new Uint8Array(),
    };
  }
}
