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
  ];

  return (
    <header className="sticky top-0 border-b border-rule bg-ink">
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-xl font-bold tracking-tight">EL4TICO</span>
        <Link href={pathname.replace(`/${lang}`, `/${other}`)} lang={other} className="text-sm text-muted">
          {switchLanguage}
        </Link>
      </div>
      <nav aria-label={nav.label} className="grid grid-cols-2">
        {tabs.map((tab) => {
          const current = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={current ? "page" : undefined}
              className={`border-b-2 py-3 text-center ${current ? "border-accent" : "border-transparent text-muted"}`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
