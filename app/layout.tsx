import type { Metadata, Viewport } from "next";

import { AuthProvider } from "@/components/AuthProvider";
import { LanguageProvider } from "@/components/LanguageProvider";

import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: "Dukaan Saathi — Aap boliye, Saathi likhega",
  description:
    "Voice-first udhaar ledger for India's kirana shops. Boliye aur Saathi likh dega — udhaar, payment aur customer balances, ek hi jagah.",
  manifest: "/manifest.webmanifest",
  applicationName: "Dukaan Saathi",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Dukaan Saathi",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "Dukaan Saathi — Your shop, in your words",
    description:
      "Aap boliye, Saathi likhega. Voice-led udhaar and payments for neighbourhood kirana shops.",
    images: ["/og.png"],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    images: ["/og.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#1B4332",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <LanguageProvider>
          <AuthProvider>{children}</AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
