import type { Rejected } from "../types";

export default function RejectedWall({ rejected }: { rejected: Rejected[] }) {
  return (
    <section className="panel p-4">
      <h2 className="text-lg font-bold mb-1" style={{ fontFamily: "Archivo" }}>Rejected wall</h2>
      <p className="text-xs muted mb-3">Visuals the agent refused and why.</p>
      {rejected.length === 0 ? (
        <p className="text-xs muted py-4 text-center">Nothing rejected yet.</p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
          {rejected.slice(0, 24).map((r, i) => (
            <figure key={i} className="relative rounded-lg overflow-hidden border" style={{ borderColor: "var(--line)", opacity: 0.75 }}>
              <div className="relative h-20" style={{ background: "var(--bg)" }}>
                <img
                  src={r.url}
                  alt={r.title}
                  loading="lazy"
                  className="w-full h-full object-cover"
                  style={{ filter: "grayscale(1)" }}
                  onError={(e) => ((e.target as HTMLImageElement).style.visibility = "hidden")}
                />
                <div
                  className="absolute inset-0 flex items-center justify-center"
                  aria-hidden
                >
                  <div className="w-[110%] h-[2px] rotate-[-20deg]" style={{ background: "#E5262B" }} />
                </div>
              </div>
              <figcaption className="p-1.5">
                <p className="text-[10px] font-medium truncate">{r.title.replace(/^File:/, "")}</p>
                <p className="text-[10px] muted">{r.reason}</p>
                <span
                  className="inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-semibold"
                  style={{ background: "rgba(229,38,43,0.12)", color: "#E5262B" }}
                >
                  caught by {r.caught_by}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}
