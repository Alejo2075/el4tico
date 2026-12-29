import type { Locale } from "@/i18n/locales";

export function when(lang: Locale, iso: string) {
  return new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Havana",
  }).format(new Date(iso));
}
