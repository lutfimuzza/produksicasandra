import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { auth } from "@/auth";
import { Providers } from "@/components/providers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export async function generateMetadata(): Promise<Metadata> {
  let appName = "Produksi Casandra";
  let iconUrl = "/icon.svg";
  try {
    const res = await fetch(`${API_URL}/api/settings/public`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(1000),
    });
    if (res.ok) {
      const json = await res.json();
      if (json.data?.appName) appName = json.data.appName;
      if (json.data?.logo) iconUrl = `${API_URL}${json.data.logo}`;
    }
  } catch {}

  return {
    title: `${appName} — Manajemen Produksi & Multi-Plant Konveksi`,
    description: "Sistem Manajemen Produksi Baju, Resep BOM, Stok Multi-Plant, dan Keuangan Konveksi",
    icons: {
      icon: iconUrl,
      shortcut: iconUrl,
      apple: iconUrl,
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#0f766e",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  return (
    <html lang="id" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans min-h-screen overflow-x-hidden`}>
        <Providers session={session}>{children}</Providers>
      </body>
    </html>
  );
}
