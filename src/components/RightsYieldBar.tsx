import type { AgentResult } from "../types";

const LANES = ["Incident", "Context", "Social"] as const;

export default function RightsYieldBar({ rightsYield }: { rightsYield: AgentResult["rightsYield"] }) {
  const { found, kept, rejected, byLane } = rightsYield;
  if (found === 0) return null;
  const keptPct = (kept / found) * 100;

  return (
    <section className="panel p-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-bold" style={{ fontFamily: "Archivo" }}>Rights yield</h2>
        <p className="text-xs muted">
          found {found} → kept <span style={{ color: "#16803C" }} className="font-bold">{kept}</span> → rejected{" "}
          <span style={{ color: "#E5262B" }} className="font-bold">{rejected}</span>
        </p>
      </div>
      <div className="h-3 rounded-full overflow-hidden flex" style={{ background: "var(--line)" }}>
        <div style={{ width: `${keptPct}%`, background: "#16803C" }} className="transition-all duration-700" />
        <div style={{ width: `${100 - keptPct}%`, background: "#6B7280" }} className="transition-all duration-700" />
      </div>
      <div className="flex gap-4 mt-2 flex-wrap">
        {LANES.map((l) => (
          <p key={l} className="text-xs muted">
            {l}: {byLane[l]?.kept ?? 0} kept
          </p>
        ))}
      </div>
    </section>
  );
}
