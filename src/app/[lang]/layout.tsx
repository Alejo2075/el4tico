import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Header } from "@/components/header";
import { Offline } from "@/components/offline";
import { locales } from "@/i18n/locales";
import { pageDictionary } from "@/i18n/page-dictionary";
import "../globals.css";

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { dict } = await pageDictionary(params);
  return {
    metadataBase: process.env.SITE_URL ? new URL(process.env.SITE_URL) : undefined,
    title: { default: `EL4TICO · ${dict.tagline}`, template: "%s · EL4TICO" },
    description: dict.description,
    openGraph: { siteName: "EL4TICO", images: "/brand/share.jpg" },
  };
}

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang, dict } = await pageDictionary(params);

  return (
    <html lang={lang}>
      <body>
        <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
          <Header lang={lang} nav={dict.nav} switchLanguage={dict.switchLanguage} />
          <Offline text={dict.feed.offline} />
          <main className="flex-1 px-4 py-6">{children}</main>
          <footer className="border-t border-rule px-4 py-4 text-sm text-muted">
            <p className="font-semibold text-paper">{dict.tagline}</p>
            <p>{dict.anonymity}</p>
            <Link href={`/${lang}/officials`} className="mt-2 inline-block underline underline-offset-4">
              {dict.officials.title}
            </Link>
          </footer>
        </div>
      </body>
    </html>
  );
}
