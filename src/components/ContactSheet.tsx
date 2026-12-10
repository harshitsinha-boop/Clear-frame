import { useState } from "react";
import { Copy, Check } from "lucide-react";
import type { Visual, Lane } from "../types";

interface Props {
  visuals: Visual[];
  lanes: Lane[];
}

const LABEL_STYLE = {
  "Free to use": { bg: "rgba(22,128,60,0.12)", color: "#16803C" },
  "Free with credit": { bg: "rgba(29,78,216,0.10)", color: "#1D4ED8" },
  "Needs review": { bg: "rgba(168,106,0,0.12)", color: "#A86A00" },
} as const;

function CreditLine({ credit }: { credit: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-1.5">
      <code className="text-[10px] flex-1 truncate p-1 rounded" style={{ background: "var(--bg)" }}>
        {credit}
      </code>
      <button
        onClick={() => {
          navigator.clipboard.writeText(credit).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
        className="p-1 rounded border shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
        style={{ borderColor: "var(--line)" }}
        title="Copy credit line"
      >
        {copied ? <Check size={11} color="#16803C" /> : <Copy size={11} />}
      </button>
    </div>
  );
}

export default function ContactSheet({ visuals, lanes }: Props) {
  const [tab, setTab] = useState<Lane>("Incident");
  const items = visuals.filter((v) => v.lane === tab);

  return (
    <section className="panel p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-bold" style={{ fontFamily: "Archivo" }}>Contact sheet</h2>
        <div className="flex gap-1">
          {lanes.map((l) => (
            <button
              key={l}
              onClick={() => setTab(l)}
              className="px-3 py-1 rounded-full text-xs font-semibold transition-colors"
              style={{
                background: tab === l ? "#E5262B" : "transparent",
                color: tab === l ? "#fff" : "var(--muted)",
                border: `1px solid ${tab === l ? "#E5262B" : "var(--line)"}`,
              }}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 && (
        <p className="text-xs muted py-6 text-center">
          No {tab.toLowerCase()} visuals yet — run the agent first.
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {items.map((v, i) => {
          const ls = LABEL_STYLE[v.label];
          return (
            <article key={i} className="rounded-lg border overflow-hidden flex flex-col" style={{ borderColor: "var(--line)" }}>
              {v.thumb ? (
                <img
                  src={v.thumb}
                  alt={v.title}
                  loading="lazy"
                  className="w-full h-36 object-cover"
                  style={{ background: "var(--bg)" }}
                  onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
                />
              ) : (
                <div className="w-full h-36 flex items-center justify-center text-xs muted" style={{ background: "var(--bg)" }}>
                  link-only social post
                </div>
              )}
              <div className="p-2.5 flex flex-col gap-1.5 text-xs flex-1">
                <p className="font-semibold leading-snug line-clamp-2">{v.title}</p>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                    style={{ background: ls.bg, color: ls.color }}
                  >
                    {v.label}
                  </span>
                  {v.taken_min_after !== undefined && (
                    <span className="text-[10px] muted">taken {v.taken_min_after} min after the event</span>
                  )}
                </div>
                {v.description && <p className="muted text-[11px] line-clamp-2">{v.description}</p>}
                <p className="muted text-[10px]">owner: {v.owner}</p>
                {v.time && <p className="muted text-[10px]">{new Date(v.time).toLocaleString()}</p>}
                {v.script_line && (
                  <p className="text-[10px]" style={{ color: "#1D4ED8" }}>supports script line: {v.script_line.slice(0, 80)}</p>
                )}
                <CreditLine credit={v.credit} />
                <a
                  href={v.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] underline mt-auto"
                  style={{ color: "#1D4ED8" }}
                >
                  open source
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
