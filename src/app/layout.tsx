import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { PageZoomGuard } from "@/components/layout/PageZoomGuard";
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
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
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
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} touch-pan-x touch-pan-y`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: FOUC_THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh touch-pan-x touch-pan-y antialiased">
        <PageZoomGuard />
        {children}
      </body>
    </html>
  );
}
