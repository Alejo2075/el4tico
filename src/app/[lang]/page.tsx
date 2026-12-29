import { pageDictionary } from "@/i18n/page-dictionary";

export default async function FeedPage({ params }: PageProps<"/[lang]">) {
  const { dict } = await pageDictionary(params);

  return (
    <>
      <h1 className="text-2xl font-bold">{dict.feed.title}</h1>
      <p className="mt-4 text-muted">{dict.feed.empty}</p>
    </>
  );
}
