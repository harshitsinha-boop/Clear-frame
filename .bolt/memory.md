# Project memory

## Product intent & audience

- App: **ClearFrame** — a newsroom agent for journalists/editors that turns an Indian-language news script (or a Google News headline) into a rights-checked visual list for video creation.
- Core flow: script → language detect + translation → category → breaking-news verdict (5 gates) → confirmation via news/official sources → parallel 3-lane visual search (Incident / Context / Social) → rights-labelled contact sheet, rejected wall, yield bar, downloadable JSON.
- Audience: Indian newsrooms; supports any Indian language input with English translation.
- Categories: FULL MODE = EMERGENCY, POLITICS; LITE MODE = SPORTS, ENTERTAINMENT (user-overridable).
- New: cinematic **landing hero** opens the app first; entering with a script (prompt box, nav, "Run the Agent") drops the script into the Desk and enters the control room.

## Brand personality & voice

- Newsroom "control room" tone: precise, procedural, transparent about why visuals pass or fail.
- Hero headline: "Ship the Story with Rights-Safe Visuals"; perks state real promises (rights labels with reasons, any Indian language, downloadable JSON). Fictional placeholder branding (RidgeAI) must not leak into the product.

## Visual design & UX direction

- **Landing hero** (adapted from user's RidgeAI reference): full-bleed alpine-sunrise photo + looping video, amber bloom pulse (4.6s) and sweeping light band (6.5s) screen-blended layers, dark radial shade behind copy; thin white blueprint grid (rails, rules, square handles, hatched cells); white top bar with hexagon logo + wordmark and amber CTA; glass badge, two-line clipped-mask rising headline, subline, white prompt box with amber send chevron (live — feeds script into Desk), perk row with sparkles, overlapping initial avatars + social proof. Entrance is one-shot CSS stagger; reduced motion = still photo, nothing animates. <900px: compact bar + menu dropdown, collapsed frame (rails/rules/corner blocks), stacked centred copy, full-width prompt box. Hero media URLs (CloudFront) and unit-clamp sizing (`u` from 1372×872 reference) are in the built code.
- **Control room**: one-page newsroom layout — left Desk (script, chips, Run agent, headlines picker), centre Route (6-station metro line: Understand → Breaking check → Confirm → Search → Verify → Final list, animated progress + per-station logs), right Breaking meter (verdict + 5 gate lights with reasons/links, "search context only" fallback), then contact sheet (Incident/Context/Social tabs), rejected wall (greyed thumbs, red strike, "caught by" chip), rights yield bar.
- Palette: signal red `#E5262B` primary accent; hero amber/glow accents per reference (hero uses its own amber + lime sparkle accents); stamps green #16803C, blue #1D4ED8, amber #A86A00, grey #6B7280; Archivo (headings) + Inter (text); light and dark themes.
- Card anatomy: preview, title, source link, owner, time, description, rights stamp, reason, credit line with Copy, timing/distance badges, "supports script line".
- Footer disclaimer: "Rights labels are indicative, not legal advice…".

## Decisions, constraints & rationale

- Single server function `fetchSource(source, params)` (Supabase server functions); all external calls routed through it with a source allowlist; API keys exist only as server secrets (GEMINI_API_KEY required; TAVILY_API_KEY, CRICKETDATA_API_KEY optional). Missing key → "skipped: no key" log, never crash.
- LLM (Gemini) used only for understanding/explanations; verdict gates and rights labels are fixed code rules, never AI.
- Sources: Google News RSS, GDELT (≤1 call/5s), Tavily, Nominatim geocoding, Wikimedia Commons (search + geosearch), Openverse, Wikidata P18, Bluesky (search only), USGS/GDACS/Sachet NDMA, CricAPI, TheSportsDB; category-specific Tavily domain restrictions (e.g. gov.in for politics/emergency).
- Rights rules in code: "Free to use" only for CC0/PD/NASA/official PIB-PMIndia releases; CC BY/BY-SA = "Free with credit"; social = link-only (never downloaded/re-hosted); reject NC/ND, no-licence, agencies (Getty/AFP/AP/Reuters/PTI/ANI/IANS), broadcasters, watermarks, etc. Incident visuals must postdate the event; older ones demoted to Context.
- Guardrails: hide graphic images in emergencies; no identifiable victims/children; casualty numbers only from official sources; party-neutral politics handling; no out-of-context/derogatory photo use; reject broadcast/league/studio material in sports/entertainment.
- Hero built as one-shot, dependency-free motion (CSS-only, reduced-motion aware); hero prompt box is wired live to the pipeline, not decorative. Build passes.

## Open questions & assumptions

- User has not yet supplied Gemini key (required — agent can't analyse scripts without it) or Tavily/CricketData keys; blocked on user, app otherwise functional.
- Hero and control-room UI not click-tested end-to-end with real keys; awaiting user feedback from a live run and a look at the hero in preview.