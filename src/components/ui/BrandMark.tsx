import { STRINGS_ID } from "@/lib/strings.id";

export interface BrandMarkProps {
  size?: "sm" | "md" | "lg";
  variant?: "onDark" | "onLight";
}

const SIZE_CLASSES: Record<NonNullable<BrandMarkProps["size"]>, string> = {
  sm: "h-9 w-9 rounded-lg text-xs",
  md: "h-11 w-11 rounded-xl text-sm",
  lg: "h-14 w-14 rounded-2xl text-lg",
};

/**
 * Monogram teks sederhana "SF" sebagai identitas resmi fakultas
 * (tidak menggambar ulang lambang institusi atau simbol keagamaan).
 */
export function BrandMark({ size = "md", variant = "onDark" }: BrandMarkProps) {
  const officialLogoPath = process.env.NEXT_PUBLIC_BRAND_LOGO_PATH?.trim();
  const paletteClass =
    variant === "onDark"
      ? "border border-white/25 bg-white/15 text-white ring-2 ring-[var(--accent-500)]/60"
      : "border border-[var(--border)] bg-[var(--brand-900)] text-white";

  return (
    <div
      aria-hidden="true"
      className={`inline-flex shrink-0 select-none items-center justify-center overflow-hidden font-bold tracking-tight ${SIZE_CLASSES[size]} ${paletteClass}`}
    >
      {officialLogoPath ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={officialLogoPath} alt="" className="h-full w-full object-contain p-1" />
      ) : (
        STRINGS_ID.app.monogram
      )}
    </div>
  );
}
