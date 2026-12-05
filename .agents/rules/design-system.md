# 180 Core & 180 Pay Enterprise Technical Design System (`DESIGN.md`)

**Status:** Strictly Enforced  
**Reference Implementation:** `apps/180-core-website/components/SecurityShowcase.tsx` (`/security`)  
**Centralized CSS Source of Truth:** `packages/ui/src/styles/tokens.css`  
**Applies to:** All applications (`apps/*`) and shared UI packages (`packages/ui`, `packages/*`).

---

## 1. Aesthetic Identity & Design Philosophy

The 180 ecosystem design language is **Enterprise Technical Precision**, modeled directly after the `/security` page architecture: serious, structured, bordered, and engineered for institutional and developer trust.

- **Strict 1px Bordered Architecture:** Every major container, hero band, metrics strip, capability matrix, and discovery table uses sharp `0px` corners (`--radius: 0px`) and crisp `1px` architectural borders (`--border-architectural`: `#d4d4d8` in light mode, `#27272a` in dark mode — equivalent to `border-zinc-300 dark:border-zinc-800`).
- **Customer-Facing Exception (180 Pay & 180 Identity Popups / Bottom Sheets):** End-user checkout (`apps/180-pay-frontend/src/app/checkout/*`, `apps/180-profile-frontend/src/app/checkout/*`) and OAuth/Identity login popups (`apps/180-profile-frontend/src/app/auth/*`, `apps/180-profile-frontend/src/components/auth/*`) use friendly consumer-grade rounded corners (`rounded-xl`, `rounded-2xl`, `rounded-lg`) rather than strict `0px` developer corners.
- **Equal-Proportion Framing:** Content is framed inside a `max-w-7xl` (`80rem`) architectural shell with equal left/right proportions (e.g., 50/50 split grids, balanced 3-column strips, and symmetrical `border-x` rails).
- **Zero Floating Card Bloat:** No soft rounded-2xl/3xl floating cards, no drop shadows (`shadow-lg`, `shadow-2xl`), no hover bounce animations (`hover:-translate-y`), no gradient text clipping that risks invisibility, and zero emoji characters in UI copy.
- **Zero-Blue Mandate:** Blue (`#2563EB`, `#3B82F6`, `bg-blue-*`, `text-blue-*`, `from-blue-*`, `to-blue-*`) and blue gradients are **strictly prohibited** as brand or interactive accents.

---

## 2. Centralized CSS Architecture (`packages/ui/src/styles/tokens.css`)

**All CSS styling, color tokens, and structural primitives MUST live in `packages/ui/src/styles/tokens.css`.**
- Every app (`apps/*/app/globals.css` or `apps/*/src/app/globals.css`) MUST import `@workspace/ui/styles/tokens.css` and MUST NOT define duplicate `:root`, `.dark`, or custom CSS rules.
- Frontend components and pages MUST NOT contain hardcoded CSS styles, inline `style={{...}}` color/font/border overrides, or hardcoded hex color values.
- Use the centralized classes from `tokens.css` (`bg-grid-architectural`, `enterprise-hero`, `enterprise-shell`, `enterprise-strip`, `enterprise-matrix`, `enterprise-cell`, `enterprise-spec-tag`, `enterprise-eyebrow`, `enterprise-btn-primary`, `enterprise-btn-secondary`, `enterprise-code-block`) or semantic Tailwind tokens mapped to `tokens.css`.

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
| `--surface` | `#FFFFFF` | `#111114` | Enterprise bands, matrix cells, panels |
| `--surface-muted` | `#F4F4F5` | `#18181B` | Hover states, table headers, subtle strips |
| `--border` | `#E4E4E7` | `rgba(255,255,255,0.09)` | Hairline internal dividers |
| `--border-architectural` | `#D4D4D8` | `#27272A` | Primary `1px` structural grid & section borders |
| `--foreground` | `#18181B` | `#FAFAFA` | Primary headings & high-contrast values |
| `--muted-foreground` | `#52525B` | `#A1A1AA` | Body copy, descriptions, subtitles |
| `--subtle-foreground` | `#71717A` | `#71717A` | Spec codes, timestamps, metadata |

### Semantic Status Tokens
- **Success / Verified / Active:** `#047857` (Light) / `#34D399` (Dark)
- **Warning / Pending / Review:** `#B45309` (Light) / `#FBBF24` (Dark)
- **Destructive / Failed / Revoked:** `#B91C1C` (Light) / `#F87171` (Dark)

---

## 3. Security-Page Structural Blueprint (Website Standard)

Every primary marketing, product, documentation, and corporate page MUST follow this 4-band architectural structure:

1. **Band 1 — Architectural Hero (`.enterprise-hero` + `.bg-grid-architectural`):**
   - Full-width `border-b border-zinc-300 dark:border-zinc-800` with `bg-grid-architectural` backdrop.
   - Inside `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`:
     - Monospace eyebrow (`.enterprise-eyebrow`, e.g., `Cryptography & Security Doctrine // Spec v1.0`) with a `1.5px` square indicator (`h-1.5 w-1.5 bg-primary`).
     - Display H1 (`text-4xl sm:text-5xl font-black tracking-tight leading-[1.08]`) with a single solid `text-primary` highlight (never `bg-clip-text text-transparent`).
     - Right-aligned or split CTA pair: secondary bordered button (`.enterprise-btn-secondary`) + primary solid button (`.enterprise-btn-primary`).
     - When a page includes an interactive widget (e.g., `/pay` Sandbox), place it in an equal `50/50` (`lg:grid-cols-2 divide-x`) split container with `1px` borders.

2. **Band 2 — 3-Column Telemetry / Spec Strip:**
   - Directly attached below the hero divider: `grid-cols-1 sm:grid-cols-3 border-x border-b border-zinc-300 dark:border-zinc-800 divide-y sm:divide-y-0 sm:divide-x divide-zinc-300 dark:divide-zinc-800`.
   - Each cell displays a `font-mono text-xs` key on the left and a bold value on the right (e.g., `TOKEN SIGNATURE` / `RSA-256 ASYMMETRIC`).

3. **Band 3 — Bordered Capability Matrix (`.enterprise-matrix` + `.enterprise-cell`):**
   - `grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-t border-l border-zinc-300 dark:border-zinc-800`.
   - Each cell (`border-r border-b`) contains:
     - Top row: `h-9 w-9` square icon box (`border`) + monospace spec code (`.enterprise-spec-tag`, e.g., `SEC-01`, `PAY-01`, `ID-01`, `CORP-01`).
     - Middle: concise title (`text-sm font-bold`) + technical description (`text-xs text-muted-foreground`).
     - Footer strip: `pt-3 border-t` monospace specification metadata (e.g., `ALG: RS256 · JWKS`).

4. **Band 4 — Endpoint / Reference Table or CDN Code Panel:**
   - Structured `border` table or dark terminal block (`.enterprise-code-block`) with CDN-only `<script src=".../sdk/v1/180-core-sdk.min.js" async></script>` examples (zero `npm install` instructions).

---

## 4. Typography & Font System

- **Primary Sans Font:** `'Satoshi', 'Inter', ui-sans-serif, system-ui, sans-serif`
- **Technical / Monospace Font:** `'Fira Code', 'JetBrains Mono', ui-monospace, monospace` (mandatory for spec codes, currency totals, transaction IDs, API keys, endpoints, and tabular metrics with `tabular-nums`).

---

## 5. Corporate Header & Footer Specification

### Header (`CorporateHeader` & Developer `Navbar`)
- Sticky `h-16` (`64px`) bar with `border-b border-zinc-300 dark:border-zinc-800 bg-white/95 dark:bg-black/90 backdrop-blur-xl`.
- **Left:** Clean brand mark + wordmark.
- **Center:** Flat horizontal links (`180 Pay`, `180 Identity`, `Security`, `Docs`) — **no `Products` dropdown**.
- **Right:** Theme toggle + secondary action (`180 Profile`) + primary solid CTA (`Developer Console` / `Dashboard`).

### Footer (`CorporateFooter`)
- Crisp `border-t border-zinc-300 dark:border-zinc-800 bg-surface` section with structured directory columns and muted `180 CORE` watermark.
