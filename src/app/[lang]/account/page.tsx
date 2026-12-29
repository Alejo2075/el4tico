import type { Metadata } from "next";
import { pageDictionary } from "@/i18n/page-dictionary";
import { AccountPanel } from "./panel";

export const metadata: Metadata = { robots: { index: false } };

export default async function AccountPage({ params }: PageProps<"/[lang]/account">) {
  const { lang, dict } = await pageDictionary(params);
  return <AccountPanel lang={lang} dict={dict} />;
}
