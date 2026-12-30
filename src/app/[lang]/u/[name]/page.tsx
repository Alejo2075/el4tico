import { ReportCard } from "@/components/report-card";
import { pageDictionary } from "@/i18n/page-dictionary";
import { title } from "@/lib/ui";
import { reportColumns, type Report } from "@/reports/catalog";
import { anonymous } from "@/reports/feed";
import { Follow } from "./follow";

export default async function ProfilePage({ params }: PageProps<"/[lang]/u/[name]">) {
  const { lang, dict } = await pageDictionary(params);
  const { name } = await params;
  const client = anonymous();
  const profiles = /^[a-z0-9_]{3,20}$/.test(name)
    ? await client.from("profiles").select("username, followers").eq("username", name)
    : null;
  const profile = (profiles?.data as { username: string; followers: number }[] | null)?.[0];
  if (!profile) return <p>{dict.profile.notFound}</p>;

  const { data } = await client
    .from("report_feed")
    .select(reportColumns)
    .eq("status", "published")
    .eq("signature", name)
    .order("created_at", { ascending: false })
    .limit(30);

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className={title}>@{profile.username}</h1>
          <p className="text-muted">
            {profile.followers} {dict.account.followers}
          </p>
        </div>
        <Follow username={profile.username} text={dict.profile} />
      </div>
      <ul className="mt-4 divide-y divide-rule border-t border-rule">
        {((data ?? []) as unknown as Report[]).map((report) => (
          <li key={report.id}>
            <ReportCard report={report} lang={lang} dict={dict} />
          </li>
        ))}
      </ul>
    </>
  );
}
