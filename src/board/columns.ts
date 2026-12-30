export type DebateSummary = {
  id: number;
  host_alias: string;
  title: string;
  topic: string;
  visibility: "public" | "request" | "invite";
  closes_at: string;
  members: number;
  messages: number;
  created_at: string;
};

export const debateColumns = "id, host_alias, title, topic, visibility, closes_at, members, messages, created_at";
