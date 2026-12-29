import type { Metadata } from "next";
import { pageDictionary } from "@/i18n/page-dictionary";
import { ReviewPanel } from "./panel";

export const metadata: Metadata = { robots: { index: false } };

export default async function ReviewPage({ params }: PageProps<"/[lang]/review">) {
  const { dict } = await pageDictionary(params);
  return <ReviewPanel dict={dict} />;
}
