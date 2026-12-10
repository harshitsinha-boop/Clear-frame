import { useState } from "react";
import { Moon, Sun } from "lucide-react";
import Hero from "./components/Hero";
import Desk from "./components/Desk";
import Route from "./components/Route";
import BreakingMeter from "./components/BreakingMeter";
import ContactSheet from "./components/ContactSheet";
import RejectedWall from "./components/RejectedWall";
import RightsYieldBar from "./components/RightsYieldBar";
import type { AgentResult, Category, Lane, LogEntry } from "./types";
import {
  buildRightsYield,
  confirmStory,
  evaluateGates,
  explainVerdict,
  geocode,
  searchVisuals,
  understand,
} from "./agent";
import "./hero.css";

export default function App() {
  const [dark, setDark] = useState(true);
  const [showHero, setShowHero] = useState(true);
  const [script, setScript] = useState("");
  const [category, setCategory] = useState<Category | null>(null);
  const [activeStation, setActiveStation] = useState(-1);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [running, setRunning] = useState(false);
  const [detectedLang, setDetectedLang] = useState("");
  const [translation, setTranslation] = useState("");
  const [result, setResult] = useState<AgentResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [contextOnly, setContextOnly] = useState(false);

  const addLog = (line: string, station = "Confirm") => {
    setLogs((prev) => [...prev, { station, line }]);
  };

  async function run() {
    await runWithScript(script);
  }

  async function runWithScript(text: string) {
    setRunning(true);
    setError(null);
    setResult(null);
    setLogs([]);
    setActiveStation(0);
    setContextOnly(false);

    try {
      const u = await understand(text, makeSink());
      if (!u) {
        setError("The agent could not analyse the script. Check that a GEMINI_API_KEY secret is configured for the server function, then try again.");
        setActiveStation(-1);
        return;
      }
      setDetectedLang(u.language);
      setTranslation(u.english_script);
      const useCat = category ?? u.category;

      setActiveStation(1);
      const pin = await geocode(u.place, makeSink());
      const evidence = await confirmStory({ ...u, category: useCat }, makeSink());
      const { gates, verdict } = evaluateGates({ ...u, category: useCat }, evidence, makeSink());

      setActiveStation(2);
      let explanation = "";
      try {
        explanation = await explainVerdict({ ...u, category: useCat }, gates, verdict);
      } catch {
        explanation = `${gates.filter((g) => g.pass).length}/5 gates passed.`;
      }

      const stopped = verdict === "NOT BREAKING" || verdict === "UNVERIFIED";
      if (stopped && !contextOnly) {
        setActiveStation(6);
        setResult({
          understanding: u,
          verdict,
          gates,
          explanation,
          visuals: [],
          rejected: [],
          rightsYield: buildRightsYield([], []),
          log: [],
        });
        setRunning(false);
        return;
      }

      setActiveStation(3);
      const { visuals, rejected } = await searchVisuals(
        { ...u, category: useCat },
        pin,
        makeSink(),
      );

      setActiveStation(4);
      addLog(`labelled ${visuals.length} keepers, ${rejected.length} rejected`, "Verify");

      setActiveStation(5);
      addLog(`final list ready: ${visuals.length} visuals`, "Final list");
      addLog("these are the visuals I will use to create the video for this story", "Final list");

      setResult({
        understanding: u,
        verdict,
        gates,
        explanation,
        visuals,
        rejected,
        rightsYield: buildRightsYield(visuals, rejected),
        log: [],
      });
      setActiveStation(6);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong running the agent.");
      setActiveStation(-1);
    } finally {
      setRunning(false);
    }
  }

  function makeSink(): LogEntry[] {
    // Agent code pushes log entries onto this array; flush them into React state
    // on a microtask so the UI streams as the pipeline advances.
    const sink: LogEntry[] = [];
    const orig = sink.push.bind(sink);
    sink.push = (...items: LogEntry[]) => {
      const n = orig(...items);
      queueMicrotask(() => setLogs((prev) => [...prev, ...items]));
      return n;
    };
    return sink;
  }

  async function runContextOnly() {
    setContextOnly(true);
    setRunning(true);
    setActiveStation(3);
    try {
      const u = result?.understanding;
      if (u) {
        const { visuals, rejected } = await searchVisuals({ ...u, category: u.category }, null, makeSink());
        setActiveStation(6);
        setResult((prev) =>
          prev
            ? {
                ...prev,
                visuals,
                rejected,
                rightsYield: buildRightsYield(visuals, rejected),
              }
            : prev,
        );
      }
    } finally {
      setRunning(false);
    }
  }

  function downloadJSON() {
    if (!result) return;
    const out = {
      story: result.understanding?.english_script ?? "",
      verdict: result.verdict,
      gates: result.gates,
      visuals: result.visuals,
      rejected: result.rejected,
    };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `clearframe-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const lanes: Lane[] = ["Incident", "Context", "Social"];

  if (showHero) {
    return (
      <Hero
        onEnter={(pasted) => {
          setShowHero(false);
          if (pasted) {
            setScript(pasted);
            setTimeout(() => runWithScript(pasted), 80);
          }
        }}
      />
    );
  }

  return (
    <div className={dark ? "dark" : ""}>
      <div className="min-h-screen" style={{ background: "var(--bg)", color: "var(--ink)" }}>
        <header
          className="sticky top-0 z-20 flex items-center justify-between px-4 py-3 border-b"
          style={{ borderColor: "var(--line)", background: "var(--panel)" }}
        >
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm" style={{ background: "#E5262B" }} />
            <h1 className="text-xl font-extrabold tracking-tight" style={{ fontFamily: "Archivo" }}>
              ClearFrame
            </h1>
            <span className="text-xs muted hidden sm:inline">— an agent inside a video engine</span>
          </div>
          <div className="flex items-center gap-2">
            {result && (
              <button
                onClick={downloadJSON}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border hover:bg-black/5 dark:hover:bg-white/10"
                style={{ borderColor: "var(--line)" }}
              >
                Download JSON
              </button>
            )}
            <button
              onClick={() => setDark(!dark)}
              className="p-2 rounded-lg border hover:bg-black/5 dark:hover:bg-white/10"
              style={{ borderColor: "var(--line)" }}
              title="Toggle light / dark"
            >
              {dark ? <Sun size={14} /> : <Moon size={14} />}
            </button>
          </div>
        </header>

        {result?.verdict && (
          <div className="px-4 pt-3">
            <p
              className="text-sm font-semibold p-2.5 rounded-lg"
              style={{ background: "rgba(229,38,43,0.08)", color: "var(--ink)" }}
            >
              “These are the visuals I will use to create the video for this story.”
            </p>
          </div>
        )}

        {error && (
          <div className="px-4 pt-3">
            <p className="text-sm p-2.5 rounded-lg" style={{ background: "rgba(229,38,43,0.12)", color: "#E5262B" }}>
              {error}
            </p>
          </div>
        )}

        <main className="p-4 grid grid-cols-1 lg:grid-cols-3 gap-4 max-w-[1600px] mx-auto">
          <div className="space-y-4">
            <Desk
              script={script}
              setScript={setScript}
              category={category}
              setCategory={setCategory}
              detectedLang={detectedLang}
              translation={translation}
              onRun={run}
              running={running}
            />
          </div>

          <div className="space-y-4">
            <Route activeStation={activeStation} logs={logs} />
            {result && result.visuals.length > 0 && (
              <ContactSheet visuals={result.visuals} lanes={lanes} />
            )}
            {result && result.rejected.length > 0 && <RejectedWall rejected={result.rejected} />}
            {result && <RightsYieldBar rightsYield={result.rightsYield} />}
          </div>

          <div className="space-y-4">
            <BreakingMeter
              verdict={result?.verdict ?? null}
              gates={result?.gates ?? []}
              explanation={result?.explanation ?? ""}
              onSearchContextOnly={runContextOnly}
            />
          </div>

          <footer className="lg:col-span-3 text-center text-[11px] muted pb-4">
            Rights labels are indicative, not legal advice. A human editor reviews every visual before publishing.
          </footer>
        </main>
      </div>
    </div>
  );
}
