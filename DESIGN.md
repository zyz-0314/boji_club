---
name: Boji Club
description: A local-first multi-sport training journal and on-demand AI coach, rendered as a departure board that issues a paper pass.
colors:
  # Ground and paper
  stone-ground: "#e9e8e3"
  stone-ground-dark: "#101216"
  paper: "#f5f4f0"
  paper-dark: "#181a1f"
  pass-white: "#ffffff"
  pass-white-dark: "#202329"
  surface-hover: "#efede7"
  surface-hover-dark: "#23262c"
  sunken-stone: "#e2e0d8"
  sunken-stone-dark: "#0c0e11"
  input-bg: "#ffffff"
  input-bg-dark: "#181a1f"
  # Ink
  board-ink: "#14161a"
  board-ink-dark: "#f2f1ec"
  ink-secondary: "#4f5257"
  ink-secondary-dark: "#b9bcc2"
  ink-tertiary: "#61656b"
  ink-tertiary-dark: "#8c9097"
  accent-hover: "#2c2f35"
  accent-hover-dark: "#ffffff"
  ink-wash: "#e4e1d9"
  ink-wash-dark: "#2a2d34"
  # Lines
  hairline: "#c9c6bd"
  hairline-dark: "#34373e"
  hairline-soft: "#dcd9d1"
  hairline-soft-dark: "#262930"
  # The fixed dark board and rail (never theme-inverted)
  board-fill: "#14161a"
  board-text: "#f2f1ec"
  board-muted: "#9ba0a8"
  board-line: "#22252b"
  board-chip-line: "#4a4f57"
  board-row-hover: "#1b1e24"
  # Alert signal
  alert-orange: "#e4572e"
  alert-orange-dark: "#ff6b44"
  alert-orange-hover: "#c94823"
  alert-orange-hover-dark: "#ff8a6b"
  alert-ink: "#a93c19"
  alert-ink-dark: "#ff8a6b"
  alert-wash: "#fbe7df"
  alert-wash-dark: "#3a211a"
  # Status
  success: "#1f6b45"
  success-dark: "#74c394"
  warning: "#8a5a00"
  warning-dark: "#d6a630"
  danger: "#b3261e"
  danger-dark: "#f14c4c"
  # Sport data
  sport-running: "#14161a"
  sport-running-dark: "#f2f1ec"
  sport-football: "#2f7d4f"
  sport-football-dark: "#74c394"
  sport-strength: "#6b4fbb"
  sport-strength-dark: "#b49cf5"
  sport-other: "#7c8189"
  sport-other-dark: "#9ba0a8"
  # Heat ramp (load intensity, empty cells use sunken-stone)
  heat-1: "#b9b5a8"
  heat-2: "#8a867a"
  heat-3: "#565b62"
  heat-4: "#24272c"
  heat-5: "#14161a"
  heat-1-dark: "#2a2d34"
  heat-2-dark: "#4c5059"
  heat-3-dark: "#7f848c"
  heat-4-dark: "#b9bcc2"
  heat-5-dark: "#f2f1ec"
typography:
  display:
    fontFamily: "Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, Noto Sans SC, Microsoft YaHei UI, Microsoft YaHei, sans-serif"
    fontSize: "30px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.01em"
  figure:
    fontFamily: "Cascadia Mono, Cascadia Code, Consolas, SFMono-Regular, ui-monospace, Liberation Mono, monospace"
    fontSize: "34px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  headline:
    fontFamily: "Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, Noto Sans SC, Microsoft YaHei UI, Microsoft YaHei, sans-serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  value:
    fontFamily: "Cascadia Mono, Cascadia Code, Consolas, SFMono-Regular, ui-monospace, Liberation Mono, monospace"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0em"
    fontFeature: "tnum"
  stat:
    fontFamily: "Cascadia Mono, Cascadia Code, Consolas, SFMono-Regular, ui-monospace, Liberation Mono, monospace"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0em"
    fontFeature: "tnum"
  title:
    fontFamily: "Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, Noto Sans SC, Microsoft YaHei UI, Microsoft YaHei, sans-serif"
    fontSize: "13.5px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.01em"
  body:
    fontFamily: "Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, Noto Sans SC, Microsoft YaHei UI, Microsoft YaHei, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  small:
    fontFamily: "Segoe UI Variable Text, Segoe UI, system-ui, -apple-system, Noto Sans SC, Microsoft YaHei UI, Microsoft YaHei, sans-serif"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  label:
    fontFamily: "Cascadia Mono, Cascadia Code, Consolas, SFMono-Regular, ui-monospace, Liberation Mono, monospace"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0.12em"
rounded:
  sm: "2px"
  DEFAULT: "2px"
  full: "9999px"
spacing:
  hairline: "3px"
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.board-ink}"
    textColor: "{colors.stone-ground}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 10px"
    typography: "{typography.small}"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-secondary:
    backgroundColor: "{colors.pass-white}"
    textColor: "{colors.board-ink}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 10px"
    typography: "{typography.small}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 10px"
    typography: "{typography.small}"
  button-danger:
    backgroundColor: "transparent"
    textColor: "{colors.danger}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 10px"
    typography: "{typography.small}"
  chip:
    backgroundColor: "{colors.pass-white}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.sm}"
    height: "28px"
    padding: "0 8px"
    typography: "{typography.label}"
  chip-active:
    backgroundColor: "{colors.ink-wash}"
    textColor: "{colors.board-ink}"
  tag:
    backgroundColor: "{colors.pass-white}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.sm}"
    padding: "2px 6px"
    typography: "{typography.label}"
  input:
    backgroundColor: "{colors.input-bg}"
    textColor: "{colors.board-ink}"
    rounded: "{rounded.sm}"
    height: "38px"
    padding: "0 10px"
    typography: "{typography.small}"
  panel:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.sm}"
  board:
    backgroundColor: "{colors.board-fill}"
    textColor: "{colors.board-text}"
    rounded: "{rounded.sm}"
---

# Design System: Boji Club

## Overview

**Creative North Star: "The Departure Board"**

Boji Club is a training log that behaves like a departure board. Sessions are rows ordered by time; a rescheduled session keeps its slot and stays lit instead of vanishing into a "changed" drawer; and the day's work is issued as one paper boarding pass you can complete or rebook. The board is dark and exact; the pass is paper-white and segmented. Everything else is stone ground and hairline rules. Two things are refused outright: the editor-console grey and the equal-card feed, along with any decorative hero that would sit above the data.

Numbers are instrument readings, not decoration. Times, load figures, sequence numbers and status labels are set in the system mono face with tabular figures so columns align and values can be compared at a glance; names and prose stay in the system sans stack (Segoe UI for Latin, Microsoft YaHei for Chinese). Hierarchy comes from type scale, the mono/sans split, and the space between regions. The one warm hue in the system — alert orange — is a signal, not an accent: it marks what changed and what was a race, and it is spent nowhere else.

The world is shared by Windows desktop and Android through one responsive layout. Desktop gets a 240px dark rail, a 960px column, the 52-week heatmap as the page's dominant object, a dark boarding board and a paper pass beneath. Mobile keeps the same order in one column, narrows the heatmap cells to 12px, and stacks the pass into segments. Light and dark are tuned as independent token sets; the board and rail, however, stay dark in both, because the board is the object, not a themed surface. This document records the shipped home surface after a finish review that landed the scored fixes; the other routes inherit this token layer but were not re-reviewed in that pass.

**Key Characteristics:**
- A departure-board metaphor: time-ordered rows, changed rows held in place and tinted, one paper pass per session.
- One reserved alert orange for change and race marks; the primary action is ink-black, never orange.
- System sans for names and prose; system mono with tabular figures for every time, count, sequence and status.
- The 52-week (near-one-year) heatmap is the home page's main object (13px cells desktop, 12px mobile); nothing competes with it.
- Flat at rest: 1px hairlines and tonal fills carry grouping; 2px radii everywhere; no resting shadows.
- A fixed dark board and rail that do not invert between light and dark themes.

## Colors

A stone-and-ink neutral field interrupted by exactly one warm signal. The palette is almost entirely light neutrals and a near-black; the alert orange is the only saturated hue that touches interface chrome, and it earns that place by meaning something.

### Primary
- **Board Ink** (`board-ink` · `board-ink-dark`): the filled primary action, body text and selection wash in light mode. In dark mode it inverts to near-paper so filled controls stay legible against the dark ground. This is the system's "accent" — deliberately an ink, not a hue.
- **Ink Wash** (`ink-wash` · `ink-wash-dark`): the only selected/tinted neutral fill, used for the active chip and active navigation row.

### Secondary
- **Alert Orange** (`alert-orange` · `alert-orange-dark`): the reserved signal for change and race. Fills the `rescheduled` status chip, tints changed board rows (12% wash, 18% on hover), marks race days on the heatmap, and draws the global 1px focus outline. It is deliberately rare.

### Tertiary (data and state only)
- **Status Green** (`success` · `success-dark`), **Status Amber** (`warning` · `warning-dark`), **Status Red** (`danger` · `danger-dark`): completion, load warnings and destructive/error states.
- **Run Ink** (`sport-running` · `sport-running-dark`), **Football Green** (`sport-football` · `sport-football-dark`), **Strength Violet** (`sport-strength` · `sport-strength-dark`), **Other Grey** (`sport-other` · `sport-other-dark`): categorical sport data on charts, icons, legends, the record form's sport selector and its pass plate. They never become interface accents.
- **Heat Ramp** (`heat-1` … `heat-5` · `heat-1-dark` … `heat-5-dark`): the five-step load-intensity scale for heatmap cells, resolving from pale stone to board ink. Empty cells use **Sunken Stone** (`sunken-stone` · `sunken-stone-dark`).
- **Feeling Ramp** (`feel-1` … `feel-5` · `feel-1-dark` … `feel-5-dark`): the five-step valence scale for the 感受 slider, resolving from muted rose through stone to green. It is used only in that control.

### Neutral
- **Stone Ground** (`stone-ground` · `stone-ground-dark`): the page field.
- **Paper** (`paper` · `paper-dark`): flat panels and ledger fields.
- **Pass White** (`pass-white` · `pass-white-dark`): the session pass, raised controls, chips and inputs.
- **Surface Hover** (`surface-hover` · `surface-hover-dark`): row and secondary-button hover.
- **Ink Secondary** (`ink-secondary` · `ink-secondary-dark`): body copy and explanations.
- **Ink Tertiary** (`ink-tertiary` · `ink-tertiary-dark`): metadata, micro labels and timestamps.
- **Hairline** (`hairline` · `hairline-dark`): outer panel edges and control strokes.
- **Hairline Soft** (`hairline-soft` · `hairline-soft-dark`): internal rules and ledger dividers.
- **Board Fill / Board Text / Board Muted / Board Line** (`board-fill`, `board-text`, `board-muted`, `board-line`): the fixed dark board and rail, identical in both themes. Board rows hover to `board-row-hover`; the planned chip border is `board-chip-line`.

### Named Rules
**The One Alert Rule.** Orange is reserved for change and race: tinted rescheduled/partial rows, the rescheduled chip, heatmap race dots, and the focus outline. It never fills a primary button, never colours a heading, and never appears as decoration. A screen with nothing changed and no race should carry no orange at all.

**The Ink-Not-Accent Rule.** The primary action fills with board ink, not with the alert hue. With every actionable control black, orange stays free to mean "something moved."

**The Fixed-Board Rule.** The board and rail are `board-fill` in both themes; they are not token-inverted. Paper surfaces flip with the theme, the board does not.

## Typography

**Display Font:** Segoe UI Variable Text (with Segoe UI, system-ui and Microsoft YaHei UI fallbacks)
**Body Font:** Same sans stack; Chinese resolves through Microsoft YaHei UI.
**Label / Mono Font:** Cascadia Mono (with Cascadia Code, Consolas and ui-monospace fallbacks).

**Character:** A two-voice system. Sans carries names and prose; mono carries the instrument readings. The visible seam between the two is the board's identity — a row title in sans sitting over its time, sequence and value in mono.

### Hierarchy
- **Figure** (600, 34px desktop / 28px mobile, line-height 1, -0.02em, tabular): the three weekly figures; the largest numbers on the page.
- **Display** (600, 30px, line-height 1, -0.01em): the greeting headline.
- **Headline** (600, 26px, line-height 1.15, -0.01em): page titles.
- **Value** (mono 600, 22px, line-height 1): pass figures; the record pass title in sans at the same size.
- **Stat** (mono 600, 20px, line-height 1): the heatmap's three summary figures and the record pass stub date.
- **Title** (600, 13.5px, 0.01em): panel and board headers, block titles. The pass's session name runs larger at 17px.
- **Body** (400, 14px/1.5): descriptions and journals; keep prose near 64ch.
- **Small** (400, 12.5px/1.45): secondary metrics, row metadata, button labels.
- **Label / Micro** (mono 400, 11px, 0.12em, uppercase; board and status chips 0.06em; date and stamp 0.14em): micro labels, timestamps, sequence numbers and board hints. This is the floor.

### Named Rules
**The Two-Stack Rule.** If a token can change, repeat or align — time, load, distance, sequence, status — it is set in the mono stack with tabular figures. Names, descriptions and button labels stay in the sans stack. Never set a column of numbers in the sans face.

**The Tabular Rule.** Every figure that can align with another uses tabular numerals; one figure is printed at one precision across the screen.

**The 11px Floor Rule.** No text ships below 11px. Density is bought with spacing, not smaller type.

## Layout

The shell is a fixed 240px dark rail at 1024px and above, with a 960px content column in the remaining width and 16px gutters; below 1024px the rail gives way to a 44px hairline top bar and a 52px fixed bottom navigation with a centered 44px plus. The content column is a single vertical stack with 16px gaps, in this order on the home screen: header (mono date/week line, greeting, week summary) → three-figure strip → heatmap panel → dark board → session pass.

The three-figure strip is a three-column grid bounded by a top and bottom hairline, each column divided by a vertical hairline. The heatmap panel is a single column at every width: a 52-week (about 53-column) load band with a month row above it, then a mono legend + date-range row, then a ruled three-column summary of training days, total load and races (20px mono) directly beneath. The band fits the 960px column at 1440px; on narrower widths it scrolls horizontally with its scrollbar visible and a 32px surface-matched edge fade on whichever side still has content, and auto-scrolls to the most recent weeks only on coarse pointers or below 768px. Board rows are 48px and adopt different grids by width: `56px 1fr 96px` on mobile (time, entry, status) and `70px 52px 1fr 86px 96px` on desktop (time, sequence, entry, value, status). The session pass is one stacked column below 768px and a five-column grid (`250px 1fr 1fr 1fr 170px`) above it. On coarse pointers every interactive target is at least 44×44 while fine-pointer controls stay compact.

Spacing follows a 4px base — 4, 8, 12, 16, 24, 32 — with a 3px gap reserved for heatmap cells and pass bit-grid squares.

## Elevation & Depth

**The Flat-At-Rest Rule.** Panels, board rows, the session pass, chips, inputs and the mobile plus are flat at rest: 1px hairlines and tonal fills carry grouping. Depth is expressed by tone, not shadow — a dark board on stone ground, a paper pass lifted from the ground by its hairline and white fill. The system defines exactly one shadow token for layers that genuinely float (scrim-backed drawers and overlays); nothing on the home surface uses it.

### Shadow Vocabulary
- **Floating Sheet** (`0 16px 40px rgba(10, 12, 16, 0.18)`): scrim-backed drawers and overlays only. Dark mode separates with borders and tone instead.

### Named Rules
**The Tone-Not-Shadow Rule.** To lift something, change its fill or add a hairline — never add a resting box-shadow. Focus is an outline (1px alert, 2px offset), not a glow.

## Shapes

Corners are functionally square: 2px on every panel, board row, pass, button, chip, tag, input and heatmap cell. The only full circles are status dots, race dots and toggle tracks. The mobile plus is a 44px square at 2px radius, not a pill or a circle.

The pass is segmented by 1px dashed perforations — vertical between value segments on desktop, a top rule when segments stack on mobile — and the board's rows are divided by 1px solid hairlines. Dashed rules here are structural (they read as a torn-off ticket), not ambient decoration. Nothing uses a large radius or a coloured left stripe.

## Components

### Buttons
- **Shape:** 2px radius; 32px visual height on fine pointers, 44px minimum on coarse pointers; 12.5px semibold label (13px on coarse).
- **Primary:** board-ink fill with ground-coloured text; hover deepens to `accent-hover`. This is the "complete / record" action.
- **Secondary:** pass-white fill with a 1px hairline; hover raises the border to ink-tertiary and fills `surface-hover`.
- **Ghost:** transparent with ink-secondary text; hover reveals a sunken fill.
- **Danger:** transparent with red text, used for destructive actions only.
- **Focus:** a 1px alert outline at 2px offset (the one sanctioned non-semantic use of orange).

### Status Chips (board)
Compact mono tags on the dark board: 2px radius, 1px border, `px-2 py-1`, mono 11px at 0.06em tracking. States are encoded on the fixed board palette, in both themes: **today** = light hairline border and light text; **planned** = `board-chip-line` border with muted text; **done / skipped** = no border, muted text; **partial** = muted (#9BA0A8) border and text; **rescheduled** = filled alert orange with board-ink text. The chip always carries a word, so status never relies on colour alone.

### Board Rows (signature)
The dark boarding board (`board-fill`, 2px radius) opens with a 13.5px semibold title and a mono hint, then rows 48px tall divided by `board-line` hairlines. Each row shows time (mono 12.5, medium, light), a day-of-year sequence `#NNN` (mono 11, muted, desktop only), the entry title in sans 13 with a mono 11 meta line, the value (mono 12.5, desktop), and the status chip. Rows are time-ordered — today and upcoming above, past below — and a rescheduled or partial row keeps its slot, tinted with a 12% alert wash (18% on hover). Normal rows hover to `board-row-hover`. Nothing is yanked into a separate "changed" section.

### Session Pass (signature)
One paper-white, 2px-radius card per session, bounded by a 1px hairline, segmented by 1px dashed perforations. Desktop runs five columns — session identity (250px) → sport → target → intensity → stub (170px); mobile stacks them. The stub is a `surface` field holding the date at 22px mono, the sequence, the week, and a 3×3 binary bit-grid of 9px squares. Completing, moving or skipping stamps the card: a 2px board-ink border, mono 12px semibold at 0.14em, rotated −3deg, that animates in over 220ms. An actions row below holds primary / secondary / ghost buttons.

### Record Pass Header (add form)
The record form opens with the pass it will issue: a paper-white, 2px-radius header carrying a filled 46px sport plate (the sport hue, icon in ground colour), the mono pass label and DRAFT state, the record title at 22px, and a mono metadata line (date · sport · training/race). A 120px dashed stub on the right holds the date at 20px mono and the draft state. A race adds a filled alert-orange 比赛 tag beside the title and an orange dot on the 比赛详情 section; the sport selector's active chip takes the sport hue as its border and shows each sport as a 6px dot. The body below stays stone-and-paper; the colour budget is spent on identity, not decoration.

### Heatmap (signature)
A 52-week × 7-day grid (near one year; about 53 columns): 13px cells on desktop, 12px on mobile, 2px radius, 3px gaps. Cells fill from the five-step ink heat ramp (`heat-1` … `heat-5`), empty days use `sunken-stone`, and race days carry a 4px alert dot in the top-right corner. A month row sits above the grid, aligned to the columns and scrolling with them: the first column is labelled, then every month change at least three columns after the last label (monthly where the columns allow), in 11px mono tertiary ink. The weekday key is mono 11 on 13px / 12px line boxes, labelling Mon, Wed and Fri only. Beneath the band, one row holds a mono 11 date-range footer (e.g. 2025.12 — 2026.12) on the left and the 14px-square legend (少→多) on the right; a ruled three-column row of training days, total load and races at 20px mono sits directly below. At narrow widths the band scrolls horizontally with a visible scrollbar and a 32px surface-matched edge fade on the scrollable side, and auto-scrolls to the most recent weeks only on coarse pointers or below 768px (fine-pointer desktops open at the year's beginning). The heatmap is the page's first and largest object.

### Chips and Tags
- **Chips:** interactive filter/choice controls, 28px tall, 2px radius, pass-white fill with a hairline; hover raises the border; active uses `ink-wash` fill, board-ink text and semibold. Used on the home footer for improvement areas.
- **Sport chips:** each carries a 6px sport-hue dot; the active chip takes the sport hue as its 1px border. Colour is categorical identification, so the label stays ink.
- **Race chip:** when the race record type is active it fills alert orange with board-ink text — the one place a chip carries the alert hue, because the chip itself changes the record's kind.
- **Tags:** static 11px labels at 2px radius, pass-white fill, hairline, `px-1.5 py-0.5`; used on the pass for improvement areas. A tag is never expanded into a button unless it is interactive.

### Inputs and Fields
- **Style:** 38px tall (44px on coarse pointers), 2px radius, pass-white fill, 1px hairline, 13px text, `px-2.5`; the label sits above in mono 11 uppercase at 0.12em tertiary ink.
- **Focus:** the border turns alert orange (functional focus, not a "change" signal); there is no glow or ring beyond the global outline. The two picker triggers are the exception: they keep the global alert outline for keyboard focus and turn their border ink only while their sheet is open.
- **Rating sliders:** a 6px track; RPE shows the five-step heat ramp across the full track, 感受 shows the five-step feeling ramp, and other ratings fill an ink track to the value. The thumb is a 14px ink circle with a 2px paper ring, and the track's corners stay at 2px.

### Select (listbox)
A paper field (38px, or 28px in the `sm` inline variant) showing the current option at 13px with a 13px chevron. Its border turns ink while the menu is open — the same mark an active chip wears; focus relies on the global alert outline rather than an orange border. The menu is a portaled paper sheet — 2px radius, 1px hairline, sheet shadow — that opens below the field, flips above when space runs out, and clamps to the viewport. Its width is the widest option, with the field's width as a floor. Options are 32px rows (44px on coarse pointers) at 13px, each with a 6px marker gutter; the row under the pointer or the arrow keys takes a sunken fill, and the chosen option is the only one set in semibold, marked by an ink square in that gutter. Keyboard: arrows move, Enter selects, Escape closes only the menu, not a sheet beneath it.

### Date Picker (calendar sheet)
The field reads the date in mono tabular figures as `2026.12.11` with a 14px calendar glyph; its border turns ink while the calendar is open. The calendar is a portaled 272px paper sheet. A ruled header holds the month at 13px mono semibold (`2026年12月` / `Dec 2026`) between two 28px chevron buttons. The weekday key is mono 11 tertiary, Monday-first. Days are 32px mono cells in a fixed six-row grid so the sheet never changes height between months: in-month days in ink, adjacent months in tertiary, blocked days in tertiary at 50%; the chosen day fills board-ink with ground text, today keeps a 1px ink-tertiary ring while unchosen, and the footer holds a mono 11 `今天` action on the left and the ISO date on the right. Arrow keys move a day or a week across months, Enter commits.

### Confirm Dialog
Every irreversible action — delete, discard, archive — goes through this dialog; the browser's native `confirm` is never called. It mounts at the document root so it can sit above a sheet or a popover without being clipped. On desktop it is a 360px glass panel centred over the scrim; on mobile it rises from the bottom edge like the Sheet, with only the top corners rounded. A 13.5px semibold title states the consequence as a question, and a 12px muted line says what survives ("自动纪录会恢复显示"). A 1px hairline divides the footer, which holds a secondary 取消 and one primary action: board-ink for ordinary confirms, danger fill for destructive ones. Focus lands on 取消 when the action is destructive; Escape and the scrim cancel; closing returns focus to the control that opened it. The one prompt the browser still draws is `beforeunload` (closing the tab with unsaved profile edits), which no page can restyle.

### Navigation
- **Desktop:** a fixed 240px dark rail (`board-fill`) with a mono `BOJI CLUB` mark at 13px/0.1em, a full-width 40px record button (light fill, board-ink text, 2px radius), and 36px nav rows at 12.5px. Active rows take a light fill with board-ink semibold text; inactive rows are `board-muted` with a `#22252B` hover. A 28px avatar block sits in the footer.
- **Mobile:** a 44px hairline top bar with the mark and a preview badge; a fixed 52px bottom bar on glass (`backdrop-blur: 14px`, `saturate(150%)`), 11px labels, active tab adds font weight and a heavier icon stroke. The centered plus is a 44px square (2px radius, accent fill, no resting shadow) lifted 16px above the bar.

## Do's and Don'ts

### Do:
- **Do** keep the board time-ordered and hold a rescheduled or partial row in its slot, tinted with the alert wash rather than relocated to a separate section.
- **Do** keep the 52-week heatmap as the home page's first and dominant object: 13px cells desktop, 12px mobile, five-step ink heat ramp, alert dots for races.
- **Do** let the 52-week band scroll horizontally at narrow widths with its scrollbar visible and a surface-matched edge fade on the side that can scroll; never compress cells below 12px to avoid scrolling.
- **Do** reserve alert orange for change and race marks, and keep primary actions board-ink. The only other sanctioned use is the 1px focus outline.
- **Do** let sport hues identify a sport in the record form — the pass plate, the sport chips' dots and active border, the sport section's dot — and nowhere else in interface chrome.
- **Do** mark configuration state with a 6px dot before a row's meta (amber = not configured, ink-tertiary = not connected), and use a sport-hue dot for the profile's primary sport.
- **Do** set every time, count, sequence number and status label in the system mono stack with tabular figures; keep names and prose in the system sans stack.
- **Do** separate with 1px hairlines and tonal fills — a dark board on stone, a paper pass on stone — and keep every corner at 2px.
- **Do** provide 44×44 coarse-pointer hit areas while keeping fine-pointer controls compact (32px buttons, 38px inputs).
- **Do** tune dark mode from its own token set, keeping the board and rail fixed dark in both themes.
- **Do** keep the mobile plus a 44px square with 2px radius and no resting shadow.
- **Do** route every date and every option choice through the paper popovers; they mount at the document root so a sheet or a scroll area never clips them, and they flip and clamp themselves.
- **Do** send every delete, discard and archive through the confirm dialog, with the consequence in the title and what survives in the description.

### Don't:
- **Don't** reintroduce the editor-console grey, the equal-card feed, or a decorative hero above the data.
- **Don't** demote or relocate the heatmap, or let a chart, card or decoration compete with it.
- **Don't** use alert orange as a general accent, a button fill, a heading colour or decoration; it means change or race.
- **Don't** put a decorative kicker or eyebrow above a heading. The mono date/week line on the home page is a board timestamp carrying real data, not a kicker — do not generalise it into an eyebrow pattern.
- **Don't** use pills, large radii, decorative gradients, glass filler, coloured left stripes or texture on panels; the only circles are dots, toggle tracks and slider thumbs, and the only gradients are the heatmap band's surface-matched scroll-fade, the RPE load ramp and the 感受 valence ramp.
- **Don't** tint section backgrounds, buttons or headings with a sport hue; sport colour marks identity, never action or chrome.
- **Don't** add resting shadows or lift panels; the only shadow is the sheet token for true overlays and their paper popovers.
- **Don't** fall back to a native date input or a native select: the browser draws those menus with the OS palette and they leave the world. The popover replaces both.
- **Don't** call `window.confirm`, `window.alert` or `window.prompt`; the OS draws them and they cannot be themed. The confirm dialog replaces all three.
- **Don't** show one figure at two precisions, or set numbers in the sans face.
- **Don't** move a changed row out of its time slot, or signal status with colour alone — the chip carries the word.
- **Don't** hard-code copy outside the i18n dictionaries (`zh`, `en`).
