export type {
  AgentResult,
  Category,
  Gate,
  Headline,
  Lane,
  LogEntry,
  Rejected,
  Understanding,
  Visual,
} from "./types";

import type { AgentResult, Gate, Headline, Lane, LogEntry, Rejected, Understanding, Visual } from "./types";

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

declare const __VITE__: boolean;

export async function fetchSource<T = unknown>(
  source: string,
  params: Record<string, unknown> = {},
): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/fetchSource`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ source, params }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`fetchSource ${source} failed (${res.status}) ${text.slice(0, 200)}`);
  }
  const body = (await res.json()) as { ok: boolean; data?: T; error?: string };
  if (!body.ok) throw new Error(body.error ?? `fetchSource ${source} failed`);
  return body.data as T;
}

async function guarded<T>(
  source: string,
  params: Record<string, unknown>,
  log: LogEntry[],
  station: string,
): Promise<T | null> {
  try {
    return await fetchSource<T>(source, params);
  } catch (err) {
    log.push({ station, line: `skipped: ${source} — ${err instanceof Error ? err.message : "error"}` });
    return null;
  }
}

// ---------------------------------------------------------------- Gemini ----

export async function geminiJSON<T>(prompt: string): Promise<T | null> {
  try {
    const { text } = await fetchSource<{ text: string }>("gemini", { prompt, jsonMode: true });
    const cleaned = text.replace(/```json|```/g, "").trim();
    const start = cleaned.search(/[[{]/);
    if (start === -1) return null;
    return JSON.parse(cleaned.slice(start)) as T;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ RSS ----

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d)));
}

function extractTag(xml: string, tag: string): string {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? decodeEntities(m[1].trim()) : "";
}

export function parseGoogleNews(xml: string): Headline[] {
  const items = xml.split("<item>").slice(1);
  return items.slice(0, 12).map((item) => {
    const title = extractTag(item, "title");
    const link = extractTag(item, "link");
    const pubDate = extractTag(item, "pubDate");
    const srcMatch = item.match(/<source[^>]*>([\s\S]*?)<\/source>/i);
    return {
      title: title.replace(/\s+-\s+[^-]+$/, ""),
      link,
      source: srcMatch ? decodeEntities(srcMatch[1].trim()) : "Google News",
      pubDate,
    };
  });
}

// ------------------------------------------------- Stage 1: understand -----

export async function understand(script: string, log: LogEntry[]): Promise<Understanding | null> {
  const prompt = `Analyse this news script. Reply with JSON ONLY, matching exactly:
{"language":"BCP code like hi-IN or en-IN","english_script":"faithful English translation","category":"EMERGENCY|POLITICS|SPORTS|ENTERTAINMENT","secondary_category":"same enum or null","event":"one line what happened","place":"place name in India or empty","admin_area":"state or empty","event_time_iso":"ISO8601 local time of the event, or null if unknown","people":[],"orgs":[],"teams":[],"players":[],"hazard_type":"fire|flood|accident|collapse|quake|cyclone|stampede|other|empty","numbers":["casualty figures as stated"],"incident_queries":["2-4 web searches for THIS incident"],"context_queries":["2-3 searches for background around the place/topic"],"local_language_queries":["1-2 searches using local-language place names"],"script_lines":["each sentence of the script, translated to English"]}
Category rules: EMERGENCY = fire, flood, accident, collapse, quake, cyclone, stampede. POLITICS = government decisions, Parliament, elections, appointments. SPORTS = matches, records, injuries, retirements. ENTERTAINMENT = awards, festivals, celebrity deaths, film releases.

SCRIPT:
${script}`;

  const u = await geminiJSON<Understanding>(prompt);
  if (!u) {
    log.push({ station: "Understand", line: "LLM unavailable — paste a GEMINI key to enable understanding." });
    return null;
  }
  log.push({
    station: "Understand",
    line: `language ${u.language} · ${u.category}${u.event_time_iso ? ` · at ${u.event_time_iso}` : " · time unknown"}`,
  });
  return u;
}

// ------------------------------------------------------- geocoding ---------

export interface Pin {
  lat: number;
  lon: number;
  display: string;
}

export async function geocode(place: string, log: LogEntry[]): Promise<Pin | null> {
  if (!place) return null;
  const data = await guarded<Array<{ lat: string; lon: string; display_name: string }>>(
    "nominatim",
    { q: place },
    log,
    "Understand",
  );
  const hit = data?.[0];
  if (!hit) {
    log.push({ station: "Understand", line: `could not pin "${place}"` });
    return null;
  }
  log.push({ station: "Understand", line: `pinned ${hit.display_name.split(",").slice(0, 2).join(",")}` });
  return { lat: Number(hit.lat), lon: Number(hit.lon), display: hit.display_name };
}

// -------------------------------------------- Stage 2: breaking check ------

export interface ConfirmationEvidence {
  official: string[];
  outlets: string[];
  matchedTitles: string[];
}

const OFFICIAL_DOMAINS = [
  "pib.gov.in",
  "pmindia.gov.in",
  "eci.gov.in",
  "sansad.in",
  "mea.gov.in",
  "ndma.gov.in",
  "sachet.ndma.gov.in",
  "gdacs.org",
  "earthquake.usgs.gov",
  "nic.in",
];

const knownOutlets = [
  "times of india", "the hindu", "indian express", "hindustan times", "ndtv", "india today",
  "news18", "zee news", "india tv", "aaj tak", "amar ujala", "dainik", "jagran", "bhaskar",
  "livemint", "moneycontrol", "deccan herald", "the tribune", "telegraph india", "kalinga",
  "lokvmat", "abp", "tv9", "republic", "cnbc", "business standard", "financial express",
  "the wire", "scroll", "quint", "oneindia", "dna india", "free press journal", "gulf news",
];

function outletKey(host: string): string | null {
  const h = host.replace(/^www\./, "").toLowerCase();
  for (const o of knownOutlets) if (h.includes(o.replace(/\s/g, ""))) return o;
  return h.split(".").slice(-2, -1)[0] ?? null;
}

export async function confirmStory(
  u: Understanding,
  log: LogEntry[],
): Promise<ConfirmationEvidence> {
  const evidence: ConfirmationEvidence = { official: [], outlets: [], matchedTitles: [] };
  const queries = [u.event, ...u.incident_queries.slice(0, 2)].filter(Boolean);
  void queries;
  const gn = await guarded<{ xml: string }>("google_news", { q: u.event.slice(0, 90) }, log, "Confirm");
  if (gn?.xml) {
    const items = parseGoogleNews(gn.xml);
    evidence.matchedTitles.push(...items.map((i) => i.title));
    for (const it of items) {
      try {
        const host = new URL(it.link).host;
        const official = OFFICIAL_DOMAINS.some((d) => host.endsWith(d));
        if (official) {
          evidence.official.push(it.link);
        } else {
          const k = outletKey(host);
          if (k) evidence.outlets.push(k);
        }
      } catch {
        /* ignore malformed links */
      }
    }
  }
  log.push({
    station: "Confirm",
    line: `Google News: ${evidence.matchedTitles.length} stories today, ${evidence.outlets.length} outlets`,
  });

  const gdelt = await guarded<{ articles?: Array<{ url?: string; title?: string }> }>(
    "gdelt",
    { q: u.event.slice(0, 90) },
    log,
    "Confirm",
  );
  if (gdelt?.articles) {
    for (const a of gdelt.articles.slice(0, 30)) {
      if (!a.url) continue;
      try {
        const host = new URL(a.url).host;
        const official = OFFICIAL_DOMAINS.some((d) => host.endsWith(d));
        if (official) evidence.official.push(a.url);
        else {
          const k = outletKey(host);
          if (k) evidence.outlets.push(k);
        }
        if (a.title) evidence.matchedTitles.push(a.title);
      } catch {
        /* skip */
      }
    }
    log.push({ station: "Confirm", line: `GDELT added coverage check (${gdelt.articles.length} rows)` });
  }

  const officialOnly =
    u.category === "POLITICS"
      ? ["pib.gov.in", "pmindia.gov.in", "eci.gov.in", "sansad.in", "mea.gov.in"]
      : u.category === "EMERGENCY"
        ? ["gov.in", "nic.in"]
        : undefined;

  const tav = await guarded<{ results?: Array<{ url: string; title: string }> }>(
    "tavily_search",
    {
      query: u.event,
      timeRange: "day",
      ...(officialOnly ? { includeDomains: officialOnly } : {}),
    },
    log,
    "Confirm",
  );
  if (tav?.results) {
    for (const r of tav.results) {
      try {
        const host = new URL(r.url).host;
        if (OFFICIAL_DOMAINS.some((d) => host.endsWith(d))) evidence.official.push(r.url);
        else {
          const k = outletKey(host);
          if (k) evidence.outlets.push(k);
        }
      } catch {
        /* skip */
      }
    }
    log.push({ station: "Confirm", line: `Tavily found ${tav.results.length} recent results` });
  } else {
    log.push({ station: "Confirm", line: "skipped: no key TAVILY_API_KEY (confirmation weakened)" });
  }

  evidence.official = [...new Set(evidence.official)];
  evidence.outlets = [...new Set(evidence.outlets)];
  return evidence;
}

// --------------------------------------------------- gate evaluation -------

export function evaluateGates(
  u: Understanding,
  evidence: ConfirmationEvidence,
  log: LogEntry[],
): { gates: Gate[]; verdict: AgentResult["verdict"] } {
  const categoryOk = ["EMERGENCY", "POLITICS", "SPORTS", "ENTERTAINMENT"].includes(u.category);

  let fresh = false;
  if (!u.event_time_iso) fresh = false;
  else {
    const ageH = (Date.now() - new Date(u.event_time_iso).getTime()) / 3_600_000;
    fresh = u.category === "EMERGENCY" ? ageH <= 12 && ageH >= -1 : ageH <= 24 && ageH >= -1;
  }

  const confirmed = evidence.official.length >= 1 || new Set(evidence.outlets).size >= 2;

  const text = `${u.event} ${u.numbers.join(" ")} ${u.english_script}`.toLowerCase();
  const sigWords = [
    "killed", "dead", "died", "injured", "injury", "evacuat", "alert", "rescu", "collapse",
    "resign", "appoint", "passed", "bill", "ordinance", "announcement", "record", "won",
    "final", "medal", "ban", "award", "faction", "stampede", "flood", "fire", "quake",
  ];
  const significant =
    sigWords.some((w) => text.includes(w)) ||
    (u.numbers.length > 0 && u.numbers.some((n) => /\d/.test(n)));

  const titles = evidence.matchedTitles.join(" ").toLowerCase();
  const repeatOlder = /yesterday|last week|earlier this (month|week)/.test(titles) && !fresh;

  const gates: Gate[] = [
    {
      name: "Category",
      pass: categoryOk,
      reason: categoryOk ? `tracked as ${u.category}` : `untracked category ${u.category}`,
      sources: [],
    },
    {
      name: "Fresh",
      pass: fresh,
      reason: u.event_time_iso
        ? fresh
          ? `event ${u.event_time_iso} is within the freshness window`
          : "event is older than the window (12h emergency / 24h else)"
        : "no event time — cannot prove freshness",
      sources: [],
    },
    {
      name: "Confirmed",
      pass: confirmed,
      reason: confirmed
        ? `${evidence.official.length} official source(s), ${new Set(evidence.outlets).size} independent outlets`
        : "need 1 official source or 2 independent outlets; social never counts",
      sources: [...evidence.official.slice(0, 3)],
    },
    {
      name: "Significant",
      pass: significant,
      reason: significant ? "meets the significance bar for its category" : "reads as routine / preview / opinion — not significant",
      sources: [],
    },
    {
      name: "New",
      pass: !repeatOlder,
      reason: repeatOlder ? "looks like a repeat of an older story" : "no older repeat detected",
      sources: [],
    },
  ];

  const passed = gates.filter((g) => g.pass).length;
  let verdict: AgentResult["verdict"];
  if (!gates[1].pass && !u.event_time_iso) verdict = "UNVERIFIED";
  else if (passed === 5) verdict = "BREAKING";
  else if (passed >= 3 && gates[2].pass) verdict = "DEVELOPING";
  else verdict = "NOT BREAKING";

  log.push({
    station: "Breaking check",
    line: `${verdict}: ${gates.filter((g) => g.pass).map((g) => g.name).join(" + ") || "no gates"} green`,
  });
  return { gates, verdict };
}

// --------------------------------------------- Stage 4: visual search ------

interface CommonsPage {
  title: string;
  imageinfo?: Array<{
    url: string;
    thumburl?: string;
    timestamp?: string;
    extmetadata?: Record<string, { value: string }>;
    descriptionurl?: string;
  }>;
}

function stripHTML(s: string): string {
  return s.replace(/<[^>]*>/g, "").trim();
}

function labelFor(
  licence: string,
  owner: string,
  sourceHost: string,
): { label: Visual["label"]; reason: string } {
  const lic = licence.toLowerCase();
  const own = owner.toLowerCase();
  if (/cc0|public domain|^pd|nasa/.test(lic))
    return { label: "Free to use", reason: `licence data says ${licence || "public domain"}` };
  if (sourceHost.endsWith("pib.gov.in") || sourceHost.endsWith("pmindia.gov.in"))
    return { label: "Free to use", reason: "official Government of India release" };
  if (/cc BY(-SA)?( [0-9.]+)?$/.test(lic) || /\bcc[- ]by\b/.test(lic))
    return { label: "Free with credit", reason: `licence ${licence} requires credit` };
  if (/nc|nd|all rights reserved|©|copyright/.test(lic))
    return { label: "Needs review", reason: `restrictive terms (${licence})` };
  if (/getty|afp|ap |reuters|pti|ani |ians|reuters/.test(own))
    return { label: "Needs review", reason: "news agency or watermark source" };
  return { label: "Needs review", reason: licence ? `unclear terms: ${licence}` : "no licence data found" };
}

function creditFor(owner: string, licence: string, source: string): string {
  const lic = licence || "source site";
  return `Photo: ${owner || "unknown"} / ${lic} — via ${source}`;
}

function toVisual(
  page: CommonsPage,
  lane: Lane,
  sourceHost: string,
  eventTimeMs: number | null,
  scriptLine: string,
  caughtBy: string,
): Visual | Rejected | null {
  const info = page.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata ?? {};
  const licence = stripHTML(meta.LicenseShortName?.value ?? "");
  const owner = stripHTML(meta.Artist?.value ?? "") || stripHTML(meta.Credit?.value ?? "") || "Wikimedia contributor";
  const desc = stripHTML(meta.ImageDescription?.value ?? "").slice(0, 160);
  const { label, reason } = labelFor(licence, owner, sourceHost);

  const ts = info.timestamp ? new Date(info.timestamp).getTime() : null;

  if (lane === "Incident" && eventTimeMs && ts && ts < eventTimeMs) {
    return {
      title: page.title,
      url: info.url,
      reason: "uploaded before the event — moved out of Incident lane",
      caught_by: "Date guard",
    } as Rejected;
  }
  if (/all rights reserved|getty|afp|ap |reuters|pti|ani |watermark/i.test(`${licence} ${owner}`)) {
    return { title: page.title, url: info.url, reason: reason, caught_by: caughtBy } as Rejected;
  }

  const dist = meta.ObjectDistance?.value ? Number(stripHTML(meta.ObjectDistance.value)) : undefined;
  return {
    lane,
    url: info.url,
    thumb: info.thumburl ?? info.url,
    title: page.title.replace(/^File:/, ""),
    source_url: info.descriptionurl ?? info.url,
    owner,
    time: info.timestamp ?? "",
    description: desc,
    label,
    reason,
    credit: creditFor(owner, licence, sourceHost === "commons" ? "Wikimedia Commons" : sourceHost),
    script_line: scriptLine,
    distance_m: Number.isFinite(dist) ? dist : undefined,
    taken_min_after: ts && eventTimeMs ? Math.round((ts - eventTimeMs) / 60000) : undefined,
  } as Visual;
}

function matchLine(scriptLines: string[], seed: string): string {
  if (!scriptLines.length) return "";
  const words = seed.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  let best = scriptLines[0];
  let bestScore = 0;
  for (const line of scriptLines) {
    const score = words.filter((w) => line.toLowerCase().includes(w)).length;
    if (score > bestScore) {
      bestScore = score;
      best = line;
    }
  }
  return best;
}

export async function searchVisuals(
  u: Understanding,
  pin: Pin | null,
  log: LogEntry[],
): Promise<{ visuals: Visual[]; rejected: Rejected[] }> {
  const visuals: Visual[] = [];
  const rejected: Rejected[] = [];
  const eventTime = u.event_time_iso ? new Date(u.event_time_iso).getTime() : null;
  const lines = u.script_lines.length ? u.script_lines : [u.event];

  const incidentQs = [...u.incident_queries.slice(0, 3), ...u.local_language_queries.slice(0, 2)].filter(Boolean);

  const commonsTasks = incidentQs.map((q) =>
    guarded<Record<string, CommonsPage>[]>("commons", { mode: "search", q, limit: 20 }, log, "Search").then(
      (pages) => ({ q, pages }),
    ),
  );
  const geoTask = pin
    ? guarded<Record<string, CommonsPage>[]>(
        "commons",
        { mode: "geosearch", lat: pin.lat, lon: pin.lon, radius: 1000, limit: 20 },
        log,
        "Search",
      )
    : null;
  const openverseTask = guarded<{ results?: Array<Record<string, unknown>> }>(
    "openverse",
    { q: u.event.slice(0, 90) },
    log,
    "Search",
  );
  const bskyTask = guarded<{ posts?: Array<Record<string, unknown>> }>(
    "bsky",
    { q: u.event.slice(0, 90), since: `${new Date().toISOString().slice(0, 10)}T00:00:00Z` },
    log,
    "Search",
  );
  const officialTask =
    u.category === "POLITICS" || u.category === "EMERGENCY"
      ? guarded<{ results?: Array<{ url: string; title?: string }> }>(
          "tavily_search",
          { query: `${u.event} official release`, includeDomains: ["pib.gov.in", "pmindia.gov.in"] },
          log,
          "Search",
        )
      : null;

  const [commonsResults, geoPages, openverse, bsky, official] = await Promise.all([
    Promise.all(commonsTasks),
    geoTask ?? Promise.resolve(null),
    openverseTask,
    bskyTask,
    officialTask ?? Promise.resolve(null),
  ]);

  const seen = new Set<string>();

  const commonsPages = (data: unknown): CommonsPage[] => {
    if (!data || typeof data !== "object") return [];
    const query = (data as { query?: { pages?: Record<string, CommonsPage> } }).query;
    return query?.pages ? Object.values(query.pages) : [];
  };

  for (const { q, pages } of commonsResults) {
    if (!pages) continue;
    for (const page of commonsPages(pages)) {
      const v = toVisual(page, "Incident", "commons", eventTime, matchLine(lines, q), "Commons date guard");
      if (!v) continue;
      if ("lane" in v) {
        if (!seen.has(v.url)) {
          seen.add(v.url);
          visuals.push(v);
        }
      } else if (!rejected.some((r) => r.url === v.url)) rejected.push(v);
    }
  }
  log.push({ station: "Search", line: `Incident lane: ${visuals.length} candidates from Commons` });

  const contextStart = visuals.length;
  if (geoPages) {
    for (const page of commonsPages(geoPages)) {
      const v = toVisual(page, "Context", "commons", null, matchLine(lines, u.place), "Geo filter");
      if (v && "lane" in v && !seen.has(v.url)) {
        seen.add(v.url);
        visuals.push(v);
      }
    }
  }
  if (openverse?.results) {
    for (const r of openverse.results.slice(0, 15)) {
      const lic = String(r.license ?? "");
      const owner = String(r.creator ?? r.source ?? "unknown");
      const { label, reason } = labelFor(lic, owner, "openverse");
      const v: Visual = {
        lane: "Context",
        url: String(r.url ?? ""),
        thumb: String(r.thumbnail ?? r.url ?? ""),
        title: String(r.title ?? "Openverse image"),
        source_url: String(r.foreign_landing_url ?? r.url ?? ""),
        owner,
        time: String(r.date_taken ?? r.created ?? ""),
        description: String(r.description ?? "").slice(0, 160),
        label,
        reason,
        credit: String(r.attribution ?? creditFor(owner, lic, "Openverse")),
        script_line: matchLine(lines, u.place),
      };
      if (!seen.has(v.url)) {
        seen.add(v.url);
        visuals.push(v);
      }
    }
  }
  log.push({ station: "Search", line: `Context lane: ${visuals.length - contextStart} candidates (geosearch + Openverse)` });

  const people = [...u.people.slice(0, 2), ...u.players.slice(0, 2)];
  for (const person of people) {
    const wd = await guarded<{ images: CommonsPage[] }>("wikidata", { q: person }, log, "Search");
    for (const page of wd?.images ?? []) {
      const v = toVisual(page, "Context", "commons", null, matchLine(lines, person), "Wikidata P18");
      if (v && "lane" in v && !seen.has(v.url)) {
        seen.add(v.url);
        visuals.push(v);
      }
    }
  }

  if (official?.results) {
    const urls = official.results.slice(0, 2).map((r) => r.url);
    const ex = await guarded<{ results?: Array<{ images?: string[]; url: string }> }>(
      "tavily_extract",
      { urls },
      log,
      "Search",
    );
    for (const r of ex?.results ?? []) {
      for (const img of (r.images ?? []).slice(0, 4)) {
        visuals.push({
          lane: "Incident",
          url: img,
          thumb: img,
          title: "Official release image",
          source_url: r.url,
          owner: "Government of India",
          time: new Date().toISOString(),
          description: "Image extracted from an official government release page.",
          label: "Free to use",
          reason: "official release from allowlisted .gov.in domain",
          credit: "Photo: PIB, Government of India",
          script_line: lines[0],
        });
      }
    }
  }

  if (bsky?.posts) {
    for (const p of bsky.posts.slice(0, 8)) {
      const author =
        (p.author as { displayName?: string; handle?: string } | undefined)?.displayName ??
        (p.author as { handle?: string } | undefined)?.handle ??
        "Bluesky user";
      const embed = p.embed as { external?: { uri?: string } } | undefined;
      visuals.push({
        lane: "Social",
        url: String(p.uri ?? ""),
        thumb: "",
        title: String(p.text ?? "Social post").slice(0, 100),
        source_url: String(embed?.external?.uri ?? p.uri ?? "https://bsky.app"),
        owner: author,
        time: String(p.indexedAt ?? ""),
        description: "Social post — link only, never downloaded or re-hosted.",
        label: "Needs review",
        reason: "social post: link or official embed only",
        credit: `Post: ${author} on Bluesky`,
        script_line: matchLine(lines, String(p.text ?? "")),
      });
    }
    log.push({ station: "Search", line: "Social lane: link-only posts collected" });
  }

  const kept = visuals.filter((v) => v.label !== "Needs review" || v.lane === "Social");
  const rejectedRest = visuals.filter((v) => v.label === "Needs review" && v.lane !== "Social");
  for (const v of rejectedRest) {
    rejected.push({ title: v.title, url: v.url, reason: v.reason, caught_by: "Rights labeller" });
  }
  return { visuals: kept, rejected };
}

export function buildRightsYield(visuals: Visual[], rejected: Rejected[]) {
  const lanes: Lane[] = ["Incident", "Context", "Social"];
  const byLane = Object.fromEntries(
    lanes.map((l) => [
      l,
      {
        kept: visuals.filter((v) => v.lane === l).length,
        rejected: rejected.length,
        found: visuals.filter((v) => v.lane === l).length + rejected.length,
      },
    ]),
  ) as AgentResult["rightsYield"]["byLane"];
  return {
    found: visuals.length + rejected.length,
    kept: visuals.length,
    rejected: rejected.length,
    byLane,
  };
}

export async function explainVerdict(u: Understanding, gates: Gate[], verdict: string): Promise<string> {
  const prompt = `A newsroom agent checked whether this story is breaking news. Verdict: ${verdict}.
Gates: ${gates.map((g) => `${g.name}=${g.pass ? "pass" : "fail"} (${g.reason})`).join("; ")}
Story: ${u.english_script}
Write ONE short sentence (max 25 words) explaining the verdict for a news editor. Plain text only, no quotes.`;
  const { text } = await fetchSource<{ text: string }>("gemini", { prompt, jsonMode: false });
  return text.trim().slice(0, 200);
}
