# UI Architecture Rules (`UI_UX.md`)

**Status:** Strictly Enforced
**Applies to:** All frontend applications (`apps/*`) and shared packages (`packages/ui`).

## 1. Zero Hardcoded CSS & Centralized Tokens
- **NEVER** duplicate `:root` / `.dark` color variables across `apps/*/app/globals.css`. Every app imports `@import "@workspace/ui/styles/tokens.css";` as its single source of truth.
- **NEVER** hardcode hex colors, `blue-*` utility classes, or inline `style={{...}}` color/font declarations inside `page.tsx` or `layout.tsx`.
- All semantic colors (`bg-primary`, `text-primary`, `bg-surface`, `border-border`, `text-muted-foreground`) must resolve through centralized Tailwind + CSS variables.

## 2. Component Reusability & Folder Structure
- **Atoms (`packages/ui/src/components/`):** `Button`, `Input`, `Textarea`, `StatusBadge`, `SurfaceCard`.
- **Molecules (`packages/ui/src/components/`):** `MetricCard`, `PageHeader`, `DataTableShell`, `ConfirmModal`, `PlatformDrawer`, `PlatformModal`, `SkeletonBoundary`.
- **Organisms (`packages/ui/src/components/`):** `CorporateHeader`, `CorporateFooter`, `MaintenanceLockWall`, `OfflineWall`, `FeatureLock`.
- **Templates / Pages (`apps/*/app/**/page.tsx`):** Pages compose `@workspace/ui` organisms and molecules with minimal layout flex/grid utilities. If a pattern repeats across 2+ pages, extract it into `@workspace/ui`.

## 3. Headless UI & Shadcn Methodology
- Use `class-variance-authority` (`cva`) for all component variants (`default`, `primary`, `outline`, `secondary`, `ghost`, `destructive`).
- Use `@radix-ui/*` primitives for accessible Dialogs, Dropdowns, and Selects.

## 4. Loading, Empty & Error Boundaries
- **NEVER** use raw `Loading...` strings or ad-hoc skeleton divs in pages.
- Always use `<UniversalSkeleton />`, `<AdaptiveSkeleton />`, or `<SkeletonBoundary />` from `@workspace/ui`.
