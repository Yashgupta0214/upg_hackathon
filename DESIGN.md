# SafeSOS design system

## Surface mode

Operate. People open the dashboard to understand local conditions and decide what to do next.

## Visual idea

Use a full-screen pale workspace with a persistent white sidebar. Keep coral for the active destination and key action, and let clear typography and generous spacing do the work. The visual reference guides layout and color only; SafeSOS keeps its own content and demo data. Keep ordinary web navigation and controls familiar. Monitoring graphics use explicitly simulated SafeSOS replay data. Cartographic linework appears only in the illustrative neighborhood artwork and map-oriented details.

## Color roles

- **Soft mist** (`--background`): the dashboard work surface, `oklch(0.965 0.008 160)`.
- **Paper** (`--card`, `--sidebar`): content and navigation surfaces, `oklch(0.995 0.003 230)`.
- **Coral** (`--primary`, `--sidebar-primary`): selected navigation and primary action, `oklch(0.57 0.19 31)`.
- **Deep ink** (`--foreground`): readable text and high-contrast structure, `oklch(0.23 0.03 250)`.
- **Leaf:** positive availability and completed verification.
- **Signal red:** critical or expired information only.
- **Slate** (`--muted-foreground`): secondary text, `oklch(0.48 0.025 250)`.

Every state also has a visible text label. Never use color by itself to communicate severity, freshness, or verification.

## Typography

Use the self-hosted Plus Jakarta Sans variable font. Use a compact 12/14/16/20/24/30 px scale with clear heading levels, tabular numerals for measurements, and balanced wrapping on headings. Do not add a display font for decoration.

## Components and density

- Use shadcn/ui primitives for buttons, cards, badges, tabs, selects, inputs, textareas, separators, and sheets.
- Compose domain components for alert records, resource status, source metadata, and trust labels.
- Use borders and surface color for separation; reserve rounded panels for distinct dashboard tasks and avoid nested card grids.
- Keep the desktop sidebar fixed to the viewport while the dashboard content scrolls; use compact horizontal navigation on small screens.
- Keep the main dashboard dense enough to scan, with generous space between separate jobs.
- Use a 12 px base radius for cards and 8/12/16/24 px spacing steps.

## Content and data

Source, last-updated time, verification state, and demo/replay state stay close to the related item. Sample incidents and measurements are labelled as simulated. The generated neighborhood artwork is illustrative and is never presented as a live map.

## Motion

Use short transitions only where they clarify a state change. Respect reduced-motion preferences and keep content visible without animation.
