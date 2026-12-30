import { createClientFromEnv } from "@aws-amplifygen3/backend-client-js";
import { unstable_cache } from "next/cache";
import { debateColumns, type DebateSummary } from "@/board/columns";
import { reportColumns, type Report } from "./catalog";

export const feedTag = "reports";
const cache = { tags: [feedTag], revalidate: 30 };

export const anonymous = () => createClientFromEnv();

function rows<T>({ data, error }: { data: unknown; error: { code?: string } | null }) {
  if (error) throw new Error(`Could not read the database: ${error.code}`);
  return data as T;
}

// Cached so that a traffic spike does not reach the database. Errors are not cached.
export const getReports = unstable_cache(
  async () =>
    rows<Report[]>(
      await anonymous()
        .from("report_feed")
        .select(reportColumns)
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(50),
    ),
  ["reports-feed"],
  cache,
);

export type Reply = { id: number; body: string; created_at: string };

export const getReport = unstable_cache(
  async (id: number) => {
    const client = anonymous();
    const report = rows<Report[]>(
      await client.from("report_feed").select(reportColumns).eq("id", id).eq("status", "published"),
    )[0];
    const replies = report
      ? rows<Reply[]>(
          await client.from("replies").select("id, body, created_at").eq("report_id", id).order("created_at").limit(100),
        )
      : [];
    return { report: report ?? null, replies };
  },
  ["report"],
  cache,
);

export type Alert = { id: number; title: string; body: string; source_url: string };

export const getAlerts = unstable_cache(
  async () =>
    rows<Alert[]>(
      await anonymous()
        .from("alerts")
        .select("id, title, body, source_url")
        .order("created_at", { ascending: false })
        .limit(3),
    ),
  ["alerts"],
  cache,
);

/** Listed debates that are still open. */
export const getDebates = unstable_cache(
  async () =>
    rows<DebateSummary[]>(
      await anonymous()
        .from("debates")
        .select(debateColumns)
        .eq("status", "published")
        .in("visibility", ["public", "request"])
        .gt("closes_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(30),
    ),
  ["debates"],
  cache,
);
