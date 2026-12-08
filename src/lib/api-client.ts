export class ApiClientError extends Error {
  readonly status: number;
  readonly payload: unknown;

  constructor(status: number, message: string, payload?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.payload = payload;
  }
}

export interface ApiFetchOptions extends RequestInit {
  fallbackError?: string;
  redirectOn401?: boolean;
}

/**
 * Membangun URL tujuan `/login?reason=expired` dengan parameter `?next=` yang aman (rute internal saja).
 */
export function buildExpiredLoginUrl(currentPath?: string): string {
  const candidate = currentPath?.trim() ?? "";
  const isSafeInternalPath =
    candidate.startsWith("/") &&
    !candidate.startsWith("//") &&
    !candidate.includes("\\") &&
    !candidate.includes("://") &&
    candidate !== "/login" &&
    !candidate.startsWith("/login?") &&
    !candidate.startsWith("/api");

  if (!isSafeInternalPath) {
    return "/login?reason=expired";
  }

  return `/login?reason=expired&next=${encodeURIComponent(candidate)}`;
}

/**
 * Mengarahkan pengguna ke halaman masuk saat server merespons HTTP 401 (sesi berakhir).
 */
export function handleUnauthorizedRedirect(): void {
  if (typeof window === "undefined") {
    return;
  }
  const currentPath = `${window.location.pathname}${window.location.search}`;
  window.location.assign(buildExpiredLoginUrl(currentPath));
}

/**
 * Pembungkus `fetch` JSON terpusat untuk endpoint terautentikasi:
 * - Menambahkan `Content-Type: application/json` otomatis bila `body` berupa string dan belum diatur.
 * - Mengarahkan otomatis ke `/login?reason=expired` bila status HTTP 401.
 * - Melempar `ApiClientError` dengan pesan error Bahasa Indonesia dari server bila `!res.ok`.
 */
export async function apiFetchJson<T>(url: string, options: ApiFetchOptions = {}): Promise<T> {
  const {
    fallbackError = "Terjadi kendala saat memproses permintaan.",
    redirectOn401 = true,
    headers: rawHeaders,
    ...rest
  } = options;

  const headers = new Headers(rawHeaders);
  if (typeof rest.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...rest,
    headers,
  });

  const data = (await res.json().catch(() => null)) as
    | (Record<string, unknown> & { error?: unknown; message?: unknown })
    | null;

  const serverMessage =
    typeof data?.error === "string" && data.error.trim().length > 0
      ? data.error
      : typeof data?.message === "string" && data.message.trim().length > 0
        ? data.message
        : fallbackError;

  if (res.status === 401) {
    if (redirectOn401) {
      handleUnauthorizedRedirect();
    }
    throw new ApiClientError(401, serverMessage, data);
  }

  if (!res.ok) {
    throw new ApiClientError(res.status, serverMessage, data);
  }

  return (data ?? {}) as T;
}
