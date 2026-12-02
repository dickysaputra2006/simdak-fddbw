import type { HTMLAttributes, ReactNode } from "react";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function Card({ className = "", children, ...rest }: CardProps) {
  return (
    <div
      className={`rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-sm ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className = "", children, ...rest }: CardProps) {
  return (
    <div className={`flex flex-col gap-1.5 p-5 pb-3 ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}

export function CardTitle({
  className = "",
  children,
  ...rest
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={`text-[15px] font-semibold leading-snug text-[var(--text)] ${className}`.trim()}
      {...rest}
    >
      {children}
    </h2>
  );
}

export function CardDescription({
  className = "",
  children,
  ...rest
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={`text-xs leading-relaxed text-[var(--text-muted)] ${className}`.trim()} {...rest}>
      {children}
    </p>
  );
}

export function CardContent({ className = "", children, ...rest }: CardProps) {
  return (
    <div className={`p-5 pt-2 ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}
