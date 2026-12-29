import { pageDictionary } from "@/i18n/page-dictionary";

export default async function MapPage({ params }: PageProps<"/[lang]/map">) {
  const { dict } = await pageDictionary(params);

  return (
    <>
      <h1 className="text-2xl font-bold">{dict.map.title}</h1>
      <p className="mt-4 text-muted">{dict.map.empty}</p>
    </>
  );
}
