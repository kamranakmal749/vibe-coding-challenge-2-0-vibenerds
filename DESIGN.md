# Maidan Desk — Design System (`DESIGN.md`)

## 1. Color Tokens

| Token | Dark Mode | Light Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-page` | `#0B111E` | `#F8FAFC` | Primary application canvas |
| `--bg-surface` | `#111827` | `#FFFFFF` | Elevated cards, modals, sidebars |
| `--bg-surface-elevated` | `#151D2B` | `#F1F5F9` | Nested panels, table headers |
| `--border-subtle` | `rgba(148, 163, 184, 0.16)` | `#CBD5E1` | Card & input borders |
| `--accent-primary` | `#00E6A6` | `#00A389` | Brand highlights, active indicators |
| `--accent-button` | `#047857` | `#047857` | Primary CTA buttons (WCAG AA white text) |
| `--status-success` | `#10B981` | `#059669` | Ready / Present / In |
| `--status-warning` | `#F59E0B` | `#D97706` | Short squad / Pending |
| `--status-danger` | `#EF4444` | `#DC2626` | Absent / Out / Destructive |
| `--status-info` | `#38BDF8` | `#0284C7` | Informational banners |

## 2. Typography

- **Display (`--font-display`):** `Space Grotesk`, sans-serif — Page headings, card titles, hero statements.
- **Body (`--font-sans`):** `Inter`, sans-serif — UI labels, forms, table cells, descriptions.
- **Monospace (`--font-mono`):** `JetBrains Mono`, monospace — Athlete IDs (`md260001`), scores, percentages, badges.

## 3. Spacing, Radii & Elevation

- **Radii:** `12px` (inputs/buttons), `16px` (cards), `24px` (modals/auth card).
- **Elevation:** Subtle `1px` crisp borders paired with `0 10px 30px -5px rgba(0, 0, 0, 0.35)` in dark mode and `0 10px 30px -5px rgba(15, 23, 42, 0.06)` in light mode.
- **Motion:** `150ms–200ms cubic-bezier(0.16, 1, 0.3, 1)` transitions; automatically disabled under `@media (prefers-reduced-motion: reduce)`.
