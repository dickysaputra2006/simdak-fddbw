import Link from "next/link";
import { AlertCircle, FolderOpen, ShieldAlert, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { STRINGS_ID } from "@/lib/strings.id";

export interface SkeletonBlockProps {
  className?: string;
}

export function SkeletonBlock({ className = "h-12 w-full" }: SkeletonBlockProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-lg bg-[var(--surface-subtle)] ${className}`.trim()}
    />
  );
}

export interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: LucideIcon;
}

export function EmptyState({
  title = STRINGS_ID.states.emptyDefaultTitle,
  description = STRINGS_ID.states.emptyDefaultDescription,
  icon: Icon = FolderOpen,
}: EmptyStateProps) {
  return (
    <Card className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--brand-100)] text-[var(--brand-900)]">
        <Icon aria-hidden="true" className="h-6 w-6" />
      </div>
      <h2 className="text-base font-semibold text-[var(--text)]">{title}</h2>
      <p className="max-w-md text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
        {description}
      </p>
    </Card>
  );
}

export interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = STRINGS_ID.states.errorDefaultTitle,
  description = STRINGS_ID.states.errorDefaultDescription,
  onRetry,
}: ErrorStateProps) {
  return (
    <Card
      role="alert"
      className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]">
        <AlertCircle aria-hidden="true" className="h-6 w-6" />
      </div>
      <h2 className="text-base font-semibold text-[var(--text)]">{title}</h2>
      <p className="max-w-md text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
        {description}
      </p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--brand-900)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-700)]"
        >
          {STRINGS_ID.states.retryButton}
        </button>
      ) : null}
    </Card>
  );
}

export function ForbiddenState() {
  return (
    <Card className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]">
        <ShieldAlert aria-hidden="true" className="h-6 w-6" />
      </div>
      <span className="rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-xs font-semibold text-[var(--text-muted)]">
        {STRINGS_ID.states.forbiddenCode}
      </span>
      <h1 className="text-lg font-bold text-[var(--text)]">{STRINGS_ID.states.forbiddenTitle}</h1>
      <p className="max-w-md text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
        {STRINGS_ID.states.forbiddenDescription}
      </p>
      <Link
        href="/"
        className="mt-2 inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--brand-900)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-700)]"
      >
        {STRINGS_ID.states.backToHome}
      </Link>
    </Card>
  );
}
