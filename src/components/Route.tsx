import type { LogEntry } from "../types";

const STATIONS = ["Understand", "Breaking check", "Confirm", "Search", "Verify", "Final list"];

interface Props {
  activeStation: number; // -1 idle, 0..5 current, 6 done
  logs: LogEntry[];
}

export default function Route({ activeStation, logs }: Props) {
  return (
    <section className="panel p-4">
      <h2 className="text-lg font-bold mb-4" style={{ fontFamily: "Archivo" }}>Route</h2>
      <div className="relative flex items-center justify-between">
        <div
          className="absolute top-4 left-4 right-4 h-1 rounded"
          style={{ background: "var(--line)" }}
        />
        <div
          className="absolute top-4 left-4 h-1 rounded transition-all duration-700"
          style={{
            background: "#E5262B",
            width: activeStation < 0 ? 0 : `${Math.min(activeStation / 5, 1) * 88}%`,
          }}
        />
        {STATIONS.map((s, i) => {
          const done = activeStation > i || activeStation === 6;
          const current = activeStation === i;
          return (
            <div key={s} className="relative flex flex-col items-center z-10" style={{ width: 72 }}>
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold border-2 transition-colors ${
                  current ? "pulse-dot" : ""
                }`}
                style={{
                  background: done ? "#E5262B" : current ? "#E5262B" : "var(--panel)",
                  borderColor: done || current ? "#E5262B" : "var(--line)",
                  color: done || current ? "#fff" : "var(--muted)",
                }}
              >
                {i + 1}
              </div>
              <span className="text-[9px] mt-1 text-center font-medium leading-tight">{s}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-4 space-y-1 max-h-40 overflow-y-auto">
        {logs.length === 0 && <p className="text-xs muted">Live log appears here as the agent runs…</p>}
        {logs.slice(-8).map((l, i) => (
          <p key={i} className="text-xs">
            <span className="font-semibold" style={{ color: "#E5262B" }}>{l.station}</span>
            <span className="muted"> — </span>
            {l.line}
          </p>
        ))}
      </div>
    </section>
  );
}
