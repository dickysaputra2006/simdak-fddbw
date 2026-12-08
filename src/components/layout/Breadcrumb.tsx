import Link from "next/link";
import { ChevronRight, House } from "lucide-react";
import { STRINGS_ID } from "@/lib/strings.id";

export interface BreadcrumbSegment {
  label: string;
  href?: string;
}

export interface BreadcrumbProps {
  items: readonly BreadcrumbSegment[];
}

/**
 * Jejak navigasi halaman (Breadcrumb):
 * ikon rumah di depan, pemisah ">", dan segmen terakhir tebal.
 */
export function Breadcrumb({ items }: BreadcrumbProps) {
  return (
    <nav aria-label={STRINGS_ID.a11y.breadcrumbNav} className="mb-3 print:hidden">
      <ol className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
        <li className="inline-flex items-center gap-1.5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-medium text-[var(--brand-fg)] transition-colors hover:underline"
          >
            <House aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>{STRINGS_ID.sidebarMenu.beranda}</span>
          </Link>
        </li>
        {items.map((segment, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={`${segment.label}-${index}`} className="inline-flex items-center gap-1.5">
              <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 opacity-65" />
              {segment.href && !isLast ? (
                <Link
                  href={segment.href}
                  className="font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text)] hover:underline"
                >
                  {segment.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className="font-bold text-[var(--text)]"
                >
                  {segment.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
