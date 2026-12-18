import type { Metadata, Viewport } from "next";
import { Geist, Instrument_Serif } from "next/font/google";
import "./globals.css";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://stefan-photo-map.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Stefan Nasturas — Photography",
    template: "%s — Stefan Nasturas",
  },
  description:
    "A chronological atlas of photographs by Stefan Nasturas. Pan, zoom, and follow the light through time.",
  applicationName: "Stefan Photo Map",
  authors: [{ name: "Stefan Nasturas" }],
  creator: "Stefan Nasturas",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteUrl,
    siteName: "Stefan Nasturas — Photography",
    title: "Stefan Nasturas — Photography",
    description:
      "A chronological atlas of photographs by Stefan Nasturas. Pan, zoom, and follow the light through time.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Stefan Nasturas — Photography",
    description:
      "A chronological atlas of photographs by Stefan Nasturas. Pan, zoom, and follow the light through time.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0a08",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${instrumentSerif.variable} bg-ink`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-ink font-sans text-paper antialiased">
        {children}
      </body>
    </html>
  );
}
