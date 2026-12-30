import { pageDictionary } from "@/i18n/page-dictionary";
import { title } from "@/lib/ui";
import { outline, project, viewBox } from "@/map/cuba";
import { MapView, type Point } from "@/map/map-view";
import { centre } from "@/map/points";
import { provinces, type Province } from "@/reports/catalog";
import { getReports } from "@/reports/feed";

// Our own outline, drawn here: no map library and no third party.
export default async function MapPage({ params }: PageProps<"/[lang]/map">) {
  const { lang, dict } = await pageDictionary(params);

  let reports;
  try {
    reports = await getReports();
  } catch (error) {
    console.error(error);
    return <p role="alert">{dict.feed.error}</p>;
  }
  const centres = Object.fromEntries(
    (Object.keys(provinces) as Province[]).map((code) => [code, centre(code)]),
  ) as Record<Province, Point>;

  return (
    <>
      <h1 className={title}>{dict.map.title}</h1>
      <MapView
        lang={lang}
        dict={dict}
        centres={centres}
        // eslint-disable-next-line react-hooks/purity -- a server render
        now={Date.now()}
        viewBox={`-30 -40 ${viewBox.width + 60} ${viewBox.height + 70}`}
        reports={reports.map((r) => ({
          ...r,
          point: r.lat === null || r.lng === null ? null : project(Number(r.lat), Number(r.lng)),
        }))}
      >
        <path d={outline} className="fill-rule/60 stroke-muted" strokeWidth={1} />
      </MapView>
    </>
  );
}
