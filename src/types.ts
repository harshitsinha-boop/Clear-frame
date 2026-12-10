export type Category = "EMERGENCY" | "POLITICS" | "SPORTS" | "ENTERTAINMENT";
export type Verdict = "BREAKING" | "DEVELOPING" | "NOT BREAKING" | "UNVERIFIED";
export type Label = "Free to use" | "Free with credit" | "Needs review";
export type Lane = "Incident" | "Context" | "Social";

export interface Understanding {
  language: string;
  english_script: string;
  category: Category;
  secondary_category: Category | null;
  event: string;
  place: string;
  admin_area: string;
  event_time_iso: string | null;
  people: string[];
  orgs: string[];
  teams: string[];
  players: string[];
  hazard_type: string;
  numbers: string[];
  incident_queries: string[];
  context_queries: string[];
  local_language_queries: string[];
  script_lines: string[];
}

export interface Gate {
  name: string;
  pass: boolean;
  reason: string;
  sources: string[];
}

export interface Visual {
  lane: Lane;
  url: string;
  thumb: string;
  title: string;
  source_url: string;
  owner: string;
  time: string;
  description: string;
  label: Label;
  reason: string;
  credit: string;
  script_line: string;
  distance_m?: number;
  taken_min_after?: number;
}

export interface Rejected {
  title: string;
  url: string;
  reason: string;
  caught_by: string;
}

export interface AgentResult {
  understanding: Understanding | null;
  verdict: Verdict;
  gates: Gate[];
  explanation: string;
  visuals: Visual[];
  rejected: Rejected[];
  rightsYield: { found: number; kept: number; rejected: number; byLane: Record<Lane, { kept: number; rejected: number; found: number }> };
  log: string[];
}

export interface Headline {
  title: string;
  link: string;
  source: string;
  pubDate: string;
}

export interface LogEntry {
  station: string;
  line: string;
}
