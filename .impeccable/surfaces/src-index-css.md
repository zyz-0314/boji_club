---
version: 1
slug: "src-index-css"
primary_target: "src/index.css"
related_targets: ["src/features/home/HomePage.tsx","src/app/layout/AppShell.tsx"]
---

# Boji Club — surface brief

- Scope: the whole web UI (`src/index.css`, `src/app`, `src/shared`, `src/features`). Windows and Android share one responsive layout.
- Visitor mode: Operate. The athlete opens the app to log a session, review a race, read the week or ask the coach; scanning and fast entry outrank expression.
- Audience and job: multi-sport amateur athletes keeping one local training record. They check what they did this week, log a session in seconds, open a race or activity, and only then ask AI for a review.
- Success: the screen reads as a working departure board with a living training record — time-ordered, stateful, exact; the editor-console grey and the equal-card feed are refused. Must remain untouched: routes, data shapes, copy, i18n keys, dark/light and zh/en support.
- Constraints: synthetic sample data only; touch targets ≥44px; 4.5:1 body contrast; no server, no external fonts.

## Direction contract

THESIS: A training log that behaves like a departure board: rows ordered by time, a rescheduled session that holds its place and stays lit, one paper pass per session, and the 52-week heatmap as the page's main object. The editor-console grey and the equal-card feed are refused.

OWN-WORLD: Stone ground `#E9E8E3`, dark board `#14161A`, paper `#F5F4F0` / `#FFFFFF`, one alert orange `#E4572E` reserved for changes and race marks; system mono (Cascadia Mono / Consolas) tabular figures and sequence numbers against Segoe UI / Microsoft YaHei; segmented pass cards with dashed perforations; 2px radii; no resting shadows. The 52-week heatmap runs at 13px cells on desktop and 12px on mobile, with its three summary figures as a ruled three-column row beneath it; the mobile plus is a 44px square, 2px radius, no resting shadow.

STORY: The athlete lands on the heatmap first, reads load and streak, then the board tells them what is scheduled and what moved, then today's pass is the session to complete. Numbers and states read instantly; the coach stays one quiet entry, never the hero.

FIRST VIEWPORT: Desktop ≥1024px: a 240px dark rail with a white record button; 960px column: 11px mono date line, 30px greeting, three figures, a full-width 52-week heatmap (the dominant object, 13px cells, weekday key, legend and date range, three summary figures in a ruled row beneath), a dark boarding board (today's row, a moved row tinted and held in place, recent rows), and today's session pass beneath. Mobile 390px: the same order in one column; the heatmap auto-scrolls to the most recent weeks, the board keeps its time column and the pass stacks its segments.

FORM: bolder re-roll dealt lead — boarding pass and gate board fused with the product; position 1 (deal order). seed:985b2a535016aa41

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
