const ID_NUMBER_FORMAT = new Intl.NumberFormat("id-ID");

const ID_DECIMAL_ONE_FORMAT = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

const JAKARTA_DATE_PARTS_FORMAT = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/**
 * Memformat bilangan bulat dengan pemisah ribuan Indonesia (mis. 1.250).
 */
export function formatInteger(value: number): string {
  return ID_NUMBER_FORMAT.format(Math.round(value));
}

/**
 * Memformat nilai persentase bulat tanpa spasi (misalnya "62%").
 */
export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) {
    return "0%";
  }
  return `${Math.round(value)}%`;
}

/**
 * Memformat ukuran berkas dalam byte ke satuan B / KB / MB berformat id-ID (mis. "2,8 MB").
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "0 B";
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) {
    return `${ID_DECIMAL_ONE_FORMAT.format(kilobytes)} KB`;
  }
  const megabytes = kilobytes / 1024;
  return `${ID_DECIMAL_ONE_FORMAT.format(megabytes)} MB`;
}

/**
 * Menentukan label singkat jenis berkas dari tipe MIME atau ekstensi nama berkas.
 */
export function getFileTypeLabel(
  mimeType?: string | null,
  fileName?: string | null,
): string | null {
  const mime = (mimeType ?? "").toLowerCase();
  const ext = (fileName ?? "").split(".").pop()?.trim().toLowerCase() ?? "";

  if (mime === "application/pdf" || ext === "pdf") {
    return "PDF";
  }
  if (
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    ext === "docx"
  ) {
    return "DOCX";
  }
  if (mime === "application/msword" || ext === "doc") {
    return "DOC";
  }
  if (
    mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    ext === "xlsx"
  ) {
    return "XLSX";
  }
  if (mime === "application/vnd.ms-excel" || ext === "xls") {
    return "XLS";
  }
  if (!mime && !fileName) {
    return null;
  }
  if (ext && ext.length <= 5 && /^[a-z0-9]+$/.test(ext)) {
    return ext.toUpperCase();
  }
  return "BERKAS";
}

/**
 * Memformat waktu ISO atau Date ke zona waktu Asia/Jakarta
 * (contoh: "3 Nov 2026, 10.15 WIB").
 */
export function formatDateTimeWib(input: string | Date): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  const parts = JAKARTA_DATE_PARTS_FORMAT.formatToParts(date);
  const map = new Map(parts.map((part) => [part.type, part.value]));

  const day = map.get("day") ?? "";
  const month = map.get("month") ?? "";
  const year = map.get("year") ?? "";
  const hour = (map.get("hour") ?? "00").padStart(2, "0");
  const minute = (map.get("minute") ?? "00").padStart(2, "0");

  return `${day} ${month} ${year}, ${hour}.${minute} WIB`;
}

const JAKARTA_CSV_DATE_FORMAT = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/**
 * Memformat tanggal ke format seragam ekspor CSV `DD-MM-YYYY HH:mm` (zona Asia/Jakarta).
 */
export function formatDateTimeCsvWib(input: string | Date | null | undefined): string {
  if (!input) {
    return "-";
  }
  const trimmed = typeof input === "string" ? input.trim() : input;
  if (!trimmed || trimmed === "-") {
    return "-";
  }
  const date = typeof trimmed === "string" ? new Date(trimmed) : trimmed;
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  const parts = JAKARTA_CSV_DATE_FORMAT.formatToParts(date);
  const map = new Map(parts.map((part) => [part.type, part.value]));

  const day = (map.get("day") ?? "01").padStart(2, "0");
  const month = (map.get("month") ?? "01").padStart(2, "0");
  const year = map.get("year") ?? "0000";
  const hour = (map.get("hour") ?? "00").padStart(2, "0");
  const minute = (map.get("minute") ?? "00").padStart(2, "0");

  return `${day}-${month}-${year} ${hour}:${minute}`;
}

const JAKARTA_ISO_DATE_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const JAKARTA_SHORT_DATE_ONLY_FORMAT = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/**
 * Mengembalikan tanggal hari ini pada zona waktu Asia/Jakarta dalam format `YYYY-MM-DD`.
 */
export function getTodayIsoDateWib(now: Date = new Date()): string {
  return JAKARTA_ISO_DATE_FORMAT.format(now);
}

/**
 * Memformat tanggal `YYYY-MM-DD` (atau ISO) menjadi tampilan tanggal ringkas Indonesia (mis. "8 Des 2026").
 */
export function formatDateOnlyWib(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    return "-";
  }
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const date = isoMatch
    ? new Date(`${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T12:00:00+07:00`)
    : new Date(trimmed);
  if (Number.isNaN(date.getTime())) {
    return trimmed;
  }
  return JAKARTA_SHORT_DATE_ONLY_FORMAT.format(date);
}
