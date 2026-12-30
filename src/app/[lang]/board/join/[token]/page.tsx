import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Join } from "@/board/join";
import { pageDictionary } from "@/i18n/page-dictionary";

export async function generateMetadata({ params }: PageProps<"/[lang]/board/join/[token]">): Promise<Metadata> {
  return { title: (await pageDictionary(params)).dict.board.title, robots: { index: false }, referrer: "no-referrer" };
}

export default async function JoinPage({ params }: PageProps<"/[lang]/board/join/[token]">) {
  const { lang, dict } = await pageDictionary(params);
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  return <Join lang={lang} dict={dict} link={token} />;
}
