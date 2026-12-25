export const DEFAULT_GOOGLE_TIMEOUT_MS = 12_000;
export const GOOGLE_WRITE_TIMEOUT_MS = 30_000;
export const GOOGLE_FILE_TRANSFER_TIMEOUT_MS = 60_000;

export class GoogleQuotaError extends Error {
  readonly statusCode = 429;

  constructor(
    message = "Kuota permintaan Google API sedang penuh. Silakan tunggu beberapa saat lalu coba kembali.",
  ) {
    super(message);
    this.name = "GoogleQuotaError";
  }
}

export class GoogleNetworkError extends Error {
  readonly statusCode = 503;

  constructor(
    message = "Koneksi ke layanan Google (Drive/Sheets) sedang terputus atau tidak terjangkau. Periksa sambungan internet Anda lalu coba kembali.",
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "GoogleNetworkError";
  }
}

export class GoogleAuthTokenError extends Error {
  readonly statusCode = 503;

  constructor(
    message = "Token autentikasi Google telah kedaluwarsa atau dicabut. Silakan hubungi Super Admin untuk memperbarui koneksi Google.",
  ) {
    super(message);
    this.name = "GoogleAuthTokenError";
  }
}

export class GoogleTimeoutError extends Error {
  readonly statusCode = 504;

  constructor(
    message = "Permintaan ke layanan Google melewati batas waktu tunggu. Silakan coba kembali beberapa saat lagi.",
  ) {
    super(message);
    this.name = "GoogleTimeoutError";
  }
}

export interface BackoffOptions {
  maxRetries?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  timeoutMs?: number;
  idempotent?: boolean;
  /** Berapa kali operasi yang melewati batas waktu diulang. Hanya untuk pembacaan; bawaannya 0. */
  timeoutRetries?: number;
  sleepFn?: (ms: number) => Promise<void>;
}

const TRANSIENT_NETWORK_CODES = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNRESET",
  "ETIMEDOUT",
  "ECONNREFUSED",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EPIPE",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
]);

const TRANSIENT_NETWORK_MESSAGE_PARTS = [
  "getaddrinfo",
  "fetch failed",
  "network timeout",
  "socket hang up",
  "econnreset",
  "etimedout",
  "enotfound",
  "eai_again",
];

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Mengenali kesalahan jaringan/DNS sementara (mis. ENOTFOUND, EAI_AGAIN, fetch failed)
 * dengan memeriksa `code`, `errno`, `message`, beserta rantai `cause`-nya.
 */
export function isTransientNetworkError(err: unknown): boolean {
  const visited = new Set<unknown>();
  let current: unknown = err;
  let depth = 0;

  while (current && depth < 5 && !visited.has(current)) {
    visited.add(current);

    if (typeof current === "object") {
      const candidate = current as {
        code?: unknown;
        errno?: unknown;
        message?: unknown;
        cause?: unknown;
      };
      for (const rawCode of [candidate.code, candidate.errno]) {
        if (typeof rawCode === "string" && TRANSIENT_NETWORK_CODES.has(rawCode.toUpperCase())) {
          return true;
        }
      }
      if (typeof candidate.message === "string") {
        const lowerMsg = candidate.message.toLowerCase();
        if (TRANSIENT_NETWORK_MESSAGE_PARTS.some((part) => lowerMsg.includes(part))) {
          return true;
        }
      }
      current = candidate.cause;
    } else if (typeof current === "string") {
      const lowerMsg = current.toLowerCase();
      return TRANSIENT_NETWORK_MESSAGE_PARTS.some((part) => lowerMsg.includes(part));
    } else {
      break;
    }

    depth += 1;
  }

  return false;
}

function extractHttpStatus(err: unknown): number | null {
  if (!err || typeof err !== "object") {
    return null;
  }
  const candidate = err as {
    code?: unknown;
    status?: unknown;
    statusCode?: unknown;
    response?: { status?: unknown };
  };
  for (const val of [
    candidate.status,
    candidate.statusCode,
    candidate.code,
    candidate.response?.status,
  ]) {
    if (typeof val === "number") {
      return val;
    }
    if (typeof val === "string") {
      const parsed = Number.parseInt(val, 10);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return null;
}

function isRetryableGoogleError(err: unknown): {
  retryable: boolean;
  isQuota: boolean;
  isNetwork: boolean;
} {
  const status = extractHttpStatus(err);
  if (status === 429) {
    return { retryable: true, isQuota: true, isNetwork: false };
  }
  if (status === 403 && err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (
      msg.includes("quota") ||
      msg.includes("rate limit") ||
      msg.includes("userratelimitexceeded")
    ) {
      return { retryable: true, isQuota: true, isNetwork: false };
    }
  }
  if (status !== null && status >= 500 && status < 600) {
    return { retryable: true, isQuota: false, isNetwork: false };
  }
  if (isTransientNetworkError(err)) {
    return { retryable: true, isQuota: false, isNetwork: true };
  }
  return { retryable: false, isQuota: false, isNetwork: false };
}

const GOOGLE_AUTH_TOKEN_ERROR_PATTERNS = [
  "invalid_grant",
  "token has been expired or revoked",
  "unauthorized_client",
];

/**
 * Mengenali kesalahan token OAuth Google kedaluwarsa/dicabut pada error atau rantai `response`/`cause`
 * tanpa menyertakan payload kredensial ke pesan error yang dilempar keluar.
 */
export function isGoogleAuthTokenError(err: unknown): boolean {
  const visited = new Set<unknown>();
  let current: unknown = err;
  let depth = 0;

  while (current && depth < 5 && !visited.has(current)) {
    visited.add(current);

    if (typeof current === "object") {
      const candidate = current as {
        message?: unknown;
        cause?: unknown;
        response?: { data?: { error?: unknown; error_description?: unknown } };
      };
      const parts = [
        candidate.message,
        candidate.response?.data?.error,
        candidate.response?.data?.error_description,
      ];
      for (const part of parts) {
        if (typeof part === "string") {
          const lower = part.toLowerCase();
          if (GOOGLE_AUTH_TOKEN_ERROR_PATTERNS.some((pattern) => lower.includes(pattern))) {
            return true;
          }
        }
      }
      current = candidate.cause;
    } else if (typeof current === "string") {
      const lower = current.toLowerCase();
      return GOOGLE_AUTH_TOKEN_ERROR_PATTERNS.some((pattern) => lower.includes(pattern));
    } else {
      break;
    }

    depth += 1;
  }

  return false;
}

/**
 * Membungkus promise dengan batas waktu tunggu agar permintaan jaringan tidak menggantung tanpa henti.
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number = DEFAULT_GOOGLE_TIMEOUT_MS,
): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return promise;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new GoogleTimeoutError());
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

/**
 * Menjalankan operasi Google API dengan batas waktu dan percobaan ulang bertahap (exponential backoff).
 * Token OAuth yang kedaluwarsa (invalid_grant) atau batas waktu langsung mengembalikan error terarah tanpa membocorkan rahasia.
 */
export async function withExponentialBackoff<T>(
  operation: () => Promise<T>,
  options: BackoffOptions = {},
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const initialDelayMs = options.initialDelayMs ?? 150;
  const maxDelayMs = options.maxDelayMs ?? 2000;
  const timeoutMs = options.timeoutMs ?? DEFAULT_GOOGLE_TIMEOUT_MS;
  const idempotent = options.idempotent ?? true;
  let timeoutRetriesLeft = options.timeoutRetries ?? 0;
  const sleep = options.sleepFn ?? defaultSleep;

  let attempt = 0;

  while (true) {
    try {
      return await withTimeout(operation(), timeoutMs);
    } catch (err) {
      if (isGoogleAuthTokenError(err)) {
        throw new GoogleAuthTokenError();
      }
      if (err instanceof GoogleTimeoutError) {
        if (timeoutRetriesLeft <= 0) {
          throw err;
        }
        timeoutRetriesLeft -= 1;
        continue;
      }

      const { retryable, isQuota, isNetwork } = isRetryableGoogleError(err);
      if (!retryable) {
        throw err;
      }

      // Operasi tulis non-idempoten (mis. appendRows/createFolder) tidak boleh diulang
      // saat error jaringan/5xx agar tidak menghasilkan file atau baris ganda; hanya retry 429 quota.
      if (!idempotent && !isQuota) {
        if (isNetwork) {
          throw new GoogleNetworkError(undefined, { cause: err });
        }
        throw err;
      }

      if (attempt >= maxRetries) {
        if (isQuota) {
          throw new GoogleQuotaError();
        }
        if (isNetwork) {
          throw new GoogleNetworkError(undefined, { cause: err });
        }
        throw err;
      }

      const expDelay = Math.min(maxDelayMs, initialDelayMs * Math.pow(2, attempt));
      attempt += 1;
      await sleep(expDelay);
    }
  }
}
