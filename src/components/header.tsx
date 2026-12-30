"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";

type Props = { lang: Locale; nav: Dictionary["nav"]; switchLanguage: string };

export function Header({ lang, nav, switchLanguage }: Props) {
  const pathname = usePathname();
  const other: Locale = lang === "es" ? "en" : "es";
  const tabs = [
    { href: `/${lang}`, label: nav.feed },
    { href: `/${lang}/map`, label: nav.map },
    { href: `/${lang}/board`, label: nav.board },
  ];

  return (
    <header className="sticky top-0 z-10 border-b border-rule bg-ink">
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <Link href={`/${lang}`}>
          {/* A tiny fixed file: next/image would add work and bytes. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/wordmark.webp" alt="EL4TICO" width={96} height={36} />
        </Link>
        <div className="flex gap-4 text-sm text-muted">
          <Link href={`/${lang}/search`}>{nav.search}</Link>
          <Link href={`/${lang}/account`}>{nav.account}</Link>
          <Link href={pathname.replace(`/${lang}`, `/${other}`)} lang={other} aria-label={switchLanguage}>
            {other.toUpperCase()}
          </Link>
        </div>
      </div>
      <nav aria-label={nav.label} className="grid grid-cols-3">
        {tabs.map((tab) => {
          const current = pathname === tab.href || (tab.href.endsWith("/board") && pathname.startsWith(`${tab.href}/`));
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={current ? "page" : undefined}
              className={`border-b-2 py-2 text-center text-sm font-semibold uppercase tracking-widest ${current ? "border-accent" : "border-transparent text-muted"}`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
