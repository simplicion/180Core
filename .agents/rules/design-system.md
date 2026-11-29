# 180 Core & 180 Pay Institutional Design System (`DESIGN.md`)

**Status:** Strictly Enforced
**Applies to:** All applications (`apps/*`) and shared UI packages (`packages/ui`, `packages/*`).

---

## 1. Aesthetic Identity & Design Philosophy

The 180 ecosystem design language is **Institutional Corporate Precision**: serious, structured, non-cartoonistic, and engineered for financial and developer trust.

- **Crisp Architectural Surfaces:** Light mode uses pure white (`#FFFFFF`) and porcelain (`#FAFAFA`) with subtle `1px` architectural grid backdrops on hero bands and hairline `#E4E4E7` borders. Dark mode uses true obsidian (`#09090B`) and elevated charcoal (`#111114`) with `rgba(255, 255, 255, 0.09)` hairline borders.
- **No Cartoonish or Bouncy Gimmicks:** Zero oversized `rounded-3xl` pill bloat on standard controls, zero `hover:-translate-y` bounce animations, zero neon/blue glow shadows, and zero emoji characters in UI copy.
- **Zero-Blue Mandate:** Blue (`#2563EB`, `#3B82F6`, `bg-blue-*`, `text-blue-*`, `from-blue-*`, `to-blue-*`) and blue gradients are **strictly prohibited** as brand or interactive accents.

---

## 2. Centralized Color Tokens (`packages/ui/src/styles/tokens.css`)

All colors MUST be consumed via semantic CSS custom properties or Tailwind tokens mapped to `tokens.css`. Never hardcode hex values or color utility overrides inside `page.tsx`.

### Primary Brand Accent: Sovereign Plum / Royal Violet
- `--primary`: `#6D28D9` (Light) / `#7C3AED` (Dark)
- `--primary-hover`: `#5B21B6` (Light) / `#6D28D9` (Dark)
- `--primary-foreground`: `#FFFFFF`
- `--primary-subtle`: `rgba(109, 40, 217, 0.08)`
- `--primary-border`: `rgba(109, 40, 217, 0.22)`
- `--ring`: `#6D28D9`

### Surface & Neutral Ink Tokens
| Token | Light Mode | Dark Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--background` | `#FAFAFA` | `#09090B` | App canvas |
| `--surface` | `#FFFFFF` | `#111114` | Elevated cards, panels, modals |
| `--surface-muted` | `#F4F4F5` | `#18181B` | Nested panels, table headers, subtle pills |
| `--border` | `#E4E4E7` | `rgba(255,255,255,0.09)` | Hairline `1px` structural dividers |
| `--foreground` | `#18181B` | `#FAFAFA` | Primary headings & high-contrast values |
| `--muted-foreground` | `#52525B` | `#A1A1AA` | Body copy, descriptions, subtitles |
| `--subtle-foreground` | `#71717A` | `#71717A` | Metadata, timestamps, table column headers |

### Semantic Status Tokens
- **Success / Settled / Active:** `#047857` text, `rgba(4, 120, 87, 0.08)` background, `rgba(4, 120, 87, 0.22)` border.
- **Warning / Pending / Review:** `#B45309` text, `rgba(180, 83, 9, 0.08)` background, `rgba(180, 83, 9, 0.22)` border.
- **Destructive / Failed / Revoked:** `#B91C1C` text, `rgba(185, 28, 28, 0.08)` background, `rgba(185, 28, 28, 0.22)` border.

---

## 3. Typography & Font System

- **Primary Sans Font:** `'Satoshi', 'Inter', ui-sans-serif, system-ui, sans-serif`
- **Technical / Monospace Font:** `'Fira Code', 'JetBrains Mono', ui-monospace, monospace` (mandatory for currency totals, transaction IDs, API keys, slugs, timestamps, and tabular metrics with `tabular-nums`).

### Typographic Scale
- **Hero Display:** `text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08]`
- **Page Header (H1):** `text-2xl font-bold tracking-tight leading-tight text-foreground`
- **Section Header (H2):** `text-lg font-semibold tracking-tight text-foreground`
- **Card Title (H3):** `text-sm font-semibold tracking-tight text-foreground`
- **KPI Metric Value:** `text-2xl font-bold font-mono tabular-nums tracking-tight text-foreground`
- **Body Copy:** `text-sm text-muted-foreground leading-relaxed`
- **Table / Meta Label:** `text-xs font-medium uppercase tracking-wider text-subtle-foreground`

---

## 4. Radii, Borders & Elevation

- **Buttons & Inputs:** `rounded-lg` (`8px`), height `h-9` (compact/table) or `h-10` (standard) or `h-11` (hero CTA).
- **Cards & Modals:** `rounded-xl` (`12px`) with `border border-border bg-surface shadow-xs`.
- **Status Badges:** `rounded-md` (`6px`), `text-[11px] font-semibold px-2 py-0.5`.
- **No heavy drop shadows:** Elevation is communicated through crisp `1px` borders and subtle `bg-background` vs `bg-surface` contrast.

---

## 5. Corporate Header & Footer Specification

### Header (`CorporateHeader`)
- Sticky `h-16` (`64px`) bar with `border-b border-border bg-surface/95 backdrop-blur-sm`.
- **Left:** Clean brand mark + wordmark.
- **Center:** Restraint-focused horizontal links (`Product`, `Solutions`, `Pricing`, `Docs`) with clean dropdowns and `text-sm font-medium text-muted-foreground hover:text-foreground`.
- **Right:** Secondary text action (`Log in`) + Primary solid button (`Get Started` / `Console`).

### Footer (`CorporateFooter`)
- Crisp `border-t border-border bg-surface` section.
- **Top Grid:** 5–6 clean directory columns (`Product`, `Resources`, `Developers`, `Company`, `Legal`), `text-xs font-semibold text-foreground` headings and `text-sm text-muted-foreground` links.
- **Bottom Watermark:** Full-width, oversized muted typographic wordmark (`180 CORE`) in `text-border/70` (`select-none`) anchored cleanly below the copyright/status bar.
