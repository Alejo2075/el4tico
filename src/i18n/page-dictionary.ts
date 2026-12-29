import { notFound } from "next/navigation";
import { dictionaries } from "./dictionaries";
import { hasLocale } from "./locales";

export async function pageDictionary(params: Promise<{ lang: string }>) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return { lang, dict: dictionaries[lang] };
}
