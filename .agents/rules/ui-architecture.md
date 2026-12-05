# UI Architecture Rules (`UI_UX.md`)

**Status:** Strictly Enforced  
**Applies to:** All frontend applications (`apps/*`) and shared packages (`packages/ui`).

## 1. Centralized CSS & Zero Hardcoded Styles
- **Single CSS Source of Truth (`packages/ui/src/styles/tokens.css`):** All color tokens, architectural border variables (`--border-architectural`), surface tokens, typography defaults, and shared enterprise layout/button/matrix classes (`.bg-grid-architectural`, `.enterprise-hero`, `.enterprise-shell`, `.enterprise-matrix`, `.enterprise-cell`, `.enterprise-spec-tag`, `.enterprise-btn-primary`, `.enterprise-btn-secondary`, `.enterprise-code-block`) MUST reside in `packages/ui/src/styles/tokens.css`.
- **NEVER** duplicate `:root` / `.dark` variables or write custom CSS blocks inside `apps/*/app/globals.css` or `apps/*/src/app/globals.css`. Every app's `globals.css` MUST only import `@workspace/ui/styles/tokens.css` and Tailwind layers.
- **NEVER** write hardcoded CSS, hex colors, `blue-*` utility classes, `bg-clip-text text-transparent` gradients, or inline `style={{...}}` visual overrides inside `page.tsx`, `layout.tsx`, or feature components.
- All semantic colors and borders (`bg-primary`, `text-primary`, `bg-surface`, `border-border`, `border-zinc-300 dark:border-zinc-800`, `text-muted-foreground`) MUST resolve through centralized tokens and `tokens.css`.

## 2. Security-Page Enterprise Structure Standard
- Every marketing, product, documentation, and corporate page MUST follow the `/security` (`SecurityShowcase.tsx`) architectural layout defined in `.agents/rules/design-system.md`:
  - `bg-grid-architectural` hero with monospace `//` eyebrow, sharp `0px` edges, and `1px` borders.
  - Equal-proportion `50/50` split panels or 3-column `divide-x` telemetry strips.
  - `1px`-bordered capability matrices with `CODE-01`..`CODE-N` spec tags (`border-t border-l` + `border-r border-b`).
  - No floating `rounded-2xl`/`rounded-3xl` shadowed cards on marketing or documentation pages.

## 3. Component Reusability & Folder Structure
- **Atoms (`packages/ui/src/components/`):** `Button`, `Input`, `Textarea`, `StatusBadge`, `SurfaceCard`.
- **Molecules (`packages/ui/src/components/`):** `MetricCard`, `PageHeader`, `DataTableShell`, `ConfirmModal`, `PlatformDrawer`, `PlatformModal`, `SkeletonBoundary`.
- **Organisms (`packages/ui/src/components/`):** `CorporateHeader`, `CorporateFooter`, `MaintenanceLockWall`, `OfflineWall`, `FeatureLock`.
- **Templates / Pages (`apps/*/app/**/page.tsx`):** Pages compose `@workspace/ui` organisms and molecules with minimal layout flex/grid utilities. If a pattern repeats across 2+ pages, extract it into `@workspace/ui` or `packages/ui/src/styles/tokens.css`.

## 4. Headless UI & Shadcn Methodology
- Use `class-variance-authority` (`cva`) for all component variants (`default`, `primary`, `outline`, `secondary`, `ghost`, `destructive`).
- Use `@radix-ui/*` primitives for accessible Dialogs, Dropdowns, and Selects.

## 5. Loading, Empty & Error Boundaries
- **NEVER** use raw `Loading...` strings or ad-hoc skeleton divs in pages.
- Always use `<UniversalSkeleton />`, `<AdaptiveSkeleton />`, or `<SkeletonBoundary />` from `@workspace/ui`.
