import { NextResponse } from "next/server";

/**
 * Header keamanan standar untuk aplikasi SIMDAK FDDBW
 * untuk melindungi endpoint API dan pratinjau dokumen.
 * Menggunakan frame-ancestors 'self' dan X-Frame-Options: SAMEORIGIN agar pratinjau PDF
 * di dalam <dialog> (iframe same-origin) berfungsi aman tanpa celah clickjacking lintas situs.
 */
export const SECURITY_HEADERS: ReadonlyArray<{ key: string; value: string }> = [
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-src 'self'",
      "frame-ancestors 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
  {
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), geolocation=(), microphone=(), accelerometer=(), focus-without-user-activation=()",
  },
  {
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin-allow-popups",
  },
  {
    key: "Cross-Origin-Resource-Policy",
    value: "same-origin",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains; preload",
  },
];

export const FETCH_METADATA_VARY_HEADER = "Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site";

export interface FetchMetadataValidationResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Memeriksa header Fetch Metadata (Sec-Fetch-Site) untuk mencegah serangan lintas situs (CSRF / XS-Leaks)
 * pada endpoint API non-navigasi untuk menjaga isolasi asal permintaan.
 */
export function validateFetchMetadata(request: Request): FetchMetadataValidationResult {
  const site = request.headers.get("sec-fetch-site")?.toLowerCase().trim();
  const mode = request.headers.get("sec-fetch-mode")?.toLowerCase().trim();
  const dest = request.headers.get("sec-fetch-dest")?.toLowerCase().trim();

  // Fallback untuk klien pengujian internal atau peramban lama yang tidak mengirim Sec-Fetch-Site
  if (!site) {
    return { allowed: true };
  }

  if (site === "same-origin" || site === "same-site" || site === "none") {
    return { allowed: true };
  }

  // Izinkan navigasi GET tingkat atas (klik tautan standar), kecuali embed/object
  if (
    site === "cross-site" &&
    mode === "navigate" &&
    request.method.toUpperCase() === "GET" &&
    dest !== "object" &&
    dest !== "embed"
  ) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: "Permintaan lintas situs (cross-site) ditolak oleh kebijakan keamanan Fetch Metadata.",
  };
}

export function enforceFetchMetadataIsolation(request: Request): NextResponse | null {
  const check = validateFetchMetadata(request);
  if (check.allowed) {
    return null;
  }

  return NextResponse.json(
    { error: check.reason ?? "Permintaan lintas situs tidak diizinkan." },
    {
      status: 403,
      headers: {
        Vary: FETCH_METADATA_VARY_HEADER,
      },
    },
  );
}

/**
 * Menyensor informasi identitas pribadi (PII), alamat email, dan token rahasia
 * agar tidak pernah tercatat dalam bentuk teks polos ke log aplikasi.
 */
export function scrubPiiForLog(rawText: string): string {
  return rawText
    .replace(/\b([a-zA-Z0-9._%+-])[a-zA-Z0-9._%+-]*@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g, "$1***@$2")
    .replace(
      /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
      "[REDACTED_PRIVATE_KEY]",
    )
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi, "$1[REDACTED_TOKEN]");
}
