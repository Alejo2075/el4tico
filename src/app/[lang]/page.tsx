import { pageDictionary } from "@/i18n/page-dictionary";
import { kicker } from "@/lib/ui";
import { Composer } from "@/reports/composer";
import { getAlerts, getDebates, getReports } from "@/reports/feed";
import { FeedView } from "@/reports/feed-view";

export default async function FeedPage({ params }: PageProps<"/[lang]">) {
  const { lang, dict } = await pageDictionary(params);

  let data;
  try {
    data = await Promise.all([getReports(), getAlerts(), getDebates()]);
  } catch (error) {
    console.error(error);
  }
  if (!data) return <p role="alert">{dict.feed.error}</p>;
  const [reports, alerts, debates] = data;

  return (
    <>
      {alerts.map((alert) => (
        <aside key={alert.id} className="mb-6 border-y border-accent py-3">
          <p className={`${kicker} text-accent`}>{dict.feed.alerts}</p>
          <h2 className="font-bold">{alert.title}</h2>
          <p>{alert.body}</p>
          <a href={alert.source_url} rel="noreferrer nofollow" className="text-sm underline underline-offset-4">
            {dict.common.source}
          </a>
        </aside>
      ))}
      <Composer lang={lang} dict={dict} recent={reports} />
      <FeedView reports={reports} debates={debates.slice(0, 10)} lang={lang} dict={dict} />
    </>
  );
}
