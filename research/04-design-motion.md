# MCPGate — Premium design + motion spec (swarm 4/6)

Sibling of TokenLock (tokenlock-mujtaba.vercel.app): same DNA — SHA-256 lockfile, numbered
01–04 pipeline, rule tables, mono labels, SARIF/CI language — applied to MCP tool definitions.
Zero AI feel = restraint, real product surface first, color only for state, motion only to
communicate. Principles distilled from Linear/Vercel/Raycast-class devtool sites, not copies:
density with clarity, tight type hierarchy, animation that reveals information, snappy
micro-interactions, product/terminal as the hero, at most two CTAs, one copyable install command.

## 1. Art direction

### Palette (flat, no gradients, no glow, no sparkles, no glassmorphism)
| Token | Value | Use |
|---|---|---|
| `--bg` | `#0A0B0C` | page canvas (near-black, not pure #000 — softer against hairlines) |
| `--bg-raised` | `#111315` | panels, terminal, table header |
| `--bg-inset` | `#0D0F10` | code blocks, playground editor |
| `--line` | `#22262A` | hairline borders (1px everywhere, this is the main visual device) |
| `--line-strong` | `#31373D` | hover/focus borders, gate frame |
| `--text` | `#EDEEF0` | primary |
| `--text-2` | `#A7ADB5` | secondary (≥7:1 on bg) |
| `--text-3` | `#7C838C` | mono captions only, never body copy (≥4.5:1) |
| `--pass` | `#3FB68B` | verified / locked / hash match — state only |
| `--fail` | `#E5534B` | rug pull / drift / blocked — state only |
| `--warn` | `#D9A13B` | poisoning heuristic hit, review — state only |
| `--accent` | `#EDEEF0` (inverted button) | primary CTA is white-on-black; no brand hue needed |

Rules: color never decorates, it only reports state (pass/fail/warn). No purple/blue AI
gradient, no blurred orbs, no emoji icons — hand-drawn 16px SVG stroke icons (1.5px stroke,
square caps) or mono glyphs (`▸ ✓ ✕ ⚠` avoided; use SVG check/cross/triangle).
Radius: 6px controls, 10px panels, 0px on tables/terminal (sharp = instrument, not toy).
Shadows: none except one flat offset on the hero terminal (`0 24px 48px rgb(0 0 0 / .45)`).

### Typography (real fonts, self-hosted woff2 subsets via Astro, `font-display: swap`)
- Display: **Space Grotesk** 500/700 — headline only, tracking `-0.02em`, line-height 1.02.
  Gives the technical-but-human edge TokenLock DNA wants; never used for body.
- Body/UI: **Inter** 400/500/600, 16px base, line-height 1.6, tracking `-0.011em`.
- Mono: **IBM Plex Mono** 400/500 — labels, hashes, table cells, terminal, eyebrows.
  Eyebrows: 11px, uppercase, letter-spacing `0.14em`, `--text-3`, prefixed with index (`01 / LOCK`).
- Scale: hero `clamp(2.75rem, 6vw, 4.75rem)`, H2 `clamp(1.75rem, 3.5vw, 2.5rem)`,
  H3 1.125rem, body 1rem, small 0.875rem, mono-caption 0.6875rem.
- Numbers always `font-variant-numeric: tabular-nums` (hashes, scores, tables).
- Headline copy pattern (TokenLock sibling): "Lock the tools you approved." /
  sub: "MCPGate hashes every tool name, description and schema into `mcp.lock.json` —
  and fails CI the moment a server quietly changes what your agent reads."

### Layout
- 12-col, max-width 1200px, gutters 24px, 4px spacing grid (multiples of 4 only).
- Hairline-ruled sections, numbered eyebrows, left-aligned everything. No centered hero.
- Hero = split: left copy + install command + 2 CTAs; right = live gate panel
  (Three.js canvas framed as an instrument with mono readout bar: `TOOLS 9 · LOCK 0b6168… · GATE PASS`).
- Below hero: proof strip (mono, one line, hairlines top/bottom): lock hash, tools scanned,
  rules count, license — real numbers from the demo fixture, no invented logos/testimonials.

## 2. Hero Three.js scene — "the gate" (meaningful, not a blob)

Concept: **tool nodes passing a checkpoint**. A vertical gate frame (two posts + lintel,
thin box geometry, `--line-strong` edges via `EdgesGeometry`/`LineSegments`) stands centre-right.
Small flat-shaded cubes/plates (tool cards) travel left→right on 3 lanes toward the gate.
Each card carries a hash tick: as it crosses the gate plane a scan line sweeps it, its edge
colour flips to `--pass`, and a short hash string in the DOM readout updates. Every ~9s one
card arrives mutated (description changed): gate bars drop (two thin red bars slide in),
card stops, edge flips `--fail`, readout shows `DRIFT get_weather · description changed`,
then it is rejected (slides down/back) and flow resumes. That 9-second loop *is* the product
demo — rug pull caught — before the user reads a word.

Implementation notes:
- Geometry: `BoxGeometry` cards (instanced, ≤24), gate from 3 boxes + edge lines,
  scan plane = translucent flat quad (opacity 0.08, no additive blending, no bloom/postprocessing).
- Materials: `MeshBasicMaterial`/`MeshLambertMaterial` flat colours only. No env map,
  no HDR, no textures, no particles/sparkles. Fog: none (or linear fog to bg for depth, subtle).
- Camera: perspective 35°, slight parallax to pointer (max ±0.35 rad lerp, damped),
  fixed framing — never orbit controls in hero.
- DOM sync: scene emits state via callback; readout/hash text is real DOM (accessible,
  selectable), canvas is `aria-hidden="true"`.
- Still twin: server-rendered inline SVG of the same gate + 3 cards + PASS readout sits
  underneath; canvas cross-fades in over it (400ms) only after first frames render.
  Reduced-motion / Save-Data / no-WebGL / software renderer → SVG twin stays, no canvas at all.
- Pause when off-screen (`IntersectionObserver`) and on `visibilitychange`; delta-time motion.

## 3. Motion system (timings + easings)

One easing family, no bounce/spring overshoot anywhere (instruments don't bounce):
- `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)` — entrances, reveals.
- `--ease-inout: cubic-bezier(0.65, 0, 0.35, 1)` — state changes, gate bars, accordion.
- Durations: micro (hover/press) 120ms · UI (tabs, copy feedback) 180ms ·
  reveal 560ms · hero sequence 700ms · gate reject 420ms.

| Animation | Spec |
|---|---|
| Hero entrance | Eyebrow→headline lines (masked, translateY 110%→0, 700ms, stagger 70ms), sub/CTA fade+rise 12px, gate panel clip reveal left→right 800ms. Runs once, content never hidden if JS fails (animate from visible-safe state via `js` class). |
| Scroll reveal | IntersectionObserver, threshold 0.15, translateY 16px + opacity, 560ms ease-out, stagger 60ms within a group, once only. |
| Magnetic CTA | Primary button only, pointer-fine only: translate ≤4px toward cursor, lerp 0.18/frame; label moves 40% of button. Reset on leave 180ms. |
| Button hover | Border `--line`→`--line-strong` + bg shift, 120ms. Press: translateY(1px). No scale. |
| Copy install command | Click → icon swaps to check, label `Copied` 1600ms, mono tick. |
| Terminal typing | Hero terminal types `mcpgate lock` once at 28ms/char, then output lines stagger 90ms; hash line highlights `--pass`. Not looped. |
| Rules table row hover | bg `--bg-raised`, left index turns `--text`, 120ms. Severity chips are flat text+dot, no pills with glow. |
| Playground verdict | On scan: findings rows stagger in 50ms; verdict banner slides down 240ms ease-inout; hash digits scramble-settle 300ms (mono, respects reduced motion = instant). |
| Rug-pull simulation | Diff lines: removed line `--fail` bg tint 8%, added line `--warn` tint; gate readout flips PASS→BLOCKED with 120ms colour crossfade. |
| Marquee | None. Proof strip is static (marquees read as template/AI). |
| Page scroll | Native. No scroll-jacking, no Lenis smoothing (keeps keyboard/find-in-page honest); anchor scroll `scroll-behavior: smooth` only when motion allowed. |
| Nav | Sticky, bg `--bg` at 88% + 1px bottom hairline after 8px scroll; no blur-heavy glass (max `backdrop-filter: blur(8px)`). |

Reduced motion (`prefers-reduced-motion: reduce`): all reveals instant/visible, no typing,
no magnetic, no scramble, Three.js not mounted (SVG twin), gate loop replaced by static
PASS state with a "Simulate rug pull" button that swaps state without animation.
Also honour a visible pause control for the hero loop (WCAG 2.2.2) — small mono `❚❚ pause`
toggle in the readout bar.

## 4. Component list (Astro)

Static (zero JS): `Nav`, `HeroCopy`, `InstallCommand` (tiny inline script for copy),
`ProofStrip`, `Pipeline` (01 Extract / 02 Lock / 03 Scan / 04 Gate CI — TokenLock sibling),
`RulesTable` (rule, severity, example caught, OWASP ref), `CliReference` (commands table),
`ComparisonTable` (honest vs Snyk mcp-scan / DatOps — pinning exists, we win on local lockfile+CI diff),
`Pricing` (OSS $0 MIT / Team planned, labelled planned), `Faq` (native `<details>`, styled),
`Footer`.
Islands (only these hydrate): `GateScene` (Three.js, `client:visible`, dynamic import),
`Playground` (paste tools JSON → lock/scan/simulate rug pull, `client:visible`),
`Reveal` (one shared IO script, not per-component hydration).
Icons: inline SVG sprite, 16px, 1.5px stroke — lock, gate, hash, scan, shield-check, terminal, copy, check, cross, arrow-right.

## 5. Performance budget

- Astro static output; total JS excluding Three chunk ≤ 35KB gzip; Three chunk lazy
  (`client:visible` + dynamic `import()`), never in initial bundle, loaded on idle/visible.
- LCP = hero headline/poster SVG (canvas is not LCP); target LCP < 1.8s mid-tier mobile,
  CLS 0 (fixed aspect-ratio gate panel), INP < 200ms.
- Fonts: 3 families subset woff2, ≤ 90KB total, preload display+body only.
- Three: DPR cap 1.75 desktop / 1.5 mobile, ≤ 30 draw calls (instanced cards),
  adaptive: if <25fps sustained 2s → DPR 1 → still slow → swap to SVG twin.
  No textures/models/HDR to download; scene is procedural.
- Images: none raster except OG image; everything else SVG/CSS/Three.
- Budget gate in CI: fail build if initial JS > 50KB gzip or hero poster missing.

## 6. Mobile behaviour

- ≤860px: hero stacks — copy, install command (full-width, horizontally scrollable mono),
  gate panel below at 4:3 aspect, lanes reduce 3→2, card count halved, DPR 1.5.
- Tables → stacked rows with mono labels (no sideways scroll except code blocks).
- Touch targets ≥44px; magnetic/hover effects disabled (`hover: hover` media guard);
  playground textarea 16px font (prevents iOS zoom), verdict sticky above keyboard area.
- Nav collapses to wordmark + GitHub + CTA; section links move to footer.

## 7. Accessibility

- Contrast: body ≥7:1, captions ≥4.5:1, state colours never the only signal
  (PASS/BLOCKED text + icon + colour). Focus: 2px `--text` outline, offset 2px, visible on all interactives.
- Canvas `aria-hidden`, readout is live DOM (`aria-live="polite"` for verdict changes only,
  not per-card). Playground results in a real list/table with headings.
- Full keyboard path: skip-link, logical tab order, `<details>` FAQ, buttons not divs.
- Reduced motion + pause control as above; no autoplay audio/video; no flashing >3/s.
- Semantic landmarks, one H1, alt/aria-labels on icon buttons, `lang="en"`.

## 8. Anti-AI-feel checklist (reject the build if any appear)

Gradient text/backgrounds · glowing orb/blob/particles · sparkle/emoji icons · glass cards ·
purple-blue palette · rounded-3xl everything · generic "Supercharge your workflow" copy ·
invented logos/testimonials/metrics · three identical feature cards with icons ·
centered hero with badge pill · stock illustration. Instead: hairlines, mono data,
real fixture numbers, the gate doing the actual product behaviour, honest "planned" labels.
