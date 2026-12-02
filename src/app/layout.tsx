import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { STRINGS_ID } from "@/lib/strings.id";
import "@/styles/tokens.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${STRINGS_ID.app.shortName} — ${STRINGS_ID.app.fullName}`,
  description: STRINGS_ID.app.metaDescription,
};

export const viewport: Viewport = {
  colorScheme: "light dark",
};

const FOUC_THEME_SCRIPT = `
(function () {
  try {
    var stored = localStorage.getItem("color-scheme");
    if (stored === "light" || stored === "dark") {
      var meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.setAttribute("content", stored);
      document.documentElement.dataset.theme = stored;
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning className={plusJakartaSans.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: FOUC_THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
