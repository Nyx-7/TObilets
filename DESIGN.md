# DESIGN.md — TObilets Orbital Observatory

> AI-readable design system for **МДК 01.01 «Техническое обслуживание электрооборудования на электростанциях»** (`TObilets`).
> Aesthetic direction: **Realistic Orbital Observatory** — SpaceX flight-display restraint + NASA Eyes depth + Linear precision.

---

## 1. Anti-Slop Principles (`unslop-anything`)

1. **Identity test:** Removing the brand logo still reads as a bespoke orbital engineering console for a power-station technician — never a generic Tailwind dashboard.
2. **Zero nested cards:** No boxes inside boxes. The ticket list is a single dense feed separated by hairlines (`divide-y divide-white/[0.06]`), showing 13–16 tickets simultaneously on desktop. The reading pane is one calm continuous document space.
3. **Single 56px command chrome:** Replace stacked header/tabs/filter rows with one sticky `56px` command bar on desktop (`Header` containing brand, sliding tab control, dual progress gauge, search, random ticket, sync status, PWA install, and reading settings popover). Filters live compactly inside their working pane.
4. **High-contrast legibility (WCAG AA ≥ 4.5:1):** Never use dim `#7C8BA1` metadata on `#05070C`. Secondary text uses `#94A3B8`, body uses `#E6ECF5`, headings use `#F8FAFC`.
5. **Engineering discipline:** Touch targets `≥ 44×44px` on touch screens, explicit `aria-label` and `focus-visible` ring on every control, zero body horizontal overflow at `360px`, graceful `200%` zoom, floating actions clear bottom navigation, explicit network error banners with retry, and full `prefers-reduced-motion: reduce` support.

---

## 2. Color Tokens

| Token | Value | Usage |
| --- | --- | --- |
| `--space-bg-void` | `#03050A` | Deep cosmic base (PWA theme/background color) |
| `--space-bg-deep` | `#060A14` | Subtle lower horizon gradient stop |
| `--obs-glass` | `rgba(9, 13, 24, 0.72)` | Command bar, modals, floating overlays (`backdrop-filter: blur(20px)`) |
| `--obs-glass-strong` | `rgba(9, 13, 24, 0.90)` | Sticky mobile reading bar / popovers |
| `--obs-surface` | `rgba(11, 16, 29, 0.56)` | Subtle grouped topic panels and calm content surfaces |
| `--obs-surface-hover` | `rgba(255, 255, 255, 0.04)` | Dense list row hover & subtle interactive states |
| `--obs-border` | `rgba(255, 255, 255, 0.07)` | Primary hairline divider & surface border |
| `--obs-border-specular` | `rgba(255, 255, 255, 0.09)` | Top inset specular highlight (`inset 0 1px 0`) |
| `--obs-border-hover` | `rgba(255, 255, 255, 0.20)` | Interactive hover rim highlight |
| `--text-heading` | `#F8FAFC` | H1/H2/H3 titles and primary labels |
| `--text-body` | `#E6ECF5` | Lecture paragraphs, list items, table cells |
| `--text-muted` | `#94A3B8` | Metadata, subtitles, timestamps (WCAG AA compliant) |
| `--accent-ice` | `#7DD3FC` | Primary orbital focus, active nav label, highlights |
| `--accent-sky` | `#38BDF8` | Atmospheric limb glow, active focus rings, search highlights |
| `--status-learning` | `#F59E0B` | "Повторить" status & priority question marker |
| `--status-mastered` | `#10B981` | "Знаю отлично" status & connected cloud dot |
| `--tag-mono-bg` | `rgba(255, 255, 255, 0.04)` | Calm monochrome glass tags (`Лк`, `ПР`, `ЛР`, categories) |
| `--tag-mono-border` | `rgba(255, 255, 255, 0.09)` | Tag border |
| `--tag-mono-text` | `#CBD5E1` | Tag text |

**No rainbow rule:** Tags (`Лк`, `ПР`, `ЛР`, categories) stay monochrome slate glass. Color is reserved strictly for meaning: ice blue (active/focus/links), amber (review/priority), emerald (mastered/synced).

---

## 3. Typography

- **Display / Headings (`--font-display`):** `Onest` (full Cyrillic support, geometric clarity, calm engineering voice).
- **Body / Reading (`--font-sans`):** `Inter` (long-form technical lectures, optimal x-height and Cyrillic kerning).
- **Mono / Data (`--font-mono`):** `JetBrains Mono` (`tabular-nums` for `01/48`, `TO-7K4M`, equipment marks like `ТШЛ-10`, `ВМПЭ-10`, formulas).

### Reading Measure & Scale
- Reading prose (`p`, `ul`): `max-w-[74ch]` (`~680–740px`), line-height `1.68`.
- Font size presets: `sm` (`14.5px`), `md` (`16px`), `lg` (`17.5px`).
- Headings (`h1`, `h2`) and tables span full reading column width cleanly with hairline dividers.

---

## 4. Atmospheric Background Layers (`SpaceBackground.tsx`)

Pure CSS + static deterministic SVG (zero 60fps canvas loops, battery friendly):

1. **Deep void gradient:** `#03050A` → `#040711` → `#060A14`.
2. **Planetary Atmospheric Limb:** Ultra-thin curved arc beneath the top edge (`#38BDF8` → `#1D4ED8`, `opacity: 0.22`), fading seamlessly into the void.
3. **Spectral Starfield (220+ stars):** 3 depth planes:
   - Far dust (`0.4–0.5px`, `opacity: 0.14–0.28`)
   - Mid field (`0.7–1.1px`, realistic spectral tints: `#DCEEFF`, `#F8FAFC`, rare `#FDE68A`)
   - 5 bright anchor stars with razor-thin optical diffraction crosses
4. **Telemetry grid:** Subtle SVG coordinate dots/ticks at `opacity: 0.025`.

---

## 5. Layout Architecture

- **Desktop Command Header (`56px`, sticky `top-0`):**
  - Left: brand `МДК 01.01` + integrated sliding segmented tab bar (`Билеты` / `Темы` / `Доп. вопросы`).
  - Right: dual-color mastery bar (`mastered` emerald + `learning` amber + `X/N`), Search (`Ctrl K`), Random Ticket, Sync (shows green dot + `TO-XXXX` when connected), PWA Install (hidden in standalone), Reading Settings popover (`A−/A+` + Focus mode).
  - Compact responsive rule (`1024–1279px`): secondary buttons show **icons only** with `aria-label` + `title`; labels expand at `xl:`.
- **Tickets Desktop Split-View (`h-[calc(100vh-56px)]`):**
  - Left sidebar (`360px` wide, independent scroll): 2-row compact filter bar (category `<select>` + segmented status `Все / Новые / Повторить / Знаю` + `★` priority toggle) above a hairline-divided dense feed (`divide-y divide-white/[0.06]`).
  - Right reading pane (independent scroll, generous whitespace): document header with number, category, title, Focus Mode toggle (`F`), 3-state segmented status selector (`Не учил | Повторить | Знаю отлично`), minimal underline sub-tabs for multi-topic answers, full `ContentRenderer`, and clean Prev/Next footer (`ArrowLeft` / `ArrowRight`).
  - Focus mode (`F`): hides sidebar and centers reading document smoothly up to `max-w-4xl`.
- **Mobile (`< lg`, `360px+`):**
  - Fixed bottom glass bar (`h-[60px]` + `safe-area-inset-bottom`) with 3 tabs + Search.
  - Ticket tap opens full-screen reader with sticky `← Билеты` + quick 3-state status toggle + `A−/A+`.
  - Cookie consent banner floats cleanly above the mobile bottom bar.

---

## 6. Interactive Motion & Status Semantics

- **Ease curve:** `cubic-bezier(0.22, 1, 0.36, 1)` (`180–220ms`).
- **3-State Status (`StatusToggle`):**
  - `'none'` — empty hairline circle (`#94A3B8`)
  - `'learning'` — amber `#F59E0B` half-filled orbital arc indicator
  - `'mastered'` — emerald `#10B981` animated SVG `stroke-dashoffset` tick (Plus-to-Tick heritage)
- **Reduced motion:** All transitions and surface animations collapse cleanly under `@media (prefers-reduced-motion: reduce)`.
