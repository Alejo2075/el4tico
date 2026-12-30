import Link from "next/link";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { kicker } from "@/lib/ui";
import { remaining } from "./time";

type Props = {
  lang: Locale;
  dict: Dictionary;
  now: number;
  debate: { id: number; title: string; visibility: "public" | "request" | "invite"; closes_at: string; members: number; messages: number };
  note?: string;
};

export function DebateRow({ lang, dict, now, debate, note }: Props) {
  const text = dict.board;
  const left = remaining(debate.closes_at, now);
  return (
    <li className="py-3">
      <p className={kicker} suppressHydrationWarning>
        <span className={debate.visibility === "public" ? "text-accent" : ""}>{text.visibility[debate.visibility]}</span>
        {" · "}
        {left ? `${text.closesIn} ${left}` : text.closed}
      </p>
      <Link href={`/${lang}/board/${debate.id}`} className="block break-words text-lg font-bold">{debate.title}</Link>
      <p className="text-sm text-muted">
        {debate.members} {text.members} · {debate.messages} {text.messages}
        {note && <span className="text-accent"> · {note}</span>}
      </p>
    </li>
  );
}
