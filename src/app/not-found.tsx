import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { STRINGS_ID } from "@/lib/strings.id";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--bg)] px-4 py-12">
      <Card className="flex max-w-md flex-col items-center gap-3 px-6 py-12 text-center">
        <h1 className="text-lg font-bold text-[var(--text)]">{STRINGS_ID.states.notFoundTitle}</h1>
        <p className="text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
          {STRINGS_ID.states.notFoundDescription}
        </p>
        <Link
          href="/"
          className="mt-2 inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--brand-900)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-700)]"
        >
          {STRINGS_ID.states.backToHome}
        </Link>
      </Card>
    </main>
  );
}
