import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { BackToTop } from "@/components/BackToTop";
import { HideOnAdmin } from "@/components/HideOnAdmin";
import { CtaSection } from "@/components/home/CtaSection";
import { SITE } from "@/config/site";
import { LangProvider } from "@/i18n/client";
import { OG_LOCALE } from "@/i18n/metadata";
import { getI18n } from "@/i18n/server";

const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await getI18n();
  const title = t("meta.siteTitle", { company: SITE.name });
  const description = t("meta.tagline");
  return {
    metadataBase: new URL(SITE.siteUrl),
    title: { default: title, template: `%s | ${SITE.short}` },
    description,
    openGraph: { type: "website", locale: OG_LOCALE[lang], siteName: SITE.name, title, description, images: [{ url: "/og.png", width: 1200, height: 630, alt: SITE.name }] },
    twitter: { card: "summary_large_image", title, description, images: ["/og.png"] },
  };
}

// viewport-fit=cover: konten bisa sampai tepi layar (poni); jarak aman diatur dengan env(safe-area-inset-*).
export const viewport: Viewport = { themeColor: "#14144a", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { lang, t } = await getI18n();
  return (
    <html lang={lang} className={`${poppins.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <LangProvider lang={lang}>
        <a
          href="#konten"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-white"
        >
          {t("common.skipToContent")}
        </a>
        <SiteHeader />
        <main id="konten" className="flex-1">
          {children}
        </main>
        {/* penutup halaman: ajakan ke web utama + copyright (tidak ada footer terpisah) */}
        <HideOnAdmin>
          <CtaSection />
        </HideOnAdmin>
        <BackToTop />
        </LangProvider>
      </body>
    </html>
  );
}
