import type { Metadata } from "next";
import Link from "next/link";
import { headline, ReportCard } from "@/components/report-card";
import { pageDictionary } from "@/i18n/page-dictionary";
import { when } from "@/lib/format";
import { section, quiet, kicker } from "@/lib/ui";
import { provinces } from "@/reports/catalog";
import { getReport } from "@/reports/feed";
import { Photo } from "@/reports/photo";
import { ReportActions } from "@/reports/report-actions";

async function load(id: string) {
  return /^\d{1,15}$/.test(id) ? getReport(Number(id)) : { report: null, replies: [] };
}

export async function generateMetadata({ params }: PageProps<"/[lang]/r/[id]">): Promise<Metadata> {
  const { dict } = await pageDictionary(params);
  const { report } = await load((await params).id);
  if (!report) return { title: dict.report.notFound, robots: { index: false } };
  const title = `${headline(dict, report)} · ${provinces[report.province]}`;
  return { title, description: report.body ?? dict.trust[report.trust], openGraph: { title, images: "/brand/share.jpg" } };
}

export default async function ReportPage({ params }: PageProps<"/[lang]/r/[id]">) {
  const { lang, dict } = await pageDictionary(params);
  const { report, replies } = await load((await params).id);

  return (
    <>
      <Link href={`/${lang}`} className={quiet}>← {dict.report.back}</Link>
      {!report ? (
        <p className="mt-4">{dict.report.notFound}</p>
      ) : (
        <>
          <ReportCard report={report} lang={lang} dict={dict} linked={false} />
          {report.photo && <Photo id={report.id} label={dict.report.showPhoto} />}
          <ReportActions
            lang={lang}
            dict={dict}
            id={report.id}
            smsText={`EL4TICO: ${headline(dict, report)}, ${provinces[report.province]}, ${when(lang, report.created_at)}. ${report.body?.slice(0, 100) ?? ""}`.trim()}
          />
          {replies.length > 0 && (
            <section className={section}>
              <h2 className={kicker}>{dict.report.replies}</h2>
              <ul className="divide-y divide-rule">
                {replies.map((reply) => (
                  <li key={reply.id} className="py-3">
                    <p className="break-words">{reply.body}</p>
                    <p className="text-sm text-muted">{when(lang, reply.created_at)}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
