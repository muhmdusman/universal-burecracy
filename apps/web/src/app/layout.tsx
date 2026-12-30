import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono, Noto_Naskh_Arabic, Noto_Sans_Devanagari, Noto_Sans_Math } from "next/font/google";
import { Providers } from "@/components/providers";
import { SiteFooter } from "@/components/shell/site-footer";
import { SiteHeader } from "@/components/shell/site-header";
import { localeBootScript } from "@/i18n/config";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });
const naskh = Noto_Naskh_Arabic({ variable: "--font-naskh", subsets: ["arabic"], weight: ["400", "500", "600", "700"], display: "swap", preload: false });
// Arrows and technical symbols (→ ⇒ ↗) are not in Geist's Latin subsets; this keeps them crisp on systems without symbol fonts.
const symbols = Noto_Sans_Math({ variable: "--font-symbols", weight: "400", display: "swap" });
const devanagari = Noto_Sans_Devanagari({ variable: "--font-devanagari", subsets: ["devanagari"], weight: ["400", "500", "600"], display: "swap", preload: false });

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://clearpath.example";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "ClearPath: the bureaucracy & opportunity operating system",
    template: "%s · ClearPath",
  },
  description:
    "Type where you are and what you want to pull off. ClearPath compiles verified official requirements into an interactive plan: dependency graph, backward deadlines, rejection pre-flight, hidden costs, contradictions and printable action kits. Free, no login, runs in your browser.",
  applicationName: "ClearPath",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
  openGraph: {
    title: "ClearPath",
    description: "Verified, dated, step-by-step plans for visas, scholarships, documents and everyday legal survival. $0 runtime.",
    type: "website",
  },
  alternates: { types: { "text/plain": "/llms.txt" } },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f8f5" },
    { media: "(prefers-color-scheme: dark)", color: "#151a24" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      dir="ltr"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${naskh.variable} ${devanagari.variable} ${symbols.variable} h-full`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: localeBootScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="bg-primary text-primary-foreground sr-only z-[100] rounded-lg px-3 py-2 focus:not-sr-only focus:fixed focus:start-3 focus:top-3"
        >
          Skip to content
        </a>
        <Providers>
          <SiteHeader />
          <main id="main" className="flex-1" data-pagefind-body>
            {children}
          </main>
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
