"use client";

import { KeyRound, LogIn, ShieldAlert, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useId, useState } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { STRINGS_ID } from "@/lib/strings.id";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const identifierInputId = useId();
  const passwordInputId = useId();
  const emailInputId = useId();
  const errorBannerId = useId();

  const initialErrorParam = searchParams.get("error");
  const nextPath = searchParams.get("next") ?? undefined;

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [submittingPassword, setSubmittingPassword] = useState(false);
  const [submittingEmail, setSubmittingEmail] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(initialErrorParam);
  const [customErrorMessage, setCustomErrorMessage] = useState<string | null>(null);

  const handlePasswordSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingPassword || submittingEmail) {
      return;
    }

    if (!identifier.trim() || !password) {
      setErrorCode("credentials");
      setCustomErrorMessage(STRINGS_ID.loginPage.invalidCredentialsDescription);
      return;
    }

    setSubmittingPassword(true);
    setErrorCode(null);
    setCustomErrorMessage(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          next: nextPath,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        redirectTo?: string;
      };

      if (!res.ok || !data.ok) {
        setErrorCode("credentials");
        setCustomErrorMessage(data.error ?? STRINGS_ID.loginPage.invalidCredentialsDescription);
        setSubmittingPassword(false);
        return;
      }

      router.push(data.redirectTo || "/");
      router.refresh();
    } catch {
      setErrorCode("credentials");
      setCustomErrorMessage(STRINGS_ID.loginPage.invalidCredentialsDescription);
      setSubmittingPassword(false);
    }
  };

  const handleEmailSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingEmail || submittingPassword) {
      return;
    }

    if (!email.trim() || !email.includes("@")) {
      setErrorCode("unregistered");
      setCustomErrorMessage(null);
      return;
    }

    setSubmittingEmail(true);
    setErrorCode(null);
    setCustomErrorMessage(null);

    try {
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });

      const data = (await res.json()) as {
        allowed?: boolean;
        errorCode?: string;
      };

      if (!res.ok || !data.allowed) {
        setErrorCode(data.errorCode === "DOMAIN_NOT_ALLOWED" ? "domain" : "unregistered");
        setSubmittingEmail(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setErrorCode("unregistered");
      setSubmittingEmail(false);
    }
  };

  const isDomainError = errorCode === "domain";
  const isCredentialsError = errorCode === "credentials";

  return (
    <Card className="w-full max-w-md shadow-sm" data-testid="login-card">
      <CardHeader className="items-center text-center">
        <BrandMark size="lg" variant="onLight" />
        <p className="mt-2.5 text-xs font-bold tracking-wide text-[var(--brand-700)]">
          {STRINGS_ID.app.shortName}
        </p>
        <p className="text-[11px] font-medium text-[var(--text-muted)]">
          {STRINGS_ID.app.facultyName}
        </p>
        <CardTitle className="mt-3 text-lg">{STRINGS_ID.loginPage.heading}</CardTitle>
        <CardDescription>{STRINGS_ID.loginPage.subtitle}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <div aria-live="polite">
          {errorCode ? (
            <div
              id={errorBannerId}
              role="alert"
              data-testid="login-error-alert"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--status-revision-dot)]/40 bg-[var(--status-revision-bg)] p-3.5 text-xs text-[var(--status-revision-fg)]"
            >
              {isDomainError ? (
                <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <div>
                <p className="font-bold">
                  {isDomainError
                    ? STRINGS_ID.loginPage.domainErrorTitle
                    : isCredentialsError
                      ? STRINGS_ID.loginPage.invalidCredentialsTitle
                      : STRINGS_ID.loginPage.unregisteredTitle}
                </p>
                <p className="mt-0.5 leading-relaxed">
                  {isDomainError
                    ? STRINGS_ID.loginPage.domainErrorDescription
                    : isCredentialsError
                      ? (customErrorMessage ?? STRINGS_ID.loginPage.invalidCredentialsDescription)
                      : STRINGS_ID.loginPage.unregisteredDescription}
                </p>
              </div>
            </div>
          ) : null}
        </div>

        {/* Form Login Utama: Email/Username & Kata Sandi (MySQL / Store Akun) */}
        <form
          method="post"
          onSubmit={(e) => void handlePasswordSignIn(e)}
          noValidate
          className="space-y-3"
          data-testid="password-login-form"
        >
          <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--brand-700)]">
            <KeyRound aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{STRINGS_ID.loginPage.passwordSectionHeading}</span>
          </p>

          <div>
            <label
              htmlFor={identifierInputId}
              className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
            >
              {STRINGS_ID.loginPage.identifierInputLabel}
            </label>
            <input
              id={identifierInputId}
              name="identifier"
              type="text"
              required
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              value={identifier}
              onChange={(event) => {
                setIdentifier(event.target.value);
                if (errorCode) {
                  setErrorCode(null);
                  setCustomErrorMessage(null);
                }
              }}
              aria-describedby={errorCode ? errorBannerId : undefined}
              placeholder={STRINGS_ID.loginPage.identifierInputPlaceholder}
              data-testid="login-identifier-input"
              className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--text)]"
            />
          </div>

          <div>
            <label
              htmlFor={passwordInputId}
              className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
            >
              {STRINGS_ID.loginPage.passwordInputLabel}
            </label>
            <input
              id={passwordInputId}
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (errorCode) {
                  setErrorCode(null);
                  setCustomErrorMessage(null);
                }
              }}
              aria-describedby={errorCode ? errorBannerId : undefined}
              placeholder={STRINGS_ID.loginPage.passwordInputPlaceholder}
              data-testid="login-password-input"
              className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--text)]"
            />
          </div>

          <button
            type="submit"
            disabled={submittingPassword}
            data-testid="login-password-submit"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-900)] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[var(--brand-800)] disabled:opacity-60"
          >
            <LogIn aria-hidden="true" className="h-4 w-4" />
            <span>
              {submittingPassword
                ? STRINGS_ID.loginPage.submittingButton
                : STRINGS_ID.loginPage.passwordSubmitButton}
            </span>
          </button>
        </form>

        {/* Pembatas menuju OAuth Google Institusi */}
        <div className="relative flex items-center justify-center border-t border-[var(--border)] pt-4">
          <span className="text-[11px] font-medium text-[var(--text-muted)]">
            {STRINGS_ID.loginPage.orGoogleDivider}
          </span>
        </div>

        {/* Tombol OAuth Google Redirect */}
        <a
          href="/api/auth/google"
          data-testid="google-oauth-link"
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-xs font-bold text-[var(--text)] shadow-2xs transition-colors hover:border-[var(--brand-700)] hover:bg-[var(--surface-subtle)]"
        >
          <LogIn aria-hidden="true" className="h-4 w-4" />
          <span>{STRINGS_ID.loginPage.googleButton}</span>
        </a>

        {/* Form Verifikasi Allowlist Email Google */}
        <form
          method="post"
          onSubmit={(e) => void handleEmailSignIn(e)}
          noValidate
          className="space-y-3"
        >
          <div>
            <label
              htmlFor={emailInputId}
              className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
            >
              {STRINGS_ID.loginPage.emailInputLabel}
            </label>
            <input
              id={emailInputId}
              name="email"
              type="email"
              required
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (errorCode) {
                  setErrorCode(null);
                  setCustomErrorMessage(null);
                }
              }}
              aria-describedby={errorCode ? errorBannerId : undefined}
              placeholder={STRINGS_ID.loginPage.emailInputPlaceholder}
              data-testid="login-email-input"
              className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--text)]"
            />
          </div>

          <button
            type="submit"
            disabled={submittingEmail}
            data-testid="login-verify-submit"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5 text-xs font-bold text-[var(--text)] hover:border-[var(--brand-700)] hover:bg-[var(--brand-100)] disabled:opacity-60"
          >
            {STRINGS_ID.loginPage.verifyEmailButton}
          </button>
        </form>

        <div className="text-center">
          <Link
            href="/"
            className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] hover:underline"
          >
            {STRINGS_ID.states.backToHome}
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--bg)] px-4 py-12">
      <Suspense fallback={null}>
        <LoginFormContent />
      </Suspense>
    </main>
  );
}
