import { useState } from "react";

interface Props {
  onEnter: (script?: string) => void;
}

const NAV = ["Desk", "Lanes", "Rights", "Verdict"];
const PERKS = ["Rights labels with reasons", "Any Indian language", "Downloadable JSON"];
const AVATARS = [
  { initials: "MK", grad: "linear-gradient(135deg,#ff8a12,#e5262b)" },
  { initials: "JL", grad: "linear-gradient(135deg,#16803c,#4ade80)" },
  { initials: "AS", grad: "linear-gradient(135deg,#1d4ed8,#60a5fa)" },
  { initials: "RT", grad: "linear-gradient(135deg,#a86a00,#fbbf24)" },
  { initials: "EV", grad: "linear-gradient(135deg,#6b7280,#cbd5e1)" },
];

export default function Hero({ onEnter }: Props) {
  const [script, setScript] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  function enter(text?: string) {
    setLeaving(true);
    setTimeout(() => onEnter(text || undefined), 420);
  }

  return (
    <div className={`hero ${leaving ? "hero--leaving" : ""}`}>
      <img className="hero__still" src="https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/fab71b48-e739-4ff3-b93a-232b2bb5b74f.jpg" alt="" />
      <video
        className="hero__video"
        autoPlay
        muted
        loop
        playsInline
        src="https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/d7dbb9fc-403e-411f-b640-58716b95355f.mp4"
      />
      <div className="hero__bloom" />
      <div className="hero__band" />
      <div className="hero__shade" />

      {/* blueprint frame */}
      <div className="hero__frame" aria-hidden>
        <span className="line v" style={{ left: "calc(var(--u)*27.8)" }} />
        <span className="line v" style={{ left: "calc(var(--u)*44)" }} />
        <span className="line v" style={{ right: "calc(var(--u)*27.8)" }} />
        <span className="line v" style={{ right: "calc(var(--u)*44)" }} />
        <span className="line h" style={{ top: "calc(var(--u)*120)" }} />
        <span className="line h" style={{ bottom: "calc(var(--u)*120)" }} />
        <span className="handle" style={{ left: "calc(var(--u)*27.8)", top: "calc(var(--u)*120)" }} />
        <span className="handle" style={{ right: "calc(var(--u)*27.8)", top: "calc(var(--u)*120)" }} />
        <span className="handle" style={{ left: "calc(var(--u)*27.8)", bottom: "calc(var(--u)*120)" }} />
        <span className="handle" style={{ right: "calc(var(--u)*27.8)", bottom: "calc(var(--u)*120)" }} />
        <span className="hatch ur" />
        <span className="hatch ll" />
      </div>

      <header className="hero__bar">
        <div className="hero__logo">
          <span className="hex" />
          <span className="word">Clear<b>Frame</b></span>
        </div>
        <nav className="hero__nav">
          {NAV.map((n) => (
            <button key={n} onClick={() => enter()}>{n}</button>
          ))}
        </nav>
        <div className="hero__barRight">
          <button className="hero__cta" onClick={() => enter()}>Run the Agent</button>
          <button className="hero__burger" onClick={() => setMenuOpen(!menuOpen)} aria-label="Menu">
            <span /><span /><span />
          </button>
        </div>
        {menuOpen && (
          <div className="hero__drop">
            {NAV.map((n) => (
              <button key={n} onClick={() => { setMenuOpen(false); enter(); }}>{n}</button>
            ))}
          </div>
        )}
      </header>

      <main className="hero__center">
        <div className="hero__badge anim-1">
          <span className="spark">✦</span> Now with multi-lane rights checking
        </div>
        <h1 className="hero__h1">
          <span className="mask"><span className="rise anim-2">Ship the Story</span></span>
          <span className="mask"><span className="rise anim-3">with Rights-Safe Visuals.</span></span>
        </h1>
        <p className="hero__sub anim-4">
          Turn one script into a checked visual list — incident, context and social, labelled and credited.
          <br />
          Paste in any Indian language. ClearFrame finds, verifies and clears the frames.
        </p>

        <form
          className="hero__prompt anim-5"
          onSubmit={(e) => {
            e.preventDefault();
            enter(script);
          }}
        >
          <textarea
            value={script}
            onChange={(e) => setScript(e.target.value)}
            placeholder="Paste a news script about a real incident from today"
            rows={2}
          />
          <button type="submit" aria-label="Run the agent on this script">›</button>
        </form>

        <div className="hero__perks anim-6">
          {PERKS.map((p) => (
            <span key={p}><i className="spark">✦</i>{p}</span>
          ))}
        </div>

        <div className="hero__social anim-7">
          <div className="avatars">
            {AVATARS.map((a) => (
              <span key={a.initials} style={{ background: a.grad }}>{a.initials}</span>
            ))}
          </div>
          <p>Trusted by newsroom editors on deadline</p>
        </div>
      </main>
    </div>
  );
}
