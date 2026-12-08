"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ErrorState } from "@/components/ui/StateViews";
import { STRINGS_ID } from "@/lib/strings.id";

const GOOGLE_CONNECTION_ERROR_HINTS = [
  "enotfound",
  "eai_again",
  "oauth2.googleapis.com",
  "google",
  "koneksi",
  "terputus",
  "fetch failed",
] as const;

const GOOGLE_AUTH_TOKEN_ERROR_HINTS = [
  "googleauthtokenerror",
  "invalid_grant",
  "kedaluwarsa atau dicabut",
  "token has been expired or revoked",
  "unauthorized_client",
] as const;

const GOOGLE_TIMEOUT_ERROR_HINTS = [
  "googletimeouterror",
  "batas waktu tunggu",
  "timeout",
] as const;

function matchesHints(error: Error, hints: readonly string[]): boolean {
  const normalized = `${error.name} ${error.message}`.toLowerCase();
  return hints.some((hint) => normalized.includes(hint));
}

export default function AppGroupError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const isAuthTokenError = matchesHints(error, GOOGLE_AUTH_TOKEN_ERROR_HINTS);
  const isTimeoutError = !isAuthTokenError && matchesHints(error, GOOGLE_TIMEOUT_ERROR_HINTS);
  const isGoogleError =
    !isAuthTokenError && !isTimeoutError && matchesHints(error, GOOGLE_CONNECTION_ERROR_HINTS);

  const title = isAuthTokenError
    ? STRINGS_ID.states.googleAuthTokenErrorTitle
    : isTimeoutError
      ? STRINGS_ID.states.googleTimeoutErrorTitle
      : isGoogleError
        ? STRINGS_ID.states.googleConnectionErrorTitle
        : STRINGS_ID.states.errorDefaultTitle;
  const description = isAuthTokenError
    ? STRINGS_ID.states.googleAuthTokenErrorDescription
    : isTimeoutError
      ? STRINGS_ID.states.googleTimeoutErrorDescription
      : isGoogleError
        ? STRINGS_ID.states.googleConnectionErrorDescription
        : STRINGS_ID.states.errorDefaultDescription;

  return (
    <div data-testid="app-error-boundary" className="mx-auto flex max-w-2xl flex-col gap-3 py-6">
      <ErrorState
        title={title}
        description={description}
        onRetry={() => {
          startTransition(() => {
            router.refresh();
            reset();
          });
        }}
      />
      <div className="flex justify-center">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
        >
          {STRINGS_ID.states.backToHome}
        </Link>
      </div>
    </div>
  );
}
