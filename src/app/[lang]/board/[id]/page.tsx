import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Room } from "@/board/room";
import { pageDictionary } from "@/i18n/page-dictionary";

export async function generateMetadata({ params }: PageProps<"/[lang]/board/[id]">): Promise<Metadata> {
  return { title: (await pageDictionary(params)).dict.board.title, robots: { index: false } };
}

// Read in the browser with the reader's own session: most debates are not public.
export default async function DebatePage({ params }: PageProps<"/[lang]/board/[id]">) {
  const { lang, dict } = await pageDictionary(params);
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  return <Room lang={lang} dict={dict} id={Number(id)} />;
}
