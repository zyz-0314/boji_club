# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: amateur and semi-serious multi-sport athletes who train for running, football and strength at the same time — the author is the first user (COROS watch, running-first, also football and gym). They care about keeping a complete training record, reviewing races properly, and getting analysis that knows their history. Secondary: privacy-conscious athletes who are willing to supply their own model API key.

## Product Purpose

Boji Club is a local-first training journal and AI coach for multi-sport athletes. It turns sessions, races, subjective notes and plans into structured local data, then lets the user's own model read that data for reviews, trends and plans. Success means the athlete records consistently, races stay first-class, and no server cost is incurred.

## Positioning

One local database across running, football and strength, with races treated as first-class objects and an on-demand coach that reads the athlete's real history through read-only tools. The app never pays for model usage and works fully offline except for AI chat and COROS sync.

## Operating Context

Two-week MVP built for Windows desktop and Android APK with one responsive React UI (Tauri 2 planned). Chinese and English from day one. Data lives in local SQLite; no accounts or cloud sync in v1. The athlete records manually, imports FIT/GPX/TCX, or syncs from COROS via MCP. AI work is always user-initiated.

## Capabilities and Constraints

MVP covers multi-sport recordings (running, football, strength) with training and race kinds, configurable race types, sport-specific manual forms, a free-text training journal, file import with dedupe, COROS MCP sync, history and detail editing, charts, race dossiers, AI review/trend/summary/plan flows, and settings for profile, AI key, COROS, appearance and backup. Constraints: no backend, no accounts, no cloud sync or iOS in v1; the user supplies the API key; AI is never triggered automatically; secrets belong in secure storage, not SQLite.

## Brand Commitments

Name: Boji Club (working title, may change). Voice: direct, professional, not preachy. Interface language: Chinese and English, never hard-coded copy. The binding visual direction is a training log built as a departure board: stone ground, dark board panels, paper-white pass cards, one alert orange reserved for changes and race marks, mono tabular figures, and the near-one-year (52-week) heatmap kept as the home page's main object, shared by Windows and Android.

## Evidence on Hand

Product and UX requirements live in `docs/` (`00-overview.md` is the entry). Design reference: the chosen direction sketch in `.impeccable/mocks/decision/challenger-boarding-pass.html` and the direction contract in `.impeccable/surfaces/src-index-css.md`. The current app renders with synthetic sample data in `src/core/dev/mockData.ts`; no production records exist yet, and no real athlete data may be presented as if it were real.

## Product Principles

1. Data is the asset; AI is a view. Every AI claim must trace to a record.
2. Races are first-class and weigh more than training in analysis.
3. Local-first and exportable: recording, viewing and backup never require a server.
4. The coach works only when the athlete asks; no timers or background model calls.
5. Restrained interface, fast entry, no social or gamification load.

## Accessibility & Inclusion

Body text contrast at least 4.5:1, large text at least 3:1; touch targets at least 44×44px; status never conveyed by colour alone; form controls labelled; interfaces available in Chinese and English with layouts that tolerate string-length differences.
