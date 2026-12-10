import { useState } from "react";
import type { Category } from "../types";
import { fetchSource, parseGoogleNews, type Headline } from "../agent";

const CATEGORIES: Category[] = ["EMERGENCY", "POLITICS", "SPORTS", "ENTERTAINMENT"];

interface Props {
  script: string;
  setScript: (s: string) => void;
  category: Category | null;
  setCategory: (c: Category | null) => void;
  detectedLang: string;
  translation: string;
  onRun: () => void;
  running: boolean;
}

export default function Desk({
  script,
  setScript,
  category,
  setCategory,
  detectedLang,
  translation,
  onRun,
  running,
}: Props) {
  const [headlines, setHeadlines] = useState<Headline[]>([]);
  const [loadingHeads, setLoadingHeads] = useState(false);
  const [headsError, setHeadsError] = useState<string | null>(null);
  const [autoNote, setAutoNote] = useState<string | null>(null);

  async function loadHeadlines(cat: Category) {
    setLoadingHeads(true);
    setHeadsError(null);
    try {
      const q =
        cat === "EMERGENCY" ? "India emergency fire flood accident"
        : cat === "POLITICS" ? "India government parliament politics"
        : cat === "SPORTS" ? "India sports cricket"
        : "India entertainment film";
      const { xml } = await fetchSource<{ xml: string }>("google_news", { q });
      setHeadlines(parseGoogleNews(xml));
    } catch {
      setHeadsError("Could not load headlines — check the server function is deployed.");
    } finally {
      setLoadingHeads(false);
    }
  }

  async function useHeadline(h: Headline) {
    setAutoNote("auto-written from headline");
    setScript(
      `${h.title}. This is being reported today across Indian newsrooms. ` +
        `Officials and reporters on the ground are confirming the details, and more information is expected shortly. ` +
        `We will update this story as the situation develops.`,
    );
  }

  return (
    <section className="panel p-4 flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-bold" style={{ fontFamily: "Archivo" }}>Desk</h2>
        <p className="text-xs muted">Paste a script in any Indian language.</p>
      </div>

      <textarea
        value={script}
        onChange={(e) => setScript(e.target.value)}
        placeholder="Paste your script here — Hindi, Tamil, Bengali, English, any Indian language…"
        className="w-full h-40 p-3 rounded-lg border text-sm resize-y"
        style={{ borderColor: "var(--line)", background: "var(--bg)", color: "var(--ink)" }}
      />

      {detectedLang && (
        <div className="text-xs muted">
          detected: <span className="font-semibold" style={{ color: "var(--ink)" }}>{detectedLang}</span>
        </div>
      )}
      {translation && (
        <div className="text-xs p-2 rounded border" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
          <span className="font-semibold">English translation: </span>
          {translation}
        </div>
      )}

      <div>
        <p className="text-xs font-semibold mb-1.5">Category</p>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(category === c ? null : c)}
              className="px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors"
              style={{
                borderColor: category === c ? "#E5262B" : "var(--line)",
                background: category === c ? "#E5262B" : "transparent",
                color: category === c ? "#fff" : "var(--ink)",
              }}
            >
              {c}
            </button>
          ))}
        </div>
        {(category === "SPORTS" || category === "ENTERTAINMENT") && (
          <p className="text-[11px] mt-2 p-2 rounded" style={{ background: "rgba(168,106,0,0.1)", color: "#A86A00" }}>
            Most images here are owned by broadcasters, leagues, studios or agencies.
            Expect more context visuals and link-only posts.
          </p>
        )}
      </div>

      <button
        onClick={onRun}
        disabled={running || !script.trim()}
        className="w-full py-2.5 rounded-lg font-bold text-white text-sm transition-opacity hover:opacity-90 disabled:opacity-40"
        style={{ background: "#E5262B", fontFamily: "Archivo" }}
      >
        {running ? "Running…" : "Run agent"}
      </button>

      <div className="border-t pt-3" style={{ borderColor: "var(--line)" }}>
        <p className="text-xs font-semibold mb-2">Today's headlines</p>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => loadHeadlines(c)}
              disabled={loadingHeads}
              className="px-2 py-0.5 rounded text-[10px] font-semibold border hover:bg-black/5 dark:hover:bg-white/10"
              style={{ borderColor: "var(--line)" }}
            >
              {c.slice(0, 4)}
            </button>
          ))}
        </div>
        {loadingHeads && <p className="text-xs muted">Loading latest Indian headlines…</p>}
        {headsError && <p className="text-xs" style={{ color: "#E5262B" }}>{headsError}</p>}
        <ul className="space-y-1 max-h-48 overflow-y-auto">
          {headlines.map((h, i) => (
            <li key={i}>
              <button
                onClick={() => useHeadline(h)}
                className="text-left text-xs w-full p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/10"
                title={`from ${h.source} — click to write a script`}
              >
                <span className="font-medium">{h.title}</span>
                <span className="muted"> · {h.source}</span>
              </button>
            </li>
          ))}
        </ul>
        {autoNote && <p className="text-[10px] muted mt-1">{autoNote}</p>}
      </div>
    </section>
  );
}
