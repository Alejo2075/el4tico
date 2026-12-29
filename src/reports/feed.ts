import { createClientFromEnv } from "@aws-amplifygen3/backend-client-js";
import { unstable_cache } from "next/cache";
import type { Category, Province } from "./catalog";

export type Report = {
  id: number;
  category: Category;
  body: string;
  province: Province;
  created_at: string;
};

export const feedTag = "reports";

// Cached so that a traffic spike does not reach the database. Errors are not cached.
export const getReports = unstable_cache(
  async (): Promise<Report[]> => {
    const { data, error } = await createClientFromEnv()
      .from("reports")
      .select("id, category, body, province, created_at")
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) throw new Error(`Could not read reports: ${error.code}`);
    return data as unknown as Report[];
  },
  ["reports-feed"],
  { tags: [feedTag], revalidate: 30 },
);
