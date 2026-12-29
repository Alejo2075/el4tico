import type { Metadata, Viewport } from "next";
import { Header } from "@/components/header";
import { pageDictionary } from "@/i18n/page-dictionary";
import { locales } from "@/i18n/locales";
import "../globals.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { dict } = await pageDictionary(params);
  return { title: `EL4TICO · ${dict.tagline}`, description: dict.description };
}

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang, dict } = await pageDictionary(params);

  return (
    <html lang={lang}>
      <body>
        <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
          <Header lang={lang} nav={dict.nav} switchLanguage={dict.switchLanguage} />
          <main className="flex-1 px-4 py-6">{children}</main>
          <footer className="border-t border-rule px-4 py-4 text-sm text-muted">{dict.anonymity}</footer>
        </div>
      </body>
    </html>
  );
}
