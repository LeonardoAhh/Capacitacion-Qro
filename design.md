## Overview

The marketing surface follows the Ubuntu system's near-white canvas and near-black ink, with color reserved for the hero mesh gradient and illustration accents. The ViñoPlastic workspace supports the explicit light and dark palettes below; its theme changes colors only, preserving Sofia Sans, geometry, spacing, and elevation.

Typography does the heavy lifting. **Sofia Sans** is the only typeface throughout the interface, from tightly-tracked display headlines to labels and code. Buttons split into two shapes by context: the marketing CTAs are fully rounded black **pills** (`{rounded.pill}` — 100px, "Start Deploying" / "Get a Demo"), while nav and in-app controls use a tight 6px square (`{rounded.sm}`, "Sign Up" / "Log In"). The contrast between the rounded marketing pill and the square app button is itself a deliberate signal of which surface you're on.

Surfaces barely lift. Marketing cards are white (`{colors.canvas-elevated}`) on the near-white canvas, separated by a 1px hairline and, at most, a whisper-soft layered shadow. Workspace surfaces use the active theme's card and border tokens. Feature sections are built from precise grids of hairline cards, often holding thin node-graph or code-editor illustrations rendered in the same restrained palette.

**Key Characteristics:**
- Marketing uses a neutral ink ladder on a near-white canvas; workspace colors resolve from the selected light or dark palette.
- The multi-stop mesh gradient (cyan → blue → violet → magenta → amber) stays confined to the hero; login uses a local Ink Ridges illustration in the active theme's neutral palette.
- Two button shapes by context: rounded black **pills** (`{rounded.pill}`) for marketing CTAs, tight 6px squares (`{rounded.sm}`) for nav/app controls.
- Sofia Sans for all text, including lightly-tracked large headings (`{typography.heading-xl}` at -0.48px), uppercase technical eyebrows, and code.
- Hairline-bordered cards in precise grids; depth via 1px border + the soft layered `--floating-shadow`, never heavy elevation.
- The classic Vercel gradient trio (develop/preview/ship) survives as a named accent system: `{colors.gradient-develop-start}`→end, preview, ship.
- Color-block page rhythm: white hero with mesh gradient → logo strip → hairline feature-card grid → code-editor band → template cards → black-text CTA band → grey footer.

## Colors

> Source pages analyzed: the home page, the AI Gateway page, the customers page, and the pricing page. The ink/canvas/hairline trio recurs on every page; the accent blue (`{colors.link}`) surfaces on pricing, and the mesh-gradient stops live in the hero.

**ViñoPlastic application themes — Planta:** The app supports persistent light, dark, and system modes. System mode follows the device color-scheme preference, applies before hydration, and responds to device preference changes without replacing the selected mode. The default palette is **Planta**, built from the ViñoPlastic identity instead of a generic SaaS blue: a near-neutral technical-paper canvas with graphite ink in light mode and a near-neutral graphite in dark mode, never pure white or black. Tints stay at 3–8% saturation (a barely perceptible warmth in light, a slight coolness in dark): stronger tints read as yellow or blue, not as paper or graphite. The brand navy is the action color; the brand cyan is reserved for focus and text selection, the one deliberate accent. Settings › Apariencia presets and accents still apply on top of it. Typography (Sofia Sans), geometry, spacing, and elevation remain the same in both palettes. The mode is selected in Settings; only roles without Settings (evaluator) pick it from the account menu.

Dial: ENERGY 1 / RHYTHM 2 / MOTION 2. Identity motif: **extrusion**, material leaving the nozzle from left to right (see Workspace motion).

| UI token | Light | Dark |
|---|---|---|
| Background | `#f2f1f0` | `#121315` |
| Foreground | `#1c1e21` | `#e8eaec` |
| Card | `#fbfaf9` | `#1c1d1f` (one step lighter than the background) |
| Popover | `#fbfaf9` | `#18191b` |
| Primary (brand navy) | `#0b2c6b` | `#9db8f2` |
| Primary text (`--primary-text`) | `#1c4a9c` | `#a9c1ee` |
| Ring (focus, selection; brand cyan) | `#0086bb` | `#2bb7ee` |
| Secondary / accent | `#dddcd9` | `#2b2d30` |
| Muted | `#e8e7e5` | `#232527` |
| Muted foreground | `#4c4a47` | `#b5b7bc` |
| Destructive | `#a82116` | `#f79d95` |
| Border (hairline) | `#cdccc8` | `#393b3f` |
| Input (field border) | `#83817c` | `#6d7076` |
| Sidebar | Same as background | Same as background |
| Success (`--chart-1-deep`) | `#116338` | `#47ca8b` |
| Warning (dots, bars) | `#f5a623` | `#f5a623` |
| Warning deep (text) | `#8f3e0e` | `#f0a43e` |
| Info | `#0a5b8d` | `#6bbdeb` |

Contrast target, measured against the card:
- Body text, muted text, `--primary-text` and state text reach WCAG **AAA (7:1)** in both themes. Body text sits at 16:1 (light) and 14:1 (dark), not 21:1: maximum contrast also tires the eye.
- Dark mode is also checked with **APCA** (the WCAG 3 draft), because WCAG 2 overrates light text on dark: body Lc 91, muted Lc 63, state colors and blue text Lc 60 or more. Pushing state colors higher turns them pastel; they stay saturated.
- Field borders (`--input`) and the focus ring reach **3:1** (WCAG 1.4.11). The card hairline (`--border`, 1.5:1) is decorative and only separates surfaces.

Navy used as text or icon color always goes through `text-primary-text`, never `text-primary`. `--primary` stays for fills, borders and selected bars. Cyan (`--ring`) is only the focus outline and `::selection`; it never fills buttons, badges or states.

Chart and sidebar semantic colors are defined as theme tokens in `app/globals.css`. Charts use the twelve distinct hues `--chart-1` to `--chart-12` (listed in AGENTS.md §3.1; lighter in dark mode), never several grays: `--chart-1` marks approved/meets goal (pure green `#16a34a` / `#22c55e`, no blue cast, so blue stays for actions), `--chart-2` is the primary blue and `--chart-3` marks pending/partial (warning amber); failures use `--destructive`. The sidebar surface and text follow the active theme's card and foreground; its hover, selected, and border tokens remain distinct. The app keeps Sofia Sans, its current radii, spacing scale, and elevation treatments. Accent customization is not available.

### Brand & Accent
- **Ink** (`{colors.primary}` / `{colors.ink}` — #171717): the brand's defining near-black. Headings, primary CTA fill, logo, and the darkest text tier. Paired with `{colors.on-primary}` (white).
- **Vercel Blue** (`{colors.link}` — #0070f3): the link and accent blue — inline links and pricing highlights. It is also the workspace `--primary`: actions and selected states (focus rings use the neutral `--ring`, muted-foreground). Darker press tone `{colors.link-deep}` (#0761d1), pale wash `{colors.link-soft}` (#d3e5ff).
- **Navidad accent** (Apariencia, `data-light-accent` / `data-dark-accent="navidad"`): cranberry red `hsl(345 70% 38%)` light (7.4:1 with white) and `hsl(345 85% 78%)` dark, darker and pinker than `--destructive` so delete actions stay recognizable. Choosing it also shows the seasonal ornaments (`components/navidad.tsx`): snow behind main's content (never over cards; hidden with reduced motion), a line-drawn garland at the foot of the sidebar (boot, candy cane, gift, bauble, wrapped candy, ink lines with `--primary` details) and a hat on the frog. The login shows snow and garland for everyone between the dates in Catálogos › Parámetros (`.temporada-navidad`). State colors, charts, prints and the logo never change with the season.
- **Workspace tone** (`--workspace-training` violet, `--workspace-safety` safety orange, `--workspace-recruitment` teal; resolved as `--workspace-tone` / `bg-workspace` from `data-workspace` on `<html>`): tells which workspace you are in. Used only in two places: the dot before the workspace name in the sidebar switcher (and each option's icon in its menu) and the short 2px bar at the left of the active sidebar row. Never a fill, a button color, a chart series or a state signal; the chosen accent keeps actions and the active icon.
- **Violet** (`{colors.violet}` — #7928ca), **Cyan** (`{colors.cyan}` — #50e3c2), **Pink** (`{colors.pink}` — #ff0080), **Magenta** (`{colors.magenta}` — #eb367f): the chromatic accent family, used sparingly for illustration accents and as mesh-gradient stops, never as chrome fills.

### Surface
- **Canvas** (`{colors.canvas}`): the default page background; authenticated app values (Planta) are `#f2f1f0` in light mode and `#121315` in dark mode.
- **Elevated** (`{colors.canvas-elevated}` — #ffffff): pure white for cards, buttons, inputs, and code blocks lifted off the canvas.
- **Hairline-Soft Surface** (`{colors.hairline-soft}` — #f2f2f2): the faintest grey fill for subtle alternating panels and inset wells.

### Text
- **Ink** (`{colors.ink}`): primary headings and high-emphasis text, resolved through the active theme's foreground token.
- **Body** (`{colors.body}`): standard paragraph and secondary copy, resolved through the active theme's muted-foreground token.
- **Mute** (`{colors.mute}`): lower-emphasis captions and metadata, resolved through the active theme's muted-foreground token.
- **Faint** (`{colors.faint}` — #a1a1a1): the lowest tier — placeholders, disabled labels.

### Borders
- **Hairline** (`{colors.hairline}`): the 1px border on every card and divider; `#cdcdc9` in light mode and `#3a3a40` in dark mode. Form fields use the stronger `--input` border instead.

### Semantic
Workspace states use only these tokens (`app/globals.css`), never the primary blue and never ad-hoc greens or reds:
- **Destructive** (`--destructive`): open/failed/overdue, validation errors and destructive actions.
- **Warning** (`--warning` for dots and bars, `--warning-deep` for text): in progress, pending, caution.
- **Success** (`--success` = `--chart-1-deep`, green): approved, closed, meets goal, done. Same hue as `--chart-1` in charts, so a closed item reads the same in a badge and in a graph. Blue is not a positive signal.
- **Info** (`--info`): neutral notices and secondary informational states.
- Anything with no state meaning (a relaxed deadline, a category) is neutral: outline badge, optionally with a small colored dot.

### Brand Gradient
Three named two-stop gradients form the legacy Vercel gradient identity, surviving as illustration and accent washes:
- **Develop**: `{colors.gradient-develop-start}` (#007cf0) → `{colors.gradient-develop-end}` (#00dfd8) — blue to cyan.
- **Preview**: `{colors.gradient-preview-start}` (#7928ca) → `{colors.gradient-preview-end}` (#ff0080) — violet to pink.
- **Ship**: `{colors.gradient-ship-start}` (#ff4d4d) → `{colors.gradient-ship-end}` (#f9cb28) — red to amber.
These, blended together, form the hero's multi-stop mesh.

## Typography

### Font Family
The system uses **Sofia Sans** for UI, prose, labels, and code (base font, `lib/fonts.ts`); **Bricolage Grotesque** (at 88% width, so it measures like Sofia Sans) is the alternative in Settings › Appearance (loaded only when chosen), plus System. The same base font is reused by application error surfaces. Printable formats and generated PDFs use locally bundled **Inter**, which is no longer an on-screen option.

### Hierarchy

| Token | Size | Weight | Line Height | Letter Spacing | Use |
|---|---|---|---|---|---|
| `{typography.heading-xl}` | 32px | 600 | 40px | -0.48px | Login headline on larger screens, big indicator numbers |
| `{typography.heading-lg}` | 24px | 600 | 32px | -0.24px | Login headline on mobile, large titles, summary numbers |
| `{typography.heading-md}` | 20px | 600 | 28px | 0 | Page and card headings |
| `{typography.label-sm}` | 15px | 500 | 22px | 0 | Strong labels, nav emphasis |
| `{typography.eyebrow}` | 13px | 500 | 18px | 0 | Uppercase section labels |
| `{typography.body-lg}` | 16px | 400 | 24px | 0 | Only form fields on phones (iOS zooms into fields under 16px); they switch to body-md from md |
| `{typography.body-md}` | 15px | 400 | 22px | 0 | Default body, nav links, table cells |
| `{typography.body-sm}` | 13px | 400 | 18px | 0 | Captions, footnotes, metadata |
| `{typography.button-lg}` | 15px | 500 | 22px | 0 | Marketing pill button labels |
| `{typography.button-md}` | 15px | 500 | 22px | 0 | Nav / app button labels |
| `{typography.code}` | 15px | 400 | 22px | 0 | Code blocks and inline code (Sofia Sans) |

### Principles
- Sofia Sans is already compact: only headings of 24px and up get a light negative tracking (-0.01em to -0.025em, tighter as size grows); headings of 20px, labels and body sit at 0. The scale is six sizes, largest to smallest: heading-xl 32, heading-lg 24, heading-md 20, label-sm / body-md 15, eyebrow / body-sm 13, plus body-lg 16 reserved for phone form fields. There are no display sizes. Components use these tokens only — never `text-xs/sm/base/lg/xl`, arbitrary `text-[Npx]` or inline sizes — and nothing renders below 13px. Body and label sizes sit 1px above the usual 12/14/16 steps; the scale was tuned for a small x-height; with Sofia Sans the steps stay.
- Three weights on screen: 600 for headings (and the rare emphasis inside text, `font-semibold`), 500 for buttons/labels, and 400 for everything else. Never `font-bold` on screen; 700 is loaded only for the printed formats' official bold. There is no light or black weight, and no italic.
- Sofia Sans is used consistently for interface headings, body copy, labels, and code. Printable formats and PDFs use Inter.
- Planta's typographic voice is the technical drawing (`app/globals.css`): uppercase eyebrows (table headers, section labels) carry `0.06em` letter-spacing like drawing labels, while a non-uppercase eyebrow (counters, initials) stays at 0; every `Table` sets `tabular-nums` so figures line up in columns; `h1`–`h3` use `text-wrap: balance` and paragraphs `text-wrap: pretty` (no lone word on the last line); the body uses grayscale antialiasing and normal kerning. Sizes, weights and spacing keep the measured scale above.

### Font License
Sofia Sans is licensed under the SIL Open Font License and loaded through `next/font/google` (`lib/fonts.ts`) with weights 400, 500, 600 and 700 (700 for printed formats only); Next.js downloads it at build time and serves it from the app, so browsers never request Google at runtime. Keep heading weight at 600 and keep the light negative tracking only on large headings.

Inter is self-hosted for print under the SIL Open Font License (`public/fonts/Inter-OFL.txt`). Browser printing uses its variable WOFF2 file; generated PDFs embed the regular and bold TTF files.

## Layout

### Spacing System
- **Base unit**: 4px. The scale steps 4 → 8 → 12 → 16 → 24 → 32 → 40 → 64 → 96 → 128px.
- **Tokens**: `{spacing.xxs}` 4px · `{spacing.xs}` 8px · `{spacing.sm}` 12px · `{spacing.md}` 16px · `{spacing.lg}` 24px · `{spacing.xl}` 32px · `{spacing.2xl}` 40px · `{spacing.3xl}` 64px · `{spacing.4xl}` 96px · `{spacing.section}` 128px.
- **Card interiors** sit at `{spacing.lg}`–`{spacing.xl}` (24–32px); **section bands** run `{spacing.4xl}`–`{spacing.section}` (96–128px) of vertical rhythm.
- **Spacing in the workspace**: between page sections, `{spacing.lg}` (24px), `{spacing.md}` (16px) in compact density. `Dashboard` sets it (`space-y-6 dense:space-y-4`) and `SectionNavLayout` too (`gap-6 dense:gap-4`). Inside one page, the toolbar, cards and tables are 16px apart (`space-y-4` on the page root), and a page's loading skeleton uses the same gap so nothing jumps when it loads. No loose `mt-*`/`mb-*` between page blocks; inner margins belong only inside a card or a modal, where form sections may use 24px.
- **Button padding** is horizontal-only — marketing pills run `0px 14px`, nav buttons `0px 6px` — with height set by line-height rather than vertical padding.

### Grid & Container
- Centered max-width container (~1200px) with comfortable gutters; the hero and CTA bands center their content.
- **Authenticated workspace** (`{layout.workspace-max}` — 1536px): shared maximum width for the application header and main content. It gives data grids and three-column layouts more room without returning to a full-bleed canvas.
- **Space between header and content** (`--workspace-content-padding-y`, also at the bottom): equal to the container's side gutter, 16px on phones, 24px from 640px, 32px from 1024px. Compact density (chosen in Apariencia, or automatic on screens 900px tall or less) uses 28px from 1024px, still more than the 16px between its sections.
- **Evaluation pending summary** (`{layout.evaluation-summary-max}` — 960px): centered within the authenticated workspace; the search and evaluation form keep the workspace width.
- **Workspace gutters** (`{layout.workspace-gutter}`): 16px on mobile, 24px from tablet, and 32px from laptop upward. Header and main content must use the same gutter values and centered grid.
- **One surface:** sidebar, header and main all use the theme background (`{colors.canvas}`); no dot-grid pattern. White cards (`bg-card`) inside main and the active sidebar item are the raised surfaces over that canvas.
- **Persistent frame**: sidebar, header and main live in `WorkspaceShell` (`components/workspace-shell.tsx`), the layout of the `app/(workspace)` route group, so Next keeps them mounted between pages (sidebar state, scroll and loaded data survive navigation). Each page only renders `<Dashboard content headerTitle headerParents fullWidth fillHeight />`, which tells the frame its title, breadcrumb parents, width and height before paint and wraps the page content in the page transition. New workspace pages go inside `app/(workspace)`.
- **Workspace frame** (`{components.workspace-frame}`): login keeps one elevated-canvas panel (`{colors.canvas-elevated}`) with a 1px hairline and 12px radius. The authenticated workspace fills the whole window on `bg-background`: the sidebar (`--workspace-sidebar-width`, 14rem) sits on the left, the 48px header runs across the top, and `.workspace-stage` wraps `<main>` as the Planta **work tray**, sunk into the machine panel formed by sidebar and header (the tactile rule: what you work on sinks in, what you press stands out): `--workspace-tray` fill, one tone darker than `--background` (computed with `color-mix` from the theme background, so it follows every Apariencia preset; in dark mode it goes toward black, because sunken reads darker there), card radius (`--radius-card`), 1px hairline `--border`, a soft inner shadow (`--workspace-tray-shadow`) and `--workspace-stage-gap` (12px) right/bottom margin, plus left margin when the sidebar is collapsed. Cards rise on it with their `--floating-shadow`. On phones the tray is the page fill under the sticky header. Body and muted text stay AAA on the tray; `--primary-text` directly on it is 6.9:1 (AA), so sidebar and header drop their dividing borders. Main owns vertical scrolling while header and sidebar stay fixed. Header and page content share the 96rem container (or full width when opted in). On mobile the document scrolls, the header stays sticky with its bottom hairline, and the sidebar opens as a drawer from the left. The floating frame (`data-framed="true"`) is kept in globals.css but is not in use.
- **Workspace motion** (always off with reduced motion): extrusion, the Planta motion signature: each page's content slides in 12px from the left and fades in (`page-enter`, 320ms) while the previous page fades out on top of it (`ViewTransition` in `Dashboard`, `pagina-sale` 150ms): a crossfade where header and sidebar stay still (the header has `viewTransitionName` and sits above the outgoing content); its `Card`s are extruded in a short cascade by sibling position: a left-to-right wipe (`card-enter`, `clip-path` with a negative inset so the shadow is not cut, 360ms, 60–250ms delay) that never moves the layout. Clickable cards (`Card interactive`, or any `Card` with `onClick`) and clickable rows (`TableRow` with `onClick`) lift on hover with `--floating-shadow-hover` (cards also move up 1px; rows take the card fill). The sidebar opens and closes by sliding its width without bounce (`--motion-ease-out`, `--motion-layout-duration` 280ms); its contents fade out first when closing and fade in once there is room when opening. Header and main take their final width at once and slide together with the sidebar edge (clipped, never reflowed frame by frame).
- **Brand splash** (`components/brand-splash.tsx`, styles `.brand-splash*` in `app/globals.css`): the first thing seen before login, on any device. A fixed layer over `/login` at `--z-transicion` on the same `WorkspaceBackdrop` as the access screens, with the ViñoPlastic logo centered (up to 240px on phone, 288px from `sm`, 320px from `lg`). The logo builds itself in ~1.5s: the hopper (the V) drops with `--motion-ease-spring`, the screw blades follow 32ms apart, the red barrel draws its outline, the nozzle slides in and IÑO / PLASTIC rise with `--motion-ease-out`. Once built it holds 500ms, then fades out into the login (`APP_TRANSITION_EXIT_MS`, `APP_TRANSITION_EASE`). It plays once per browser session (`sessionStorage`, marked only after it leaves so the service worker reload on a first visit does not cut it short; a bootstrap script in `app/layout.tsx` hides it before hydration so a reload shows no flash) and not again when signing out. A tap or any key skips it. Reduced motion (system or Settings) shows the finished logo still for 900ms. The logo is the only place the brand colors appear (`--brand-logo-navy` #0B2C6B, `--brand-logo-cyan` #00AEEF, `--brand-logo-red` #E31E24); in dark mode navy becomes #A9C1EE so it reads on the dark card. With Planta, the navy is also the workspace `--primary` and the cyan its focus ring (see Colors); the logo red never goes into the chrome, buttons or states.
- **Background**: solid theme canvas (`--background`) in the workspace stage (`.workspace-stage` / `.workspace-main`). Screens outside the workspace (`WorkspaceBackdrop`: login, brand splash, loading, workspace switch, sign out, maintenance, errors and public guide) carry the Planta **drawing sheet**, the only background motif: a 1px `--border` frame inset 12px (24px from `sm`), a ruler of fine ticks every 2rem along its top and left edges, and a small title block at the bottom right with "VIÑOPLASTIC" as an uppercase eyebrow. It is static, decorative (`aria-hidden`, no pointer events) and on phones only the frame remains. No dot grids, other patterns, colored washes, or animated backgrounds.
- **Workspace header** (`components/header.tsx`, 48px): left, the sidebar toggle (desktop) or menu button (mobile), then the **breadcrumb**: parent levels as muted links separated by a middle dot, and the current page as the `h1`: every level in `label-sm` (same size and weight), parents muted and the current level foreground, so only color tells them apart, separated by lucide's `Dot` (16px box, muted at 60%, `aria-hidden`, from `md`; phones show the ← instead). Desktop controls share one height, `--control-height-sm` (36px, 34 compact): the `icon-sm` Button size (sidebar toggle, quick actions, notices; 16px icons, 44px touch area) and the search field, with 4px gaps and a 16px-tall divider. Subpages declare their parents through `Dashboard headerParents` (e.g. Plantilla / Puestos / Cursos del puesto); a parent with `back` returns with history to keep search, filters and scroll. Levels inside a page join the breadcrumb through `useHeaderTrail` (`components/ui/header-trail.tsx`): `SectionNavLayout` adds the active section (Plantilla / Puestos) and an in-page detail adds itself with a `volver` that turns the previous level into a button (Plantilla / Cursos / course name, where Cursos returns to the list). Such views drop their own back arrow and title, keeping only an `sr-only` heading. On mobile only a ← to the nearest parent and the current page fit. Right, two groups split by a 20px vertical hairline: page tools (the page's `HeaderSearch`, shown on desktop as a visible 16rem field "Buscar… Ctrl K" in `--control-height-sm` on `bg-background` with hairline `border-border` so it blends with the header surface and turns into the real input of the same width on click or shortcut, and as a magnifier on mobile; the hairline hides when the page has none) and global tools (quick actions, notices). Every icon button has a tooltip; shortcuts show in it with `Kbd` (`components/ui/kbd.tsx`, "Ctrl" or "⌘" by platform): Ctrl/⌘ B hides the sidebar, Ctrl/⌘ K opens the page search (or focuses it), and N opens quick actions when no field has focus and no dialog or menu is open.
- **Workspace sidebar**: desktop and mobile navigation share one tree in the fixed order of `lib/navigation.ts`: loose routes first (Inicio, Kanban), then collapsible groups (Desempeño, Capacitación, Motivacional) with an uppercase eyebrow heading and a chevron; routes inside each group are sorted alphabetically. Every route has a unique icon; no dividers. Groups work as an accordion so the sidebar never scrolls: only one is open at a time, the active route's group opens on arrival and closes the previous one, opening another group by hand closes the open one (even the active route's), clicking the open group closes it, and the open group is remembered in this browser (`useOpenNavGroup`). A group with no routes visible to the role is hidden. Rows have a 44px minimum hit area; the current route uses the card surface, a visible border and the light-button key edge (`--sidebar-active-shadow`: a barely marked bottom edge like `ui-raised-soft`; in dark mode a faint top highlight and a dark bottom line), with its icon in `--sidebar-primary` (brand navy). On desktop the sidebar hides completely; the show/hide control is an icon button in the header, before the page title, and the preference persists across routes. Views without a desktop header (evaluator) always show the sidebar, and their main uses the same sunk tray as every other view (border, card radius, tray fill and shadow), with the stage gap on top too because no header sits above it. The sidebar top shows the workspace name and “ViñoPlastic”. The mobile drawer retains its brand and always remains expanded. Use 6px radius for sidebar links and controls, never full/pill radius. On desktop, the sidebar stays viewport-bound while the workspace main region owns vertical scrolling, keeping the frame border visible. The sidebar foot is the **machine nameplate** (`PlacaMaquina`, `components/sidebar.tsx`, `.placa-maquina`): instead of a top divider, Ajustes and Cerrar sesión sit inside a 1px `--sidebar-border` frame with the sidebar-control radius and a 3px rivet in each corner (`muted-foreground` at 45%), with no text of its own. It is the panel-of-the-machine counterpart of the drawing sheet's title block; no other plates or rivets anywhere.
- **Workspace header**: 48px high and shares the content grid and gutter tokens; its desktop sticky inset is defined by the workspace tokens. The page title stays on the left; the account control stays on the right. Menu controls have a 44px minimum hit area and use the same neutral focus treatment as the sidebar.
- **Modal and menu motion** (`app/globals.css`; the project has no Tailwind animation plugin, so `animate-in`/`fade-in-*`/`zoom-in-*`/`slide-in-*` classes do nothing and must not be used): the modal scrim (`.ui-scrim`) fades in over `--motion-base-duration` and out over `--motion-fast-duration`. A centered `Dialog` is a bottom sheet on phones and rises (`hoja-sube`); from `sm` it appears with a slight zoom (`modal-in`, 0.98 → 1). `placement="bottom"` keeps rising on every screen. `placement="full"` covers the whole screen with no frame or motion (the maintenance preview); use it instead of building a dialog by hand. Dropdown menus, `Select` lists, popovers, tooltips and the phone header search carry `.ui-pop`: they fade and come 6px from their trigger's side (`data-side`), from Radix's transform origin, in `--motion-menu-duration`, and leave faster. Reduced motion turns all of them off.
- **Floating notices**: toasts (`components/ui/toast/`) stack at the top center on every screen, sized to their text up to `--notice-width` (full width on phones), with the card radius (`--notice-radius` = `--radius-card`) and `--floating-shadow`. Their edge inset respects mobile safe areas. Timings come from the motion tokens (`lib/motion.ts` and `--motion-*`). A new app version shows as `SidebarUpdateCard` above Novedades on desktop with the sidebar open (it rises 1rem from Novedades, `MOTION.base`, and cannot be dismissed); on phones or with the sidebar hidden it shows as the "Nueva versión disponible" toast instead.
- Feature sections use 2-up, 3-up, and 4-up hairline-card grids that collapse toward 1-up on narrow widths.
- The pricing page uses a multi-column tier grid; the customers page a logo / case-study grid.

### Whitespace Philosophy
Whitespace is structural. The near-white canvas and generous section padding do the separating work; cards are grouped by thin hairlines rather than heavy backgrounds. The page breathes — large vertical gaps between bands, tight internal rhythm inside cards.

### Responsive Strategy

#### Breakpoints
| Name | Width | Key Changes |
|---|---|---|
| Mobile | ≤ 640px | Single-column stacks; nav → menu trigger; hero type scales down; pill CTAs go full-width |
| Tablet | 768px | 2-up card grids; condensed nav |
| Laptop | 1024px | 3–4-up grids; full nav row |
| Desktop | 1200px+ | Centered max-width container, full multi-column grids |

#### Touch Targets
Marketing pill CTAs (`{components.button-primary}`) and nav buttons clear the 44px WCAG-AAA target via line-height-driven height. Functional icon buttons keep a 44px hit area and 6px radius.

#### Collapsing Strategy
On desktop the workspace sidebar hides completely (no icon rail) and remains expanded inside the mobile drawer. The marketing nav row collapses behind a menu trigger; multi-column hairline-card grids reflow to a single column; code-editor and node-graph illustrations scale or scroll rather than shrink illegibly; the pricing tier grid stacks vertically.

#### Image Behavior
The hero mesh gradient is a CSS/SVG composition that scales fluidly. Feature illustrations (node graphs, code editors) are vector/HTML, ink-on-white, scaling crisply. Customer logos sit in a greyscale strip. No heavy raster photography.

## Elevation & Depth

| Level | Treatment | Use |
|---|---|---|
| 0 — Flat | 1px hairline (`{colors.hairline}`), no shadow | Inputs, dividers, toolbars, control bars, empty-state placeholders, the canvas |
| 2 — Floating | `--floating-shadow` (`0 2px 2px` 4% + `0 8px 16px -4px` 6% black) + hairline | Content cards (`Card`), menus, modals, tooltips |

Depth is deliberately minimal: two levels only. Controls stay flat on a 1px hairline; content cards and floating surfaces share one finely-layered, very-low-alpha shadow stack (`--floating-shadow`), never a single heavy drop. Dark mode redefines the stack, because a 4–6% black shadow is invisible on a near-black background: a 1px inner top highlight (white at 5%) plus a black shadow at 40–55% (`--floating-shadow-hover` at 45–65%), and the card sits one lightness step above the background, since in dark themes "higher" reads as "lighter".

### Decorative Depth
The hero **mesh gradient** is a soft multi-stop bloom of the brand accent colors against the white canvas. Login uses Ink Ridges as a local background; its paper and ink follow the active theme. Feature illustrations (ink node-graphs, code editors) add a sense of product depth without color. No glows, no heavy gradients elsewhere.

## Shapes

### Border Radius Scale

| Token | Value | Use |
|---|---|---|
| `{rounded.none}` | 0px | Full-bleed bands, dividers |
| `{rounded.xs}` | 4px | Marks of 16px or less only (`rounded-sm`): legend dots and swatches, progress bars, checkboxes, count badges, the typing cursor. Anything clickable or with text (links, chips, inline code, menu options) takes `{rounded.sm}` |
| `{rounded.sm}` | 6px | Nav / app buttons, inputs | (`rounded-md`) and clickable text, chips and inline code |
| `{rounded.md}` | 10px | Cards, panels and code blocks (`rounded-xl`, `--radius-xl` and `--radius-card` in globals.css; Planta tightens the 12px default for a machined look) |
| `{rounded.lg}` | 16px | Pricing cards, larger panels |
| `{rounded.pill-category}` | 64px | Category-tab pills (AI Apps / Web Apps) |
| `{rounded.pill}` | 100px | Marketing CTA pills |
| `{rounded.full}` | 9999px | Circular avatars only |

The radius language is bimodal: tight 6px squares for functional chrome, full pills for marketing CTAs and category tabs, with 12–16px on content cards in between. Do not use full/pill radius for app buttons, badges, or navigation; circular avatars are the only exception.

### Geometry
Cards are rectangles at 12–16px radius; marketing buttons and category tabs are full pills; functional icon buttons use 6px radius; only avatars are circular. Illustrations are line-weight vector graphics in ink on white.

## Components

> No hover states are documented. Each spec covers Default and (where extracted) pressed/active states. Variants live as separate `components:` entries.

### Navigation

**`nav-bar`** — top navigation
- Background `{colors.canvas}`, bottom hairline `{colors.hairline}`, text `{colors.body}`, type `{typography.body-md}`, padding `{spacing.sm} {spacing.lg}`. Holds the black wordmark, ghost nav links, and the Sign Up / Log In buttons at right.

**`nav-link`** — individual nav item
- Body-grey text `{colors.body}`, type `{typography.body-md}`, 6px radius `{rounded.sm}`, padding `{spacing.xs} {spacing.sm}`. Transparent until interacted.

**Sidebar pending counts** — a sidebar row may end with how much work waits there (`useConteosBarra`, `components/sidebar-nav.tsx`): Candidatos, interviews today; Vacaciones y permisos, requests to approve (dev); Safe Walk, overdue findings. Plain `label-sm` tabular figure in `muted-foreground` (`text-destructive` only when overdue), no pill or dot, hidden at zero, with the meaning in a `Pista` and for screen readers. Counted with `head: true` queries (no rows downloaded) on navigation, on returning to the tab and when an absence changes; never polled.

### Buttons

**`button-primary`** — the black marketing pill ("Start Deploying", "Deploy")
- Background `{colors.primary}`, text `{colors.on-primary}`, type `{typography.button-lg}`, fully rounded `{rounded.pill}` (100px), padding `0px 14px`.

**`button-secondary`** — the white marketing pill ("Get a Demo")
- Background `{colors.canvas-elevated}`, text `{colors.ink}`, type `{typography.button-lg}`, rounded `{rounded.pill}`, padding `0px 14px`. Same pill shape as primary, inverted fill.

**`button-primary-sm`** — the compact black nav CTA ("Sign Up")
- Background `{colors.primary}`, text `{colors.on-primary}`, type `{typography.button-md}`, tight square `{rounded.sm}` (6px), padding `0px 6px`.

**`button-ghost-sm`** — the white nav/app button ("Log In", "Ask AI")
- Background `{colors.canvas-elevated}`, text `{colors.ink}`, 1px hairline `{colors.hairline}`, type `{typography.button-md}`, rounded `{rounded.sm}`, padding `0px 6px`.

**`button-category-pill`** — the category-tab pill ("AI Apps", "Web Apps", "Ecommerce")
- Background `{colors.canvas-elevated}`, text `{colors.ink}`, type `{typography.button-md}`, rounded `{rounded.pill-category}` (64px), padding `0px 16px`.

**`button-icon`** — functional icon control
- Background `{colors.canvas-elevated}`, text `{colors.ink}`, 1px hairline `{colors.hairline}`, type `{typography.body-lg}`, rounded `{rounded.sm}`, no padding. Circular avatar is the only use of `{rounded.full}`.

**Planta tactility (`app/globals.css`):** what you press stands out, what you type sinks in. Solid buttons (`default`, `destructive`) carry `ui-raised`, the edge of a machine key: a thin white highlight on top, a dark line at the bottom and a 1px drop shadow. Light buttons (`outline`, `secondary`) carry `ui-raised-soft`, a barely marked bottom edge; outline darkens its border to `--input` on hover. Pressing any of them drops it 1px and swaps the edge for a short inner shadow (`ghost` takes the `secondary` fill instead). Colors, shadows and the press animate in `--motion-fast-duration`; with reduced motion nothing moves. Fields are the counterpart (see Inputs & Forms).

**Workspace toolbar sizing (`size="sm"` / `--control-height-sm`)**
- Page toolbars, inline action rows, and floating detail bars standardize on `36px` visual height (`34px` in dense mode) via `Button size="sm"`, `SelectTrigger size="sm"`, and `w-(--control-height-sm) px-0` for icon-only toolbar controls. Visual compaction always pairs with `relative touch-target` so interactive hit areas stay at least `44×44px`.

### Inputs & Forms

**`text-input`** — default form field
- Background `bg-card` (`{colors.canvas-elevated}`), ink text `text-foreground`, 1px field border `border-input` (3:1 against the card, as WCAG 1.4.11 asks so people can see where to type; hover darkens it to `muted-foreground`), type `{typography.body-md}`, rounded `{rounded.sm}` (`6px`), padding `{spacing.xs} {spacing.sm}`. `Input`, `Textarea`, `SelectTrigger` (and `MultiSelect`, which shares its classes), and `WeekStripCalendar` share this exact chrome. Cards, badges, buttons and filter tokens keep the lighter hairline.
- Loading and empty: `Skeleton` (`components/ui/skeleton.tsx`) is a relative tint (`bg-foreground/7`), so it shows the same on a card and on the main tray, crossed left to right by a soft shine (`skeleton-sweep`, extrusion, `calc(--motion-layout-duration × 5)`; static with reduced motion); never `animate-pulse` on a flat `bg-muted`, which disappears on the tray. Every "no records" place is `EmptyState` (`components/ui/empty-state.tsx`): an empty slot with a dashed `--border` and card radius, 48px vertical padding, centered; with `title`, an optional 24px icon, the title in `label-sm` and the description in `body-sm` muted; without a title, the text alone in `body-md` muted; optional `action` below; `size="sm"` is a one-line version for indicators with no records in the period. Views never rebuild the dashed box (no local `EMPTY`/`EmptyState`/`PanelEmpty` copies). When a list has nothing yet (not when a search or filter finds nothing), `ilustracion` replaces the icon with a plant line drawing (`components/ui/ilustraciones.tsx`: camión, credencial, carpeta, casco, calendario, libro; 64×48): the garland's language, ink stroke in `muted-foreground` at 1.4, one detail in `--primary`, light fills in `--card`. No other illustration style, and none in `size="sm"`.
- Dates: typed dates use `DateTextInput` (`components/ui/date-text-input.tsx`), the field `Input` with a DD/MM/AAAA mask, numeric keypad and tabular figures; no native `type="date"` anywhere. `MonthCalendar` (`components/ui/month-calendar.tsx`) is a card-radius grid whose 1px lines come from the grid background (`gap-px` on `bg-border`), so every cell and the weekday header row are opaque (`bg-card`, `bg-muted`, never a translucent tint that would show the lines through); its toolbar keeps one control height (`Hoy` is `size="sm"`, the month arrows `icon-sm`); today is a navy-filled number and the selected day an inset 2px `--primary` ring. `WeekStripCalendar` is an engraved field container (`ui-field`) with `Button` `icon-sm` arrows and the selected day filled with `--primary`. Their color changes use `--motion-fast-duration`.
- Checkbox, radio and switch (`components/ui/checkbox.tsx`, `radio-group.tsx`, `switch.tsx`) follow the field rules: unchecked they are engraved fields (`ui-field`, `border-input` at 3:1, `bg-card`, hover `border-muted-foreground`), never a navy border; checked, the checkbox fills with `--primary` and shows a 14px check (stroke 2.5) inside its 16px box, and the radio turns its border navy with an 8px `text-primary-text` dot. The switch track is the engraved slot (`--input` off, `--primary` on) and its thumb rises on the card surface with `--control-thumb-shadow`, sliding in `--motion-fast-duration` with the app ease. Colors animate in `--motion-fast-duration`. Circles here (radio, switch) are inherent to the control, like avatars.
- Planta engraving (`ui-field`): `Input`, `Textarea` and `SelectTrigger`/`MultiSelect` sink into the surface with a short inner shadow (foreground at 7% in light, black at 40% in dark), the counterpart of the raised buttons. On focus, or while a select is open, the single app focus outline (2px brand cyan, `--ring`, `outline-offset: -1px`) sits on top of the border and replaces it: one crisp line, never a border plus a second outline with a gap. 1.5px is not used: it falls between pixels and renders blurry; the select no longer changes its fill when open.
- When inputs sit inside page toolbars or horizontal capture rows on desktop (`md+`), align height to `md:h-(--control-height-sm)` (`36px`) while keeping `44px` (`--control-height`) on mobile touch screens.
- Person names (`PersonNameInput`) are typed and stored in uppercase, letters only: the input converts as you type and saving uppercases again, so stored names stay consistent with the rest of Plantilla.
- `Select` lists have no scroll arrows (Radix's arrows scrolled on mouse hover). Long lists scroll with wheel, touch or keyboard and show the same thin scrollbar as the rest of the app (the global pill in globals.css, max height 24rem).
- Options that come from the database (organization catalogs) show the trigger's loading state while they arrive: `SelectTrigger loading` (and `MultiSelect loading`) swaps the chevron for the `Spinner` and does not open, so nothing can be picked or cleared before the options arrive.

**`choice-toggle`** — single-choice buttons inside forms (Yes/No, severity levels)
- One button per option in an equal-width row, separated by `{spacing.xs}`. Background `{colors.canvas-elevated}`, 1px hairline `{colors.hairline}`, rounded `{rounded.sm}`, control height, type `{typography.body-md}` at regular weight. Selected: border and text in the theme `--primary`, still no fill, weight 500. Hover: the grey `--accent` fill of outline buttons on both options; the selected one keeps its primary border and text. Exposes `aria-pressed` and stays inside a labelled group. Do not use radio circles or a grey track for these choices. Reserve `ChoiceToggle` strictly for form fields, never for view or section tabs.

**`multi-select`**: choose several options in a form field or toolbar (`components/ui/multi-select.tsx`)
- Same trigger as `Select` (shared `selectTriggerClasses` with `variant` and `size` parity: height, hairline, invalid border, chevron) and the same floating menu surface (`max-h-[min(24rem,...)]`, `sideOffset={6}`, `ui-floating-surface`); options are `DropdownMenuCheckboxItem` rows laid out like `DropdownMenuRadioItem`: label on the left and a plain `size-4` ✓ on the right of each checked option (no box), `font-medium` when checked and the menu stays open while marking. The trigger shows the first chosen value truncated plus an opaque `+N` counter when more than one is selected (full comma-separated list on `title`), placeholder when empty, and an empty state if `options` is empty. Use it for form fields with more than one value (e.g. a finding's departments and responsables); keep `Select` for single values and `ChoiceToggle` for 2–4 short exclusive options.

**`combobox`**: pick one value from a long or searched list (`components/ui/combobox.tsx`)
- Same trigger as `Select` (`selectTriggerClasses`, `ChevronsUpDown`, placeholder in `muted-foreground`, invalid border). It opens a `Popover` as wide as the trigger (at least 18rem) with a `SearchInput size="sm"` focused on top, and a listbox of options (`min-h-(--control-height)`, active row `bg-muted`, ✓ on the chosen one, optional grey second line). Arrow keys move, Enter picks, and picking closes and clears the search.
- Two modes. Local (default): filters `options` by label without accents and shows at most `maxVisible` (50), with a "Escribe para buscar entre N" hint. Server: pass `onQueryChange` and give back the found options with `loading` (skeleton rows) and `error`; `idleLabel` shows while the search is empty. `normalizeQuery`, `inputMode` and `maxLength` cover number searches.
- Use it for course and employee pickers (Auditoría, Formato IT, Cargar cursos, Salud ocupacional). Use `modal` inside a dialog, and `onAfterSelect` to send focus to the next field. Keep `Select` for short fixed lists. The inline autocomplete in Desempeño search stays a `SearchInput` with suggestions, because the field is the search itself.

**`dropdown-menu`**: action and option popovers (`components/ui/dropdown-menu.tsx`)
- Compact desktop density (`md:min-h-8` = `32px`, `text-body-sm` `13px`, `px-2.5 py-1.5`, `min-w-[10rem]`, `p-1`) while preserving mobile touch targets (`min-h-(--menu-item-height)` `44px`, `text-body-md`).
- Hierarchy: group labels in `text-eyebrow uppercase text-muted-foreground`; action items (`DropdownMenuItem`, `DropdownMenuSubTrigger`) in `font-medium text-foreground` (`destructive` in `text-destructive`) without leading action icons (`[&>svg:first-child]:hidden`, preserving trailing submenu chevrons or indicators); selectable rows (`DropdownMenuCheckboxItem`, `DropdownMenuRadioItem`) in `font-normal` turning `font-medium` when checked (with `--primary-text` check on radio items).

**`filter-token-bar`**: unified filters in page toolbars (`components/ui/filter-token-bar.tsx`)
- One shared token filter bar across both workspaces replaces standalone selects and grouped `Filtros` dropdowns.
- Planta details on filters and tabs: each filter token is a light button, so the whole segmented token carries `ui-raised-soft` (the key edge) and drops 1px when pressed; "Agregar filtro" is an empty slot (dashed `--border`, no fill, `--input` border on hover), never a translucent fill. The token that was just edited flashes for two layout beats (`fb-flash`, `calc(--motion-layout-duration × 2)`). Tab panels and wizard steps (`tabs-content-enter`, `step-enter`) enter with a short extrusion from the left (6px + fade, `--motion-base-duration`), like pages; the active tab underline (2px `--primary`) slides in `--motion-layout-duration`.
- On phones (below `md`, 48rem) the same `FilterBar` renders as one short button instead of tokens: filter icon and "Filtros", plus a primary count badge for optional filters (the chosen values show in the sheet and in its `aria-label`). It opens the bottom sheet (`ResponsiveShell` xs) with one row per field: chips when it has up to 6 options (selected chip: primary fill and ✓), a one-line `Select` (or `MultiSelect`) when it has more, so the sheet never scrolls for long lists like weeks; read-only values as text, "Limpiar" for optional filters and "Listo". Changes apply on tap. The switch is pure CSS (`max-md:hidden` / `md:hidden`), so there is no flash on load.
- Mandatory context selectors (Month, Year, Department, Period) render as `locked` tokens (`[Icon Field | Value]`) with `hideAdd` when no optional filters exist.
- Optional filters add tokens through the dashed `+ Filtrar` button (`h-(--control-height-sm)`), support operators (`es`, `no es`, `es cualquiera de`), hold incomplete selections in internal draft state without emitting empty filters, and show a ghost `Limpiar` button only while filters are active.
- A token never overflows its container (`max-w-full`): only the value segment shrinks and truncates with …; the field, operator and × keep their width. This keeps tokens usable in narrow side cards like Cumplimiento.
- Popovers anchor flush-left to the token (`[data-fb-token]`), show a clean option list without an embedded search box, and set `data-side="bottom"` or `"top"`.
- Search does not live in the toolbar: it goes in the header magnifier (`HeaderSearch`).
- Toolbar order: filters (and selection controls) on the left, after any view tabs; actions on the right with `ml-auto`, the primary action last (rightmost), secondary ones (Imprimir, outline) before it. Never a primary button on the left or filters grouped with the actions. Exception: `/inicio` panel bands keep the indicator title on the left and their filters on the right, next to the expand button.

**`tabs`**: canonical navigation and view switcher (`components/ui/tabs.tsx`)
- Both workspaces share one tab style: clean underline tabs with a `2px` `--primary` active bottom bar, `text-label-sm`, transparent background, and optional `size-4` leading icon (`gap-1.5`). Do not build boxed, pill, or button-group tab bars.

### Badges

**`badge`**: status and metadata labels (`components/ui/badge.tsx`)
- One anatomy, set by the primitive: 6px radius (`rounded-md`), 1px hairline, card fill, `text-body-sm`, weight 500. `size="sm"` in tables and lists, default size in headers and toolbars. Do not override height, weight, gap, icon size or color through `className`; layout classes only (`shrink-0`, `whitespace-nowrap`, `max-w-full`, `tabular-nums`).
- State badges (`destructive`, `warning`, `success`, `info`) always carry icon + text, so the state never depends on color alone. The primitive adds a default icon per variant (`BadgeAlert`, `Clock3`, `BadgeCheck`, `Info`); pass `icon` only to replace it with a more specific one (e.g. `Hourglass` for deadlines). Icons are passed through `icon`, never as children, and render `aria-hidden` at `size-3` (sm) or `size-3.5`. Success or "correct" always uses `BadgeCheck`, in badges, met criteria, confirmations (Guardado, Copiado) and close/approve actions; the plain `Check` only marks a selection (checkboxes, chosen option, menus). Errors, warnings and anything not met (failed, reprobado, missing criteria, error states, alerts) always use `BadgeAlert`, with the color telling error (destructive) from warning (warning-deep). Icons that name a thing rather than a state (the Incumplimiento section shield, a blocked Kanban card) keep their own icon.
- Data badges (`outline`, `secondary`, `default`: department, shift, area, counts) have no icon unless it adds meaning the text lacks (people icon on a count, paperclip on evidence).
- Badges never wrap and are never truncated. In fixed-layout tables, size the badge column for its longest label (icon + text + badge padding + cell padding) and take the width from columns with slack, such as the name column; truncate names or departments, never a badge.
- Opaque, never translucent: every variant is `bg-card` with the `border-border` hairline; the state color lives only in the text and icon (`destructive`, `warning` → `--warning-deep`, `success`, `info`, `default` → `--primary-text`, `outline` → foreground). `secondary` is the grey fill. No `/10` tints: they turn pastel in light mode and change with the surface below. Badges are static labels, no hover.
- Pick the variant; do not hand-copy color classes onto a `Badge`.
- `default` (primary text) is not a status: never use it for states. Primary blue stays for actions and selected states.
- Categories (e.g. accident care type) are `outline` badges with a `size-1.5` `--chart-*` dot; the hue lives in the dot, not the fill.
- Seguridad e Higiene findings: status `Abierto` destructive, `En seguimiento` warning, `Cerrado` success; deadline `Corrección Inmediata` destructive, `1 semana` warning, `15 días` outline; `Vencido` replaces the deadline as the only solid destructive fill; the card fill keeps badges readable over photos.

### Tinted surfaces

- No translucent color fills anywhere in the workspace (`bg-primary/10`, `bg-success/10`, `bg-chart-*/15`…): they turn pastel in light mode. Icon tiles, step numbers, notes, selected cards and marked calendar days use `bg-card` (or a solid token) and carry the color in a solid border, icon or text.
- Destructive menu items use `DropdownMenuItem destructive` (red text, normal grey hover); destructive icon buttons keep the ghost hover and only turn the text red. No pink hover tints.
- Exceptions: modal scrims and darker hover shades of solid fills (`bg-primary/90`). Neutral grey translucency (`bg-muted/50`) is still pending review.

### Line charts read directly
`SeriesLineChart` (`components/ui/line-chart.tsx`) labels on the plot instead of in a legend: the goal is a dashed `referenceLine` with its own label ("Meta 2"), the latest point carries a halo (`tip`) and its value, and the band header names the series. A period still running (this month, this year) draws its last stretch dashed (`parcialDesde` on the series, from the point before it), so a drop caused by days that have not happened yet never reads as a real fall. Used in Motivos de baja, Accidentes, Por año de ingreso and Cursos impartidos.

### Table columns and the last opened row
In `table-fixed` tables only the columns that hold names (person, position) stretch; dates, stages, people's short names and areas get a width sized to their longest usual value (e.g. Área `w-52`), so a short column never takes half the table. When a row opens a detail, dialog or in-page view, the view remembers it (`useRecordado`, `lib/reclutamiento/memoria.ts`) and marks it with `data-state="selected"` (`bg-muted`, already in `TableRow`) until another row is opened, so coming back shows where you were. No sticky headers: tables paginate to the rows that fit (`useFilasQueCaben`), so nothing scrolls under them.

### Summary figures
`SummaryStrip` is the one place for headline numbers: `heading-xl`, tabular figures, label above and a one-line detail below. A value only takes a state color when it is measured against a goal (`text-success` meets it, `text-warning-deep` does not). When the previous period is already loaded, `cambio` puts the difference beside the value: a small arrow and the amount in `label-sm`, green when the change is good and amber when it is not (better can be down, as with absenteeism), plus a screen-reader phrase ("más que el mes anterior"). No change, or no previous data, shows nothing; no sparklines or percentages invented to fill the space.

### Changed data
Screens show the last read data and refresh in the background. When a value already on screen changes (a `SummaryStrip` cell, or a `TableRow` given `marca`, the row's fields joined), it gets a short `--info` tint at 18% that fades out over 1.4s (`components/ui/resalte-cambio.ts`, `.dato-cambio-a/b`). First load and pagination never tint; reduced motion turns it off. It is the only background animation on data: no counters rolling, no pulsing.

### Alerts

**`alert`**: inline notices and errors (`components/ui/alert.tsx`)
- Opaque `bg-card`, like badges: no `/10` tints. `destructive` puts the state in a solid `--destructive` border, text and icon; `warning` uses a solid `--warning` border, `--warning-deep` icon and foreground text; `default` uses the hairline and foreground. Always a leading `size-4` `BadgeAlert` icon (destructive for errors, warning-deep for caution) and the text inside `AlertDescription`. Caution notices pass `role="status"`; errors keep the default `role="alert"`.
- Never build a notice by hand with a tinted `<p>` or `<div>`; use `Alert`. Do not add background colors through `className`; layout classes only.

### Cards & Containers

**`pista`** (tooltip): `Pista` (`components/ui/tooltip.tsx`) wraps one element (`<Pista texto="…"><Button …/></Pista>`) and shows the shared tooltip surface on hover or keyboard focus. Never the browser's native `title` tooltip; the only `title` attributes left are on `iframe`, where it is the accessible name. `Pista` forwards ref and props, so it can sit inside another `asChild` trigger (menu, popover); with an empty `texto` it renders the element as is.

**`floating-surfaces`**: popovers, menus, tooltips, floating toolbars (`ui-floating-surface`)
- Level-2 elevation: `1px` `border-border`, `bg-card`, `--floating-shadow`, `6px` radius (`--radius-control`), `sideOffset = 6`, `overflow-hidden`, `z-50`, and `130ms` transition. Custom floating popovers with `role="dialog"` must declare `data-side="bottom"` or `"top"` to opt out of the global sheet safe-area padding rule.

**`tables`**: data tables (`components/ui/table.tsx`)
- The header band lives in the primitive (`components/ui/table.tsx`): `TableHeader` paints `bg-muted/50` and every `TableHead` is a drawing label (`text-eyebrow uppercase`, muted, `whitespace-nowrap`, tracked by the global uppercase-eyebrow rule), so all tables read alike. Views never repeat these classes (no local `HEAD` constants, no `bg-muted/50` on `TableHeader`); they pass only widths, alignment, visibility or an override like `whitespace-normal`. `Table` sets `tabular-nums`.
- The scroll wrapper uses `overflow-x-auto overflow-y-hidden` so horizontal scrolling works on narrow screens while `touch-target::after` on compact row actions never creates phantom vertical scrollbars.
- Employee columns use `EmployeeCell` (`components/ui/employee-cell.tsx`): one line "4450 • NOMBRE" (number muted and tabular) and, below, only the data whose columns are hidden at that width (e.g. puesto below `md`, departamento below `lg`). Do not hand-build "#4450" second lines.
- `DataTable` (`components/ui/data-table.tsx`, TanStack Table v9): `useDataTableVisibility(storageKey)` holds the columns the person chose to hide and remembers them per table in this browser; `useDataTable` takes it as `visibility`, so a view with two tables of the same columns (Categorías: with and without a category to promote) shares one choice; `DataTable` renders the `Card` with the same eyebrow header on `bg-muted/50`; `DataTableColumnsMenu` is the toolbar "Columnas" button (outline, `size="sm"`, `DropdownMenuCheckboxItem` rows with ✓ on the right, the menu stays open while marking). The view still searches, filters and paginates and passes only the page rows. Columns declare `meta.label` for the menu and `meta.width` in rem (the identity column declares `meta.minWidth` instead); `headClassName`/`cellClassName` only carry padding, type and color, never widths or breakpoints. From `md` the "Columnas" menu alone decides what shows: the table never shrinks below the sum of its visible columns and scrolls horizontally instead of crushing the name; with room to spare, every visible column grows in proportion to its rem width (the primitive turns each into its percentage of the sum), so hiding columns never leaves the others truncated beside an oversized name. On phones fixed columns keep their rem width and the identity column takes the rest. On phones the primitive shows only the fixed columns (`enableHiding: false`) and those with `meta.mobile`; the rest appear under the name in `EmployeeCell` when the person keeps them visible. `loadingRows` renders that many skeleton rows with the same columns, so loading never jumps. Action cells use `py-0`: the 44px menu button must not make the row taller than the name. Optional `pagination` ({ page, pageSize, total, onPageChange, label }) adds a footer band inside the card, below the last row (a band above the headers competed with them): the visible range in muted `body-sm` on the left ("1–12 de 379") and `CompactPager` on the right; it stays outside the horizontal scroll, so the arrows never scroll away. The band is the `TablePagination` primitive (`components/ui/table-pagination.tsx`), so plain `Card` + `Table` views use the same footer. Every paginated table puts its pagination there and never `CompactPager` in the toolbar; a page split into several tables (Categorías, Cumpleaños) puts it under the last one. `CompactPager` alone stays only for things that are not table rows (sheets of a printable, the changelog, card lists). Used on Plantilla (employees) and Categorías.
- Por evaluar (`/pendientes`): Periodo (Semestrales) and Departamento are locked filter tokens right after the Nuevo ingreso / Semestrales tabs, with the color legend on the right, never ‹ › arrows or a loose select. `PendingTable` takes `cardRef` for `useFilasQueCaben` and a column `sort` that renders `TableSortButton`; Nuevo ingreso and Semestrales sort by Estado and paginate with `TablePagination`. Nuevo ingreso paginates by person and repeats the area and shift group rows on each page, so it fits two fewer people than the measured rows.
- Cumplimiento (`/cumplimiento`): Estado is an optional `FilterBar` token (`+ Filtrar`, Entregadas / Pendientes / No aplica) in the left side card; the department table sorts by Estado (pending first) and paginates with `TablePagination` under the department progress band.
- Sortable columns (`components/ui/table.tsx`): `TableSortButton` goes inside the `TableHead`, which carries `aria-sort={tableAriaSort(direction)}`. It keeps the eyebrow header style; an arrow shows the current order, and without one the up-down arrows (↑↓) show the column can be sorted. Each click cycles through the column's orders and back to none, and the view returns to page 1. Course detail sorts Estado: pending first, then approved first, then none.
- Assistant frog (`FrogMascotLazy`, `components/ui/ai-agent-mascot-lazy.tsx`): only three sizes via `tamano` (`TAMANO_RANA`): `chica` 28px (chat header), `mediana` 64px (floating frog, empty chat screen, phone presentations), `grande` 112px (desktop presentations such as Novedades). No numeric sizes.
- `TapMenu` (`components/ui/tap-menu.tsx`, Radix `DropdownMenu` underneath): quick actions, desktop only. A ghost `icon-sm` button whose + turns to × while open (tooltip "Acciones rápidas · N"; N opens it when no field has focus and no dialog or menu is open). It opens the actions as compact row cards (`bg-card`, border, `--floating-shadow`, `rounded-lg`, 40px min height, 16px muted icon, name in `body-sm` medium) below the button, aligned to its right edge, 6px apart, at least 14rem wide. More than a handful are grouped under `TapMenu.Heading` eyebrows (Capturar, Reportes). Each row ends with its key in `Kbd`; with the menu open, that key picks the action. The last action used shows a 6px primary dot before its key. The quick actions put the current page's actions first in their group, and that group first. The screen behind dims with a light 2px blur over `background/50`, leaving a round hole over the button so it stays sharp and pressing it closes. Rows and headings grow out of the button corner (from top right, slightly scaled and offset) one after another, 35ms apart, with the spring ease; on close, rows and backdrop leave together in 150ms. Reduced motion shows and hides them without moving. Arrow keys move, Enter picks, Escape closes and returns focus to the button. The header mounts it through `QuickActions` (`components/quick-actions.tsx`), between the page search and the notices; each action opens its capture or report modal on the current page, and with no action for the role there is no button. Longer lists, checks or submenus use `DropdownMenu`.
- `Spinner` (`components/ui/spinner.tsx`): the only loading indicator. A 3×3 grid of small rounded cells in `currentColor` that fill and empty in ordered-dither order (1.4s loop, each cell 70ms after the previous one in the dither order, empty cells at 18% opacity). It is an SVG sized like an icon (`size-4` by default; inside a `Button` it takes the button's icon size), decorative unless it gets a `label`, which announces it as a status. Reduced motion holds it still with five cells filled. `Button` `loading` uses it; never spin `Loader2`/`LoaderCircle`. A refresh icon that turns (`RefreshCw`), `SaveStatus` and `NoticeIcon` keep their own motion.
- People and organization names (`lib/texto/nombre-propio.ts`, `nombrePropio`): names, positions, departments, areas and course names are stored in UPPERCASE and shown on screen with a capital per word: "GERENCIA DE PLANTA" → "Gerencia de Planta", "AUXILIAR DEL SGI B" → "Auxiliar del SGI B". Connectors (de, del, la, y…) stay lowercase except first; acronyms (SGI, EHS, RPS, STPS…), level letters (A, B, C) and codes with digits (GP12, RG-REC-048) stay uppercase. Only the displayed text changes: filters, comparisons, select values and saved data keep the stored value. `EmployeeCell` applies it. Printed formats, PDF, Excel and outgoing messages keep UPPERCASE (official formats). Free text people type (Kanban cards, ideas) is never reformatted, and Plan anual and DNC keep UPPERCASE like their official formats.
- `TourPopover` + `useFirstRunTour` (`components/ui/tour-popover.tsx`): the first-run walkthrough of a new feature, anchored to its real control. A `w-72` popover below the control, aligned to its end: "Paso N de M" in muted `body-sm`, the step title in `label-sm`, the explanation in muted `body-sm`, then a ghost Omitir on the left and Atrás (outline) / Siguiente (primary) on the right; the last step ends with its own action ("Probar" opens the feature). Each step enters with `step-enter`. The control's outline pulses while it is open (no pulse with reduced motion). It never takes focus and ignores clicks outside; Omitir, Esc, the last button or using the feature marks it seen in this browser. Without storage it never shows. Used by the quick actions.

**`dialog` sizes**: width scale of `DialogContent` (`components/ui/dialog.tsx`), shared by `ResponsiveShell`, `ConfirmDialog` and `FloatingDetailPanel`
- Pass `size`, never a `sm:max-w-*` class. On mobile every dialog is a full-width bottom sheet; the size applies from `sm`.
- `xs` 448px: confirmations and one-column forms · `sm` 512px (default) · `md` 672px: two-column forms (e.g. a finding with departments and responsables) · `lg` 896px: tables, imports, guides · `xl` 1024px: document viewers.
- Only full-screen overlays override the width (`sm:max-w-none`).

**`modal` structure**: every modal is `ResponsiveShell` + `ModalHeader` + `ModalBody` + `ModalFooter` (`components/ui/responsive-shell.tsx`)
- `ModalHeader`: title with a full-width hairline and the close button; step wizards pass `step={{ current, total }}` to render "Paso X de Y" (`text-body-sm tabular-nums text-muted-foreground`) next to the close button, and short status goes in `aside` (e.g. `SaveStatus`). A visible description goes as the first muted paragraph of the body.
- `ResponsiveShell placement="bottom"` (`DialogContent` in `components/ui/dialog.tsx`): on tablet and desktop too, the modal sits centered against the bottom edge with 12px top corners and slides up on open and down on close (`hoja-sube` / `hoja-baja` in globals.css; none with reduced motion). Used for quick, single-purpose sheets such as signing an evaluation.
- `SignaturePad` (`components/ui/signature-pad.tsx`): 3:1 drawing box for finger, pen or mouse with a signature line, "Firma aquí" hint, the signer's name and "Borrar". It returns the signature as a strokes-only SVG; `FirmaImagen` / `firmaSrc` show it as an image (inverted in dark mode) and the printed RG-ADM-062/063 places it above its line.
- `ModalBody`: takes the free height, scrolls inside and uses `--card-padding`; pass only the spacing between fields in `className` (`space-y-4`, `grid gap-4`); a different padding goes in `bodyClassName`. Never rebuild the body with ad-hoc `px-*`/`py-*`/`overflow-y-auto`. Label-to-field gap is `space-y-2`. Its height follows the content with a transition (`AutoHeight`): new rows, search results or another view make the modal grow or shrink instead of jumping (instant with reduced motion). The standard `Dialog` body does the same. It reserves the scrollbar lane (`scrollbar-gutter: stable`, like `main`) so content never shifts when the scrollbar appears.
- `ModalFooter`: Cancel/Back on the right before the primary action, `Eliminar` on the left. Back is always "Atrás". A form whose submit lives in the footer keeps a hidden submit button so Enter still submits.
- Several views or a wizard (steps sliding inside the body, step counter in `ModalHeader`) use `ModalViews` inside the same shell; never a second modal for a confirmation step.

**`record-dialog`**: view, edit and delete one record in a single modal (`components/ui/record-dialog.tsx`)
- Used by the employee ficha (Plantilla), the course ficha (Plan anual) and the need ficha (DNC, `xl`, with "Autorización" as a footer section), the finding ficha (Safe Walk; evidence and Cerrar/Reabrir stay in the row menu) and the accident ficha (Occupational Health, with "Clasificación" and "Atención" as footer sections). The Kanban card ficha edits the content in the detail next to its steps and comments, with "Seguimiento" as a footer section; on the board the deleted card uses `RemovedCard`. Creating keeps its own dialog or wizard. Tables without editing (e.g. exam history and question bank) only use `RemovedTableRow` on delete. Row menus open it with one item instead of separate "Editar" and "Eliminar": "Editar" (pencil icon) for whoever can edit, "Ver detalles" for read-only users when the menu is shown to them (Plan anual, Plantilla). Deleting lives in the ficha footer, so the label does not mention it.
- No separate edit view: the detail is the form. Editable fields save themselves with `useAutosave` (`lib/hooks/useAutosave.ts`): 0.8s after the last change, one save at a time, pending changes flushed on close. Read-only users see a `dl` of values instead.
- Save feedback lives in the header (`ModalHeader` `aside`) as `SaveStatus` (`components/ui/save-status.tsx`): "Guardando…" with a spinner, "Guardado" with a check in `--success`, or the error in `--destructive` (e.g. "Falta el nombre", which blocks saving). No toast per save; only failures notify.
- Views inside the same `ResponsiveShell` (default `size="md"`): Detail → Delete confirmation. Going deeper slides the new view in from the right (24px + fade, 220ms, app ease); going back slides from the left. `ModalBody` animates the height between views. Focus moves to the confirmation when it settles.
- The slide, height and focus behavior lives in `ModalViews` (`components/ui/modal-views.tsx`). Any other modal that needs a confirmation step reuses it inside its own `ResponsiveShell` (e.g. Nuevo empleado when the number is already in Plantilla: "Atrás" returns to the form) instead of opening a second modal.
- Footers: Detail has only a red ghost `Eliminar` on the left; Delete has `Atrás` and a destructive `Eliminar`, disabled until the optional confirm text (e.g. `ELIMINAR`) is typed.
- Delete copy stays short: a generic question as title ("¿Eliminar empleado?"), one full sentence naming the record and what goes with it by its short id, the same the header shows ("Se eliminará al empleado 4450 con su seguimiento de ingreso."; the name only when there is no number) plus "No se puede deshacer.", and the field label "Escribe ELIMINAR".
- After a successful delete the modal closes at once; the list shows the result in place with `RemovedTableRow` or, on boards, `RemovedCard` (`components/ui/removed-item.tsx`): the row turns into a "<Registro> eliminado" notice in destructive text with a trash icon on the card surface (cards keep their destructive hairline; ~0.45s to read, `role="status"`), then retracts as reversed extrusion: a right-to-left `clip-path` wipe while it fades to 40% (`MOTION.layout` 280ms, `MOTION.easeIn`), like material going back into the nozzle; then the gap closes (`MOTION.base` 200ms) before the record leaves the list, ~0.93s in total. No solid red fill and no theatrical breakage: it matches the calm ENERGY 1 dial. No "deleted" view inside the modal.
- Reduced motion (system or Settings): views swap without sliding; the removed row only shows the notice before leaving.
- Plantilla employee ficha (`EmployeeRecordDialog`), opened from "Editar" ("Ver detalles" when read-only) in the row menu, which only keeps that item and links to other pages (Matriz de capacitación, Registros): the header reads "Empleado 4450" (the number is not editable, so it is not a field) and the form has no performance score (the system computes it; updates never write it). "Jefe directo" is read-only and follows the department: its first head in Catálogos; a department without a head keeps the stored one.
- All navigation lives in the footer: `Eliminar` on the left and one outline button per section on the right (`ModalFooter` `actions`, short label plus icon, e.g. "Seguimiento"). No rows or summaries in the body, so nothing is shown twice. A section slides into its own view like the delete confirmation, keeps the header `SaveStatus`, and goes back with `Atrás` in the footer, never a header arrow.
- "Nuevo empleado" (`CreateEmployeeDialog`) mirrors the ficha: same width (`md`), same `EmployeeEditFields` (uppercase name, "Selecciona" placeholders) with `required` marks, plus the employee number first with the hire date beside it. It does not show Jefe directo (`showJefe={false}`); the department still assigns it on save. Being a create, it keeps Cancelar/Guardar instead of autosave.
- New hires get the "Seguimiento de ingreso" section (button "Seguimiento"): Contrato and RG-REC-048, each with its key date in short form on the label row, right-aligned ("Termina 25 feb", "Vence 4 dic", red when overdue) instead of a line under the field. It autosaves on its own and shares one header `SaveStatus` with the data (`combineAutosaveStatus`). Hire date and boss are not repeated, and the three evaluation dates live in the Plantilla table ("Eval. 1–3" columns, `EVAL_TONE` colors), not in the section. Removing from follow-up is not offered in the ficha. Autosave writes for real and updates the table row in place. Delete is real: pending autosaves are dropped, a failure notifies and keeps the confirmation open (`onConfirm` returns false), and when the modal closes the row shows "Empleado eliminado", falls and leaves the table. It replaced the old edit dialog, follow-up dialog and delete confirmation; "Quitar del seguimiento" no longer exists.

**`departamentos`**: Plantilla › Departamentos (`components/content/cap-departamentos-tab.tsx`, read only)
- Built like Plantilla › Cursos: a `Card` table (Departamento, Puestos, Empleados) whose rows open an in-page detail with `step-enter`; the department joins the header breadcrumb (`useHeaderTrail`), which returns to the list. The detail shows a `SummaryStrip` (puestos, empleados, puestos sin personal) and a table of positions (A-Z) with their employee count, empty ones in `muted-foreground`. `HeaderSearch` filters departments (or a position name) in the list and positions in the detail. Employees match by name, ignoring accents and case.

**`catalogos`**: organization catalogs (`/catalogos`, `components/content/catalogos/*`, dev only)
- Opened from Ajustes › Avanzado › Organización › Catálogos. `SectionNavLayout` with two sections, Departamentos and Evaluadores, each one built like Plantilla › Puestos: `HeaderSearch` and a "Nuevo …" button in the `TabsToolbar`, a `Card` table with `⋮` › Editar per row (the whole row opens it too), and a `ResponsiveShell` modal.
- Department modal (`md`): the name saves on blur or Enter; Áreas is a list whose names are edited in place (same rule) with a trash button per row and an "Agregar" row at the end; Jefes lists people with their number (or "Otra planta") and adds them with `PersonaPicker`: search in Plantilla, or type the name of someone from another plant. The first head is the employee's direct boss in Plantilla.
- Group modal (`md`): name, "Evalúa a" (one department or "Todos los departamentos") and its evaluators, each with the editable position they sign with.
- Delete lives in the footer with the confirmation view, as in Puestos. Renaming a department or area cascades in the database; deleting is blocked while employees, positions or a group use it, and the message says what to change first.

**`floating-detail-panel`**: item detail overlay (`components/ui/floating-detail-panel.tsx`)
- Centered `ResponsiveShell` dialog (bottom sheet on mobile) with a top-right `ui-floating-surface` bar combining `size="sm"` `< 1 de N >` controls, a `1px` vertical divider, and the `X` close button. Document-level `ArrowLeft` / `ArrowRight` handles keyboard navigation immediately on open. In 2-column `ownScroll` views (such as `FindingDetail`), left data scrolls independently with bottom-anchored metadata under a `1px` hairline while right media spans full height (`md:h-full md:min-h-80`) separated by a `1px` border.

**`side-panel`**: workspace right panel (`components/ui/side-panel.tsx`)
- For the assistant and Avisos only. From `lg` (`SIDE_PANEL_QUERY`) it opens next to main and narrows main instead of covering it. Its header sits on the sidebar background at header height; its body is the same sunk tray as main (1px border, `--radius-card`, `--workspace-tray` fill, `--workspace-tray-shadow`, `--workspace-stage-gap` from the right and bottom edges), never a square flush block; below `lg` it is a full-screen sheet over the header. Item details never use it: they use `floating-detail-panel`. There is no detail column next to a list anymore.

**`walk-capture`**: photos from the Safety walk to findings (`components/content/walk-capture/*`, `components/content/safety-home/walk-inbox.tsx`)
- Phone only (`/recorrido`, below `md`); on tablet and PC the route shows one card saying photos are taken with the phone, how many wait in the tray (`contarBandeja`, no signed URLs) and a button to Safe Walk opened on the tray (`?seccion=fotos`).
- The area is a locked `FilterBar` token remembered per phone. The first time it is empty ("Seleccionar…") and the camera button stays disabled until an area is chosen, so no photo is tagged with a default area.
- Under the area, one status line explains the thumbnail icons: "N sin subir" with Reintentar (destructive), "Subiendo N fotos…", "N fotos en el teléfono: se suben solas al tener señal" (clock), or "Todas en la bandeja de Safe Walk" (success).
- The camera viewer uses opaque surfaces (`bg-card`, solid shutter); its round shutter is the one radius exception, by camera convention.
- PC tray: the selection toolbar is sticky at the top of the panel; each area group offers "Elegir grupo" and "Crear hallazgo" (or "Elige hasta 6 por hallazgo" when it has more photos than a finding takes). The expand button on each photo is always visible, not hover-only. Creating keeps the rest of the selection.

**`bulk-json-import`**: 2-step JSON import (`components/content/plantilla/json-import-step.tsx`)
- Lives in lateral sidebar tabs (`SECTION_NAV_*`), not modals. Step 1 shows a fixed-height non-resizable paste textarea (`h-64 resize-none`) with a concise single-object placeholder that produces no scrollbar when empty, plus `Validar` (validation errors stay inline). Step 2 hides the editor and shows review stats, `Editar JSON`, `Cancelar`, and the primary load button.

**`card`**: workspace content surface (`components/ui/card.tsx`)
- `bg-card`, 1px hairline, `rounded-xl` (12px) and the Level-2 `--floating-shadow`. Every content surface uses it: panels, task cards, table wrappers, calendars, summaries. Do not hand-build `rounded-xl border bg-card` divs.
- `asChild` dresses a semantic element (`article`, `section`, `ol`, a draggable item) without wrapping it in an extra `div`.
- Stays flat (no `Card`, or `shadow-none`): control bars such as Kanban column headers (6px), dashed empty placeholders and drop zones.
- Exámenes (`/examenes`, `examenes-client.tsx`): `SectionNavLayout` with Generar, Historial, Banco and Reglas. Each section puts its tools in the `TabsToolbar`: `HeaderSearch`, filters on the left (`FilterBar`) and its primary action on the right (e.g. "Nueva pregunta").
- Objetivos (`/objetivos`, `desempeno/objectives-catalog.tsx`): SMART objectives by position and year. A table of positions; opening one edits its objectives in place with autosave (add, reorder, delete, customize for a new year, apply to sibling levels A–E). "Preparar año" copies every position to the next year; a position with no objectives for a year inherits the latest previous one.
- Formato TE (`/formato-te`): overtime capture in sheets of 10 people next to the live preview of the printed format. `CompactPager` moves between sheets (sheets of a printable, not table rows); "Imprimir" sits right of the preview title. The capture is kept in this browser while it is built.
- Formatos (`/formatos`): blank evaluation formats in a `SectionNavLayout` (Personal Operativo, Personal Administrativo, Jefes); a card with the format name and "Imprimir" on the right.
- Reports (`/ehs/reportes`): `SectionNavLayout` with Safe Walk and Accidentes. Locked `FilterBar` tokens pick the week (and, for Safe Walk, which findings). While generating, a progress line names the stage (photos take most of it); the preview is the same PDF that downloads, built in the browser. The assistant downloads these same reports (`descargar_reporte_seguridad`).
- Captura tardía (`/regularizacion`): admin and developer only. A list of pending evaluations (skeleton rows at control height); choosing one opens the evaluation form, with success and error shown as `Alert`.
- Asignaciones de evaluación (`/asignaciones`): the evaluator account is chosen in a `Select` at the top; below, "Áreas completas" (checkboxes, saved with "Guardar") and "Personas asignadas" (search plus individual list). An account sees and evaluates only who it is assigned.
- Guía del Evaluador (`/guia-evaluador`, `components/guia-evaluador/`): public step-by-step guide whose content comes from `guide-steps` and the vocabulary in `lib/desempeno/presentation`, so it follows the real `/desempeno` flow. No assistant here.
- Categorías (`/promociones`): eligibility for a category change with status filters (Apto, No Apto, Espera, Examen, Revisión); rules live in `/promociones/reglas`. The PDF/Excel report comes from quick actions (and the assistant).
- Cumpleaños (`/cumpleanos`): selection ("Seleccionar todos") on the left; "Enviar N correos" and "Nuevo cumpleaños" on the right, the latter last. The email preview uses a sample person chosen in a form `Select`.
- Salud Ocupacional (`/salud-ocupacional`): `MonthCalendar` of accidents (days of the current accident-free streak tinted) with the indicators aside; "Registrar accidente" sits at the top of the aside on phones and from `lg`, and in the calendar actions between `md` and `lg`. Opening a day lists its accidents.
- Lockers y uniformes (`/ehs/lockers`, `components/content/ehs-lockers/`): `SectionNavLayout` with two sections, Lockers y tallas and Stock de uniformes, each with underline sub-tabs. Tables use `EmployeeCell`, eyebrow headers, `useFilasQueCaben` and `TablePagination`; filters go through `SectionNavFiltros` (`components/ui/section-nav-layout.tsx`): inline from `md`, and on phones in the section select row, where `FilterBar` is its short "Filtros" button. Each table has a desktop row and a phone card that share one hook for drafts and saving (`useFilaEmpleado`, `useRenglonStock`), so only the layout differs. The page skeleton uses the control height tokens. The uniform requisition prints from its own CSS module.
- SIRCE (`/sirce`, coming soon): an intro card (small frog, "Próximamente" info badge) and a dimmed preview of the export table with sample rows. The preview already uses the final patterns, disabled: locked `FilterBar` tokens (Periodo, Validación STPS) on the left and "Exportar plantilla" on the right, eyebrow headers on `bg-muted/50`, table padding tokens, and status badges with `BadgeCheck` / `BadgeAlert`.
- `/inicio` shows every indicator on one page (no section nav), full width without the 96rem container (`Dashboard fullWidth`, like DNC and Kanban): a grid by screen size, 1 column on phone and tablet and 2 from `xl` (80rem, desktop), `gap-4` (`dense:gap-3`). Each indicator is its own `ExpandablePanel`; expand opens it full screen. Loading uses `PanelChartSkeleton` (`components/dashboard-panel.tsx`): a block the height of the chart plus a bar in the band where title and figure go, so nothing jumps; the chart then fades in (`step-enter` on `SeriesLineChart`, off with reduced motion). Course data (`employee_courses`) is downloaded once for Cumplimiento, Por año de ingreso, Cursos impartidos and Horas (`lib/capacitacion/cursos-tomados.ts`, shared in-flight request, 5-minute reuse); Retardos and Omisión wait to know the last period with data before querying one. The band header is a container query: from 42rem wide, title, filters (`headerActions`) and expand share one row; narrower, title and the icon buttons (`botones`, `BotonFranja`, always next to expand) stay on top and the filters drop to their own full-width row, so they never overflow.
- Inside a `Card`, inner groupings (a table wrapper, an accordion, stat tiles) keep only the hairline: one shadow per stack, never a card with shadow inside another. Example: each `/inicio` panel is the `Card` (`ExpandablePanel`); its tables and month tiles stay flat.
- `/inicio` panels with `hideTitle` put the indicator in the grey band as one line (muted `label-sm` title, `heading-md` figure), even when the period has zero records, so the panel keeps its name. Choices that only change how the same data is shown (Omisión and Retardos: Vista Departamentos / Personal) are locked filter tokens next to Periodo, never tabs inside the card, and hide while there are no records. A period with no records shows `PanelEmpty size="sm"`: one dashed line with the icon, the message and a muted hint to change the period.

**`pricing-card`** — pricing tier card
- Background `{colors.canvas-elevated}`, 1px hairline `{colors.hairline}`, ink text `{colors.ink}`, type `{typography.body-md}`, rounded `{rounded.lg}`, padding `{spacing.xl}`.

**`code-block`** — code / terminal surface
- Background `{colors.canvas-elevated}`, ink text `{colors.ink}`, 1px hairline `{colors.hairline}`, Sofia Sans code `{typography.code}`, rounded `{rounded.md}`, padding `{spacing.md}`. Syntax rendered in the ink-and-accent palette.

### Assistant (다리오)

- One conversation, three frames (`components/asistente/asistente-ventana.tsx`): on phones a full screen over the header shaped as a sheet: a bar on the theme background (close on the left, Nueva consulta on the right) and the conversation in a card-colored sheet with 12px top corners (`--radius-card`) and a hairline; it sizes to the visible viewport (`--visual-viewport-height`, `components/viewport-fix.tsx`) so the composer sits right above the keyboard and the bar never scrolls away, and its empty state is the frog and greeting centered; on desktop a floating window (`--assistant-panel-width` × `--assistant-panel-height`, Level-2 elevation) moved by its header; and, from the header's expand button, the expanded view.
- Expanded view: it takes main's place (mounted in `.workspace-stage`, so header and sidebar stay in view) inside the 96rem `WorkspaceContainer`, as one `Card` that enters like a page (`page-enter`). Header actions span the card; the thread and the composer stay in a reading column of `--assistant-thread-width` (48rem, about 90 characters), because a 96rem line is not readable. The choice is remembered in the browser; going to another page minimizes it so the page shows.
- Closed, it is the draggable frog with its welcome and per-page hint bubbles. Escape minimizes from any frame. On desktop the cursor lands in the composer when it opens, changes size or finishes a reply.
- The conversation lives in the browser (`localStorage`, one per user, last 24 messages): it costs nothing in Supabase and survives reloads and module changes.
- Replies render short Markdown (`lib/asistente/markdown.ts`): paragraphs, small titles, lists (a lead-in line followed by bullets keeps both) and tables. Tables stay flat inside the chat (hairline, muted header, `text-eyebrow` uppercase heads, numeric columns right-aligned with `tabular-nums`) and scroll sideways inside their frame on phones.
- A message meant to be pasted elsewhere (a reminder, an email, a WhatsApp note) comes inside ```` ```mensaje ```` and renders apart from the explanation: plain text with its line breaks on `bg-background`, 1px hairline, `rounded-md`, and its own Copiar at the bottom right that copies only the message. The reply's Copiar copies everything without the fence marks.
- Each reply ends in one footer row (`asistente-pie.tsx`): its links and downloads first, then how many sources it checked and how long it took ("1 fuente · 4s", expands to the list), Copiar and, on the last reply, Regenerar (also after a stopped reply); the group wraps as a whole and always sits in the same place. While a reply is being worked on, the live step with its spinner sits on top instead. With a mouse, Editar appears beside your last question on hover or keyboard focus; on touch screens it stays visible under it (Enter sends, Escape cancels without closing the chat) and replaces the answer that followed.
- Turns read in pairs: a question sits close to its answer (12px) and farther from the previous turn (24px, 20px dense).
- While a reply streams, an unclosed message block or a table still arriving is held back until complete, so nothing changes shape in front of the reader. Table quantities of 4 digits or more get thousands separators (1,240), except in key columns (No., año, clave).
- The composer is treated like any field: `border-input`, card fill, hover `border-muted-foreground` and the single app focus outline. Composer and question bubbles take `{rounded.lg}` (`--radius-panel`, 16px) as larger panels; the bubble's corner toward the sender is `--radius-control` (6px). No translucent fills: the chart sits on the hairline only and its target line is `muted-foreground`.
- The composer stays writable while a reply arrives; only sending is blocked and the button stops the reply. An error keeps the question in the thread and shows one quiet line above the composer (small `text-destructive` icon, a short sentence, Reintentar), never a boxed alert. Error copy is plain and short ("No pude responder ahora.", "Sin conexión. Revisa tu internet."): no status codes, service names or configuration; those go to the server logs.
- The thread follows a reply only while the reader is at the end; scrolling up leaves them there with an "Ir al final" button. A new or edited question brings the thread back to the end.

### Bands

**`logo-strip`** — customer logo band
- Background `{colors.canvas}`, mute text `{colors.mute}`, type `{typography.body-md}`, padding `{spacing.xl} {spacing.lg}`. A greyscale row of customer wordmarks.

**`hero-band`** — full-width hero section
- Background `{colors.canvas}` with the mesh gradient, ink text `{colors.ink}`, display type `{typography.heading-xl}`, padding `{spacing.section} {spacing.lg}`.

**`cta-band`** — end-of-page call-to-action band ("Start Deploying")
- Background `{colors.canvas}`, ink text `{colors.ink}`, display type `{typography.heading-xl}`, padding `{spacing.4xl} {spacing.lg}`, with a `{components.button-primary}` pill.

### Footer

**`footer`** — site footer
- Background `{colors.canvas}`, top hairline `{colors.hairline}`, body-grey text `{colors.body}`, type `{typography.body-md}`, padding `{spacing.3xl} {spacing.lg}`. Multi-column link groups under the wordmark.

## Do's and Don'ts

### Do
- Keep the canvas near-white (`{colors.canvas}`) and let near-black ink (`{colors.ink}`) carry headings, CTAs, and borders.
- In marketing, confine color to the hero mesh gradient and small illustration accents; in the workspace, use the active theme palette and reserve its primary for actions and selected states.
- Use the two button shapes by context: black pill (`{components.button-primary}`) for marketing CTAs, 6px square (`{components.button-primary-sm}`) for nav/app.
- Define cards and inputs with a 1px hairline (`{colors.hairline}`) before any shadow — flat is the default.
- Use Sofia Sans for all typography. Set large headings at weight 600 with light negative tracking; keep section labels uppercase.
- Step the grey text ladder deliberately: `{colors.ink}` → `{colors.body}` → `{colors.mute}` → `{colors.faint}`.

### Don't
- Don't fill large surfaces with the accent colors — violet/cyan/pink/blue live in the gradient and illustrations, not as chrome.
- Don't mix the button shapes within one context — marketing CTAs stay pills, app/nav controls stay 6px squares.
- Don't pile on shadows — depth is a 1px hairline plus, at most, a finely-layered low-alpha shadow stack.
- Don't set marketing body copy in pure black (`#000000`) — the brand's ink is #171717 and body steps to `{colors.body}`. Workspace text uses the active theme's foreground tokens.
- Don't add a second decorative system to the shared chrome. Ink Ridges is the approved exception on login only, and the logo colors live only in the brand splash; other surfaces keep the established ink-on-white treatment.
- Don't add negative tracking to text below 24px; at those sizes it hurts legibility.
- Don't color states with the primary blue or with hues outside the semantic tokens; a status badge is `destructive`, `warning`, `success`, `info` or neutral.
