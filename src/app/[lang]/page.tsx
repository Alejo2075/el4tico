import { pageDictionary } from "@/i18n/page-dictionary";
import { Composer } from "@/reports/composer";
import { FeedList } from "@/reports/feed-list";

export default async function FeedPage({ params }: PageProps<"/[lang]">) {
  const { lang, dict } = await pageDictionary(params);

  return (
    <>
      <Composer composer={dict.composer} categories={dict.categories} categoryGroups={dict.categoryGroups} />
      <h1 className="text-2xl font-bold">{dict.feed.title}</h1>
      <FeedList lang={lang} dict={dict} />
    </>
  );
}
