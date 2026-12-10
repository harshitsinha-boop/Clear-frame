import type { Gate, Verdict } from "../types";

interface Props {
  verdict: Verdict | null;
  gates: Gate[];
  explanation: string;
  onSearchContextOnly: () => void;
}

const VERDICT_COLORS: Record<Verdict, string> = {
  "BREAKING": "#E5262B",
  "DEVELOPING": "#A86A00",
  "NOT BREAKING": "#6B7280",
  "UNVERIFIED": "#6B7280",
};

export default function BreakingMeter({ verdict, gates, explanation, onSearchContextOnly }: Props) {
  const stopped = verdict === "NOT BREAKING" || verdict === "UNVERIFIED";

  return (
    <section className="panel p-4 flex flex-col gap-3">
      <h2 className="text-lg font-bold" style={{ fontFamily: "Archivo" }}>Breaking meter</h2>

      {!verdict && <p className="text-xs muted">Run the agent to see the verdict.</p>}

      {verdict && (
        <>
          <div
            className="rounded-lg py-3 text-center font-extrabold tracking-wide text-white"
            style={{ background: VERDICT_COLORS[verdict], fontFamily: "Archivo", fontSize: 18 }}
          >
            {verdict}
          </div>
          {explanation && <p className="text-xs muted">{explanation}</p>}

          <div className="space-y-2">
            {gates.map((g) => (
              <div key={g.name} className="flex items-start gap-2">
                <span
                  className="mt-1 w-3 h-3 rounded-full shrink-0"
                  style={{ background: g.pass ? "#16803C" : "#6B7280" }}
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold">{g.name}</p>
                  <p className="text-[11px] muted">{g.reason}</p>
                  {g.sources.length > 0 && (
                    <ul className="mt-0.5">
                      {g.sources.slice(0, 2).map((s, i) => (
                        <li key={i}>
                          <a
                            href={s}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[10px] underline break-all"
                            style={{ color: "#1D4ED8" }}
                          >
                            source {i + 1}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ))}
          </div>

          {stopped && (
            <div className="border-t pt-3 space-y-2" style={{ borderColor: "var(--line)" }}>
              <p className="text-xs muted">
                The story did not clear the breaking gates, so the full visual build is stopped.
                You can still explore context visuals for background research.
              </p>
              <button
                onClick={onSearchContextOnly}
                className="w-full py-2 rounded-lg text-xs font-semibold border hover:bg-black/5 dark:hover:bg-white/10"
                style={{ borderColor: "#E5262B", color: "#E5262B" }}
              >
                Search context only
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
