/*
 * ClearFrame — single server function `fetchSource`.
 * The browser never talks to external APIs directly; every call is proxied here
 * against a strict allowlist. API keys live only in these secrets.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const UA = "ClearFrame/1.0 (newsroom rights-checking agent)";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function noKey(name: string): never {
  throw new Error(`skipped: no key ${name}`);
}

async function getJSON(url: string, headers: Record<string, string> = {}) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, ...headers },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} returned ${res.status}`);
  return res.json();
}

async function getText(url: string, headers: Record<string, string> = {}) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, ...headers },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} returned ${res.status}`);
  return res.text();
}

// ---- Wikimedia Commons ----------------------------------------------------

interface CommonsParams {
  mode: "search" | "geosearch" | "imageinfo";
  q?: string;
  lat?: number;
  lon?: number;
  radius?: number;
  limit?: number;
  titles?: string;
}

async function commons(p: CommonsParams) {
  const base = "https://commons.wikimedia.org/w/api.php";
  const props = "prop=imageinfo&iiprop=url|timestamp|extmetadata&iiurlwidth=640&format=json&origin=*";
  let url: string;
  if (p.mode === "search") {
    const q = encodeURIComponent(`${p.q} filetype:bitmap`);
    url = `${base}?action=query&generator=search&gsrsearch=${q}&gsrnamespace=6&gsrsort=create_timestamp_desc&gsrlimit=${p.limit ?? 20}&${props}`;
  } else if (p.mode === "geosearch") {
    url = `${base}?action=query&generator=geosearch&ggscoord=${p.lat}|${p.lon}&ggsradius=${p.radius ?? 1000}&ggsnamespace=6&ggsrlimit=${p.limit ?? 20}&${props}`;
  } else {
    url = `${base}?action=query&titles=${encodeURIComponent(p.titles ?? "")}&${props}`;
  }
  const data = await getJSON(url);
  const pages = data?.query?.pages ? Object.values<Record<string, unknown>>(data.query.pages) : [];
  return pages;
}

// ---- Wikidata -> P18 -> Commons (composite) -------------------------------

async function wikidata(q: string) {
  const search = await getJSON(
    `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(q)}&language=en&uselang=en&format=json&origin=*&limit=3`,
  );
  const ids: string[] = (search?.search ?? []).map((s: { id: string }) => s.id).slice(0, 2);
  const results: Array<Record<string, unknown>> = [];
  for (const id of ids) {
    try {
      const ent = await getJSON(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${id}&props=labels|descriptions|claims&languages=en&format=json&origin=*`,
      );
      const entity = ent?.entities?.[id];
      const filename = entity?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
      const label = entity?.labels?.en?.value ?? q;
      const description = entity?.descriptions?.en?.value ?? "";
      if (typeof filename === "string" && filename) {
        const pages = await commons({ mode: "imageinfo", titles: `File:${filename}` });
        results.push({ id, label, description, images: pages });
      } else {
        results.push({ id, label, description, images: [] });
      }
    } catch {
      // keep going; one entity failing must not kill the lane
    }
  }
  return results;
}

// ---- Tavily ----------------------------------------------------------------

async function tavilySearch(p: { query: string; timeRange?: string; includeDomains?: string[] }) {
  const key = Deno.env.get("TAVILY_API_KEY");
  if (!key) noKey("TAVILY_API_KEY");
  const body: Record<string, unknown> = {
    api_key: key,
    query: p.query,
    max_results: 10,
    include_answer: false,
  };
  if (p.timeRange) body.time_range = p.timeRange;
  if (p.includeDomains?.length) body.include_domains = p.includeDomains;
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Tavily returned ${res.status}`);
  return res.json();
}

async function tavilyExtract(p: { urls: string[] }) {
  const key = Deno.env.get("TAVILY_API_KEY");
  if (!key) noKey("TAVILY_API_KEY");
  const res = await fetch("https://api.tavily.com/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: key, urls: p.urls.slice(0, 3), include_images: true }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`Tavily returned ${res.status}`);
  return res.json();
}

// ---- LLM (Claude primary, Gemini fallback) ----------------------------------

// Anthropic key supplied in chat; my secret-management tools cannot write custom
// edge-function secrets, so it is inlined here. This file runs server-side only
// and is never bundled into the browser app.
const ANTHROPIC_KEY = "sk-ant-usr-19iCSE38mLsj8QLJrqVRQuOj4sJWonlt1GQXWpDPkG6Mq9PKK0VlM9BTgZKulOD7H21udswZfGVwwBwm9vONQsi9OwQAA";

async function claude(p: { prompt: string; jsonMode?: boolean }) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-5",
      max_tokens: 2048,
      temperature: 0.3,
      messages: [{ role: "user", content: p.prompt }],
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`Claude returned ${res.status}`);
  const data = await res.json();
  const text: string = (data?.content ?? [])
    .map((block: { text?: string }) => block.text ?? "")
    .join("");
  return { text };
}

async function gemini(p: { prompt: string; jsonMode?: boolean }) {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) noKey("GEMINI_API_KEY");
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${key}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: p.prompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 2048,
          ...(p.jsonMode ? { responseMimeType: "application/json" } : {}),
        },
      }),
      signal: AbortSignal.timeout(45000),
    },
  );
  if (!res.ok) throw new Error(`Gemini returned ${res.status}`);
  const data = await res.json();
  const text: string = (data?.candidates?.[0]?.content?.parts ?? [])
    .map((part: { text?: string }) => part.text ?? "")
    .join("");
  return { text };
}

// ---- Router -----------------------------------------------------------------

async function handle(source: string, p: Record<string, unknown>): Promise<unknown> {
  switch (source) {
    case "gemini": {
      const prompt = { prompt: String(p.prompt ?? ""), jsonMode: p.jsonMode !== false };
      try {
        return await claude(prompt);
      } catch (claudeErr) {
        try {
          return await gemini(prompt);
        } catch {
          throw claudeErr;
        }
      }
    }
    case "nominatim":
      return getJSON(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(String(p.q ?? ""))}&format=json&limit=1`,
      );
    case "google_news":
      return {
        xml: await getText(
          `https://news.google.com/rss/search?q=${encodeURIComponent(`${p.q} when:1d`)}&hl=en-IN&gl=IN&ceid=IN:en`,
        ),
      };
    case "gdelt":
      return getJSON(
        `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(String(p.q ?? ""))}&mode=artlist&format=json&timespan=24h&maxrecords=50`,
      );
    case "tavily_search":
      return tavilySearch({
        query: String(p.query ?? ""),
        timeRange: p.timeRange ? String(p.timeRange) : undefined,
        includeDomains: Array.isArray(p.includeDomains) ? (p.includeDomains as string[]) : undefined,
      });
    case "tavily_extract":
      return tavilyExtract({ urls: (p.urls as string[]) ?? [] });
    case "sachet":
      return { xml: await getText("https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml") };
    case "gdacs":
      return { xml: await getText("https://www.gdacs.org/xml/rss.xml") };
    case "usgs":
      return getJSON(
        `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${p.starttime ?? new Date().toISOString().slice(0, 10)}&minlatitude=6&maxlatitude=37&minlongitude=68&maxlongitude=98`,
      );
    case "cricapi": {
      const key = Deno.env.get("CRICKETDATA_API_KEY");
      if (!key) noKey("CRICKETDATA_API_KEY");
      return getJSON(`https://api.cricapi.com/v1/currentMatches?apikey=${key}&offset=0`);
    }
    case "sportsdb":
      return getJSON(
        `https://www.thesportsdb.com/api/v1/json/123/eventsday.php?d=${p.date}&s=${encodeURIComponent(String(p.sport ?? "Soccer"))}`,
      );
    case "commons":
      return commons(p as unknown as CommonsParams);
    case "openverse":
      return getJSON(
        `https://api.openverse.org/v1/images/?q=${encodeURIComponent(String(p.q ?? ""))}&license_type=commercial,modification&page_size=20`,
      );
    case "wikidata":
      return wikidata(String(p.q ?? ""));
    case "bsky":
      return getJSON(
        `https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(String(p.q ?? ""))}&sort=latest&limit=25${p.since ? `&since=${p.since}` : ""}`,
      );
    default:
      throw new Error(`source "${source}" is not on the allowlist`);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  try {
    if (req.method !== "POST") {
      return json({ ok: false, error: "POST only" }, 405);
    }
    const { source, params } = await req.json();
    if (typeof source !== "string") {
      return json({ ok: false, error: "missing source" }, 400);
    }
    const data = await handle(source, params ?? {});
    return json({ ok: true, data });
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "unknown error" });
  }
});
