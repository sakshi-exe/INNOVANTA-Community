---
name: INNOVANTA
description: Warm editorial innovation ecosystem — Manifest · Build · Impact
colors:
  cream-bg: "#f5efe5"
  cream-bg-alt: "#ede2d1"
  cream-card: "#faf6ef"
  espresso-text: "#302019"
  warm-muted: "#806b59"
  gold-accent: "#d9a34e"
  purple-accent: "#b99be8"
  grid-line: "#d9cbb7"
  warm-border: "#d9c7ad"
  dark-bg: "#1d1816"
  dark-bg-alt: "#29211e"
  dark-card: "#25201d"
  dark-text: "#f3eadc"
  dark-muted: "#bba895"
  dark-gold: "#d2a45b"
  dark-purple: "#aa91d5"
  dark-grid: "#3d332b"
  dark-border: "#544638"
  status-open: "#28705c"
typography:
  display:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "clamp(40px, 6vw, 80px)"
    fontWeight: 600
    lineHeight: 0.96
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "clamp(36px, 4.8vw, 64px)"
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.25
  body:
    fontFamily: "Cormorant Garamond, serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: "DM Mono, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    letterSpacing: "0.12em"
rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  pill: "9999px"
spacing:
  xs: "8px"
  sm: "16px"
  md: "24px"
  lg: "32px"
  xl: "48px"
  section-y: "96px"
components:
  button-primary:
    backgroundColor: "{colors.espresso-text}"
    textColor: "{colors.cream-bg}"
    rounded: "{rounded.md}"
    padding: "0 18px"
    height: "40px"
  button-outline:
    backgroundColor: "{colors.cream-card}"
    textColor: "{colors.espresso-text}"
    rounded: "{rounded.md}"
    padding: "0 18px"
    height: "40px"
  card-surface:
    backgroundColor: "{colors.cream-card}"
    textColor: "{colors.espresso-text}"
    rounded: "{rounded.xl}"
    padding: "24px 28px"
---

# Design System — INNOVANTA

## Overview

INNOVANTA pairs a warm, architectural blueprint aesthetic with calm editorial typography. The system balances structured technical precision (blueprint grids, `DM Mono` uppercase eyebrows, hairline `1px` borders) with human warmth (cream parchment `#f5efe5`, espresso ink `#302019`, and `Cormorant Garamond` serif body copy). Dark mode inverts into warm dark espresso (`#1d1816`) while preserving the gold (`#d9a34e` / `#d2a45b`) and soft purple (`#b99be8` / `#aa91d5`) accents.

## Colors

- **Primary / Accent:** Gold (`--gold`: `#d9a34e` light / `#d2a45b` dark) for active indicators, hero emphasis, and iconography; Purple (`--purple`: `#b99be8` light / `#aa91d5` dark) for scroll progress and splash infinity highlights.
- **Neutral Surfaces & Ink:**
  - Light theme (`:root`): `--bg: #f5efe5`, `--bg2: #ede2d1`, `--card: #faf6ef`, `--text: #302019`, `--muted: #806b59`, `--grid: #d9cbb7`, `--border: #d9c7ad`.
  - Dark theme (`:root[data-theme='dark']`): `--bg: #1d1816`, `--bg2: #29211e`, `--card: #25201d`, `--text: #f3eadc`, `--muted: #bba895`, `--grid: #3d332b`, `--border: #544638`.
- **Semantic Status:** Open registration badges use `#28705c` text with `#77a796` border.

## Typography

- **Headings (`--heading`):** `'Space Grotesk', sans-serif`, weight `600`, tight tracking (`-0.02em`) on display/section titles (`clamp(36px, 4.8vw, 80px)`).
- **Editorial Body & Script (`--serif`):** `'Cormorant Garamond', serif`, weights `400`–`500`, relaxed line height (`1.65`–`1.7`) for intros, descriptions, and subtitle scripts.
- **Technical Labels & Eyebrows (`--mono`):** `'DM Mono', monospace`, weight `500`, uppercase or spaced (`letter-spacing: 0.12em` to `3.5px`), `9px`–`12px` for eyebrows, indices (`01`–`06`), metadata, and navigation tooltips.

## Layout

- **Container:** Centered `max-width: 1180px` with `28px` horizontal padding (`18px` on `<= 600px`).
- **Vertical Rhythm:** Sections use `96px` vertical padding (`75px` on mobile), with `main { padding-bottom: 64px; }` and `footer { padding-bottom: 96px; }` to keep the bottom-right `RadialNav` clear of content.
- **Breakpoints:** Desktop (`> 900px`), Tablet (`<= 900px`: 2-column pillar grids, stacked feature/event previews), Mobile (`<= 600px`: single-column grids, hidden `.floating-glyphs`).
- **Sticky Header & Floating Nav:** Top `.navbar` (`64px`, `z-index: 30`), `RadialNav` bottom-right (`z-index: 40`), scroll progress bar (`z-index: 60`), modals (`z-index: 80`).

## Elevation & Depth

- **Flat Tonal Layering & Hairline Borders:** Cards and sections rely on `1px solid var(--border)` and subtle surface contrast (`--bg` vs `--card` vs `--bg2`) rather than heavy drop shadows.
- **Glass & Modal Depth:** `.navbar` uses `color-mix(in srgb, var(--bg) 92%, transparent)` with `backdrop-filter: blur(12px)`. Modals use `box-shadow: 0 24px 60px rgba(0,0,0,0.35)` over a `backdrop-filter: blur(8px)` backdrop.

## Shapes

- **Architectural Grids & Rounded Controls:** Structural grids (`.pillar-grid`, `.about-grid`, `.benefit-grid`) use crisp `0px` corners with shared `1px` borders. Interactive controls (`.solid-button`, `.outline-button`, `.filter-row button`) use `8px` radius; event rows use `16px` (`12px` for inner poster cards); `RadialNav` nodes are circular (`50%`).

## Components

- **Buttons (`.solid-button`, `.outline-button`):** `min-height: 40px`, `border-radius: 8px`, `Space Grotesk` `13px` medium, `1px` border.
- **Blueprint Hero & PageTitle:** `.blueprint` 72px/144px CSS grid overlay + interactive canvas + noise grain + `InfinityArt` backdrop.
- **Cards (`.tilt-card`, `.pillar-card`, `.event-row`, `.project-card`):** `var(--card)` surface with `1px solid var(--border)` and border/background transitions on hover.
- **Navigation (`Navbar` + `RadialNav`):** Minimal top bar (logo, theme toggle, auth controls) paired with a bottom-right quarter-arc `RadialNav` (`48px` trigger, `40px` icon nodes).

## Do's and Don'ts

- **Do** use only the `:root` / `[data-theme='dark']` CSS custom properties and `--heading` / `--serif` / `--mono` font stacks.
- **Do** respect `prefers-reduced-motion: reduce` and keep `AnimatePresence` route transitions and hash links intact.
- **Don't** introduce unstyled generic blues/grays, heavy SaaS drop shadows, or extra font families outside the defined stack.
- **Don't** allow `RadialNav` or sticky headers to overlap interactive controls or footer content.
