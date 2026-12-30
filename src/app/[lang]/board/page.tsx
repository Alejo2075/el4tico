import type { Metadata } from "next";
import { BoardPanel } from "@/board/panel";
import { DebateRow } from "@/board/summary";
import { pageDictionary } from "@/i18n/page-dictionary";
import { kicker, section, title } from "@/lib/ui";
import { getDebates } from "@/reports/feed";

export async function generateMetadata({ params }: PageProps<"/[lang]/board">): Promise<Metadata> {
  return { title: (await pageDictionary(params)).dict.board.title };
}

export default async function BoardPage({ params }: PageProps<"/[lang]/board">) {
  const { lang, dict } = await pageDictionary(params);
  const debates = await getDebates().catch((error) => {
    console.error(error);
    return null;
  });
  // eslint-disable-next-line react-hooks/purity -- a server render
  const now = Date.now();
  const open = debates?.filter((d) => Date.parse(d.closes_at) > now);

  return (
    <>
      <h1 className={title}>{dict.board.title}</h1>
      <p className="text-sm text-muted">{dict.board.intro}</p>
      <BoardPanel lang={lang} dict={dict} now={now} />
      <section className={section}>
        <h2 className={kicker}>{dict.board.explore}</h2>
        {!open && <p role="alert">{dict.feed.error}</p>}
        {open?.length === 0 && <p className="py-3 text-muted">{dict.board.empty}</p>}
        <ul className="divide-y divide-rule">
          {open?.map((debate) => <DebateRow key={debate.id} lang={lang} dict={dict} now={now} debate={debate} />)}
        </ul>
      </section>
    </>
  );
}
