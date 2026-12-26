# 01 — TokenLock Design DNA Audit → MCPGate Spec

Source studied: https://tokenlock-mujtaba.vercel.app (homepage, full text extraction,
crawled 2026-12-26) and https://tokenlock-mujtaba.vercel.app/studio (Studio page).
Method note: text extraction gives structure, copy, tables, labels and filenames
reliably; it does **not** give pixels. Everything below is tagged
**[observed]** (present in the extracted page) or **[inference]** (my design
judgement for MCPGate, not a claim about TokenLock's actual CSS).

---

## 1. What TokenLock actually is (observed)

- Product line: "Design Token & Component Contract Enforcement" — open-source
  CLI, stdio MCP server, local Studio workbench, GitHub Action. MIT.
- Core mechanism, repeated everywhere: extract → canonical JSON snapshot →
  **SHA-256 lockfile** (`tokens.lock.json`) → CI exits non-zero on drift →
  SARIF 2.1.0 / JSON / PR Markdown reports.
- It already speaks MCP: "9 tools · 5 resources · 2 prompts", stdio server for
  Cursor / Claude Code / Codex, `.cursor/mcp.json` config shown verbatim.
  → MCPGate is a natural sibling: TokenLock locks the *design contract* an
  agent reads; MCPGate locks the *tool contract* an agent reads. Same verb
  (lock), same artifact (`.lock.json`), same gate (CI non-zero exit).

## 2. Layout / section order (observed)

Homepage runs in this exact order — it is a spec sheet, not a marketing funnel:

1. **Hero**: one imperative claim — "Lock your design system before agents
   drift it." — then a 2–3 line mechanism subhead naming the inputs
   (CSS variables, Tailwind v4 `@theme`, TS props), the artifact
   (SHA-256 lockfile) and the failure it catches, ending "before merge."
2. **CLI line as the CTA**: `tokenlock init --dir .` — the install command
   *is* the call to action, not a "Get started" button.
3. **Stat strip**: `LOCK 0b6168dd7e8d · TOKENS 48 · MCP 9 tools · 5 resources
   · 2 prompts · LICENSE MIT` — mono, uppercase labels, real numbers, a real
   (truncated) hash. Proof before persuasion.
4. **Code specimen**: a numbered code block (lines 10–20) showing the exact
   drift being caught in situ. The hero visual is *evidence*, not decoration.
5. **Numbered pipeline 01–04**: Extract → Lock → Serve MCP → Gate CI. Each
   step: 2-digit mono index, one-word verb title, 2-line technical
   description, and a mono artifact footer (`tokenlock.config.json`,
   `tokens.lock.json · DESIGN.md`, `tokenlock mcp`, `tokenlock.sarif.json`).
6. **Fixture dry-run**: labelled `fixtures/demo-app` + "dry-run", "Pre-fix
   fixture snapshot · 4 source files scanned", then a score line
   (Drift score 31/100, Errors 14, Warnings 9, Auto-fixable 9, Contrast
   fails 6). Honestly framed as a fixture, not a customer result.
7. **Rules table**: columns Rule / Default / Example caught / Replacement /
   Autofix. Rule names are kebab-case identifiers (`raw-color`,
   `fabricated-var`, `unknown-prop`); severity is `error`/`warn`; examples
   are literal code (`border-[#2d343d]`); fixes show the exact replacement
   plus a measured value (`border-border (ΔE 1.44)`).
8. **Component blueprint card**: "Data Table" with slug, description,
   "States & coverage" chip row (loading / empty / error / focus / dark /
   light / responsive), "Bound tokens" chip row of CSS vars, install command,
   and an implementation note (native `<table>`, `scope="col"`,
   `tabular-nums`).
9. **Config block**: "Verified open registries", `registry.offline: true`,
   full `.cursor/mcp.json` JSON shown verbatim.
10. **Comparison table**: Capability × 5 named competitors, cells are
    Yes/No/Native/AST check/Docs only — specific, falsifiable, no checkmark
    theatre.
11. **Pricing, 3 tiers, status-honest**: Open Source CLI & Studio
    ("available", $0, MIT) / Team CI ("planned", $29 per repo/month) /
    Enterprise ("contact", Custom). Each tier carries a status label;
    planned features are described as planned. The middle tier's CTA is
    "Use OSS GitHub Action" — it sends you to the free thing that exists.
12. **Technical FAQ**: real engineer questions ("Does the MCP server corrupt
    stdout with logs?", "How safe is `tokenlock fix`?") with precise answers
    (stdout reserved for JSON-RPC 2.0 frames, `isError: true`, `maxDeltaE`
    default 12, `--dry-run` first). Note: the page repeats two FAQ items in
    a second FAQ block — a flaw MCPGate should **not** copy.
13. **Studio page** (`/studio`): an inspector, not a dashboard toy — Overview
    with score `— / 100` and "Awaiting scan" empty state, Errors / Warnings /
    Auto-fixable / Contrast fails counters with plain-language captions
    ("Blocking violations", "Non-blocking drift"), "Violations by rule" and
    "Top affected files" tables with honest empty states ("No scan data
    available."), and a **Lockfile integrity** panel: Locked SHA-256 vs
    Current SHA-256 vs Status "0 added / 0 removed / 0 changed".

## 3. Typography & label system

- **[observed]** Three text registers, strictly separated:
  1. Display/headline register: short imperative sentences, sentence case,
     full stop included ("Lock your design system before agents drift it.").
  2. Body register: dense technical prose, no hype adjectives; every claim
     carries a mechanism or a number.
  3. Mono register: CLI commands, filenames, hashes, rule ids, config keys,
     stat labels (uppercase), section indices (`01`–`04`), severity words.
- **[observed]** Numbers are tabular and specific (48 tokens, ΔE 1.44,
  2.98:1, 31/100). Nothing is rounded into marketing ("thousands of…").
- **[inference]** Typefaces: extraction can't confirm the actual fonts.
  The feel to match is a grotesque sans for display/body + a true mono for
  the technical register. MCPGate spec in §6.

## 4. Color (inference, anchored on observed tokens)

- **[observed]** Token names on the page: `--bg-surface`, `--bg-elevated`,
  `--text-primary`, `--text-secondary`, `--border-subtle`, `--status-danger`,
  `--radius-md`; example values `border-[#2d343d]` (a blue-grey ink) and an
  accent resolved to `#00add9` (cyan) in the FAQ example; `text-muted` class.
  So: dark surface system, hairline subtle borders, one status-danger, a
  cyan-ish accent in examples. Exact page palette is **not** observable from
  text — do not claim otherwise.
- **[inference]** MCPGate should sit in the same family (near-black blue-grey
  surfaces, off-white text, hairlines) but shift the signal color from
  TokenLock's cyan toward a **gate green** (pass/approved) with amber/red
  reserved strictly for warn/block states. Color = status, never decoration.

## 5. Copy tone (observed) — rules for MCPGate

- Verb-first headline naming the enemy action: "Lock X before Y drifts it."
  → MCPGate equivalent shape: "Lock every tool your agent trusts. Block the
  one that changes." (final copy is the builder's call; keep the shape).
- Mechanism over benefit: name the artifact (`mcp.lock.json`), the hash
  (SHA-256), the exit behaviour (non-zero), the report formats
  (SARIF 2.1.0, JSON, PR Markdown).
- Honesty labels everywhere: `available` / `planned` / `contact`,
  "fixtures/demo-app dry-run", "Awaiting scan", "No scan data available."
  Never present a fixture as a customer, never present planned as shipped.
- Safety copy is precise about limits: autofix only when unambiguous,
  `--dry-run` first, stdout reserved for protocol frames. MCPGate must be
  equally precise: pinning catches *definition drift*, not a malicious
  server that was poisoned on day one; scanning is heuristic, not proof.
- No emoji, no sparkles, no "AI-powered", no superlatives. The page's most
  emotional word is "drift". Keep it that way.

## 6. Concrete MCPGate spec (follow this)

### Palette [inference — sibling to TokenLock, not a copy]
| Token | Hex | Use |
|---|---|---|
| `--bg` | `#0A0C0E` | page background |
| `--bg-surface` | `#101418` | panels, tables |
| `--bg-elevated` | `#161C22` | code blocks, playground |
| `--border-subtle` | `#232B33` | hairlines (1px, everywhere) |
| `--border-strong` | `#33404B` | focus, active row |
| `--text-primary` | `#E8ECEF` | headlines, body |
| `--text-secondary` | `#9AA6B2` | subheads, captions |
| `--text-muted` | `#6B7785` | labels, footnotes |
| `--signal` (pass/locked) | `#2FBF71` | locked state, pass, primary CTA |
| `--status-warn` | `#E8A33D` | warn severity only |
| `--status-danger` | `#E5484D` | block / rug-pull / error only |
| `--accent` (links, code keys) | `#3BA7C4` | sparing; nods to TokenLock cyan |

Flat fills only. No gradients, no glow, no glassmorphism, no drop-shadow
bloom. Depth comes from hairlines + surface steps, exactly like the token
names TokenLock itself publishes.

### Type [inference]
- Display/body: **Space Grotesk** (display) + **Inter** (body) — or Inter
  alone with tight tracking; pick one pairing and commit.
- Mono: **IBM Plex Mono** or JetBrains Mono for CLI, hashes, rule ids,
  labels, table code cells.
- Scale: hero 56–72px / 1.02 / -0.02em; H2 32–40px; H3 20px; body 16–17px /
  1.6; small 14px; mono labels 11–12px uppercase +0.08em tracking; code
  13–14px. `tabular-nums` on every number column (TokenLock does this —
  observed).

### Spacing & shape [inference]
- 4px base grid; section padding 96–128px desktop, 64px mobile; content
  max-width ~1200px; table cell padding 12–16px.
- Radius small and consistent: 6px controls, 10px panels (`--radius-md`
  spirit). No pill-everything, no 24px+ blob cards.
- Hairline dividers between every section; numbered section indices in mono
  (`01 — Inspect` style) carried over from TokenLock's pipeline.

### Components to build (mapped 1:1 from TokenLock DNA)
1. **Top bar**: wordmark `MCPGate` + mono version tag, links (Rules, CLI,
   Studio/Playground, Pricing, FAQ), one CTA = the CLI command or
   "Open playground". Sibling link: "From the maker of TokenLock" → the
   TokenLock URL (user supplied it; it's his own product).
2. **Hero**: imperative headline, mechanism subhead, CLI line with
   copy button (`npx mcpgate lock --config .cursor/mcp.json` shape), stat
   strip (`LOCK <hash> · TOOLS n · RULES n · SARIF 2.1.0 · LICENSE MIT` —
   real values from the shipped code only), and a **code specimen**: a
   `tools/list` JSON excerpt with the poisoned description line highlighted
   and annotated — evidence, not decoration.
3. **Three.js hero visual**: a gate/lattice of tool nodes (points + hairline
   links forming a portal/grid), flat signal-green on near-black, slow
   parallax, and a state flip to danger-red when the playground simulates a
   rug pull. No orb, no blob, no rings, no particles-for-vibes; the scene
   must read as a *checkpoint*, and must degrade to a static frame with
   `prefers-reduced-motion` and on low-power devices.
4. **Pipeline 01–04**: Inspect (read `tools/list`, full descriptions incl.
   nested parameter text) → Lock (canonical JSON, SHA-256, `mcp.lock.json`)
   → Scan (poisoning/shadowing/secret-pattern rules) → Gate (CI non-zero
   exit, SARIF/JSON/PR Markdown). Each with mono artifact footer, TokenLock
   style.
5. **Live playground** (the Studio sibling): paste tools JSON → Lock button
   → hash + per-tool hashes; "Simulate rug pull" mutates a description →
   verify fails, diff table shows added/removed/changed exactly like
   TokenLock Studio's integrity panel (Locked SHA-256 vs Current SHA-256 vs
   status counts); scan findings table with severity. Runs 100% in-browser;
   say so ("nothing leaves this tab") — that is a trust feature, state it.
6. **Rules table**: Rule / Severity / Example caught / Action. Kebab-case
   ids (`hidden-instruction`, `credential-path`, `tool-shadowing`,
   `schema-widened`, `description-drift`…), literal example strings, action
   = `block` / `warn` / `review`. Mirror TokenLock's columns.
7. **Threat coverage strip**: OWASP MCP Top 10 ids (MCP03 tool poisoning
   etc.) mapped to rules — only claim coverage the code actually implements.
8. **Comparison table**: honest cells vs named alternatives (Snyk
   agent-scan, DatOps-style pinning, manual review). "Yes / No / Partial"
   with specifics; never claim a competitor lacks something it has.
9. **Pricing**: OSS CLI $0 MIT "available" / Team "planned" with price /
   Enterprise "contact" — same status-label honesty as TokenLock. Planned
   tier CTA points at the OSS thing that exists.
10. **Technical FAQ**: stdout discipline, what pinning does *not* catch,
    false positives, monorepo/multi-server config, how canonicalisation
    handles key order. One FAQ block only (fix TokenLock's duplication).
11. **Footer**: mono, minimal — license, lockfile format version, sibling
    link to TokenLock, no newsletter box, no social icon row theatre.

### Motion [inference — "best animations" without AI feel]
- Masked line reveals on headlines (clip-path/translateY, 600–800ms,
  ease-out-expo), hairlines that draw in (scaleX), stat numbers that count
  up once, hash text that scrambles→settles on Lock, table rows staggering
  30ms, pipeline index numbers ticking. Magnetic hover on the primary CTA,
  subtle (≤4px). Scroll-linked Three.js camera drift, capped.
- Everything `prefers-reduced-motion` safe; no animation blocks reading;
  no looping decorative motion except the slow hero lattice.

## 7. Avoid list (zero AI feel)

- Gradients (esp. purple/blue), glow, sparkles, emoji icons, glass cards,
  floating 3D blobs/orbs/rings, generic "dashboard in a browser frame"
  mockups, stock-photo people, checkmark-icon feature grids, "supercharge /
  unleash / revolutionize" copy, fake logos/testimonials/metrics, rounded-
  everything pastel SaaS look, lorem-ish rule names, severity shown only by
  color (always pair with text label).
- Don't copy TokenLock's duplicated FAQ, don't reuse its exact headline,
  don't claim its numbers (48 tokens, 9 tools) as MCPGate's.
- Don't overclaim security: pinning ≠ safety, scan ≠ proof. TokenLock's
  credibility comes from stating limits; MCPGate lives or dies the same way.

## 8. One-line brief for the builder

Build MCPGate as TokenLock's sibling spec sheet: near-black hairline grid,
grotesque + mono, imperative copy, CLI-as-CTA, stat strip with a real hash,
01–04 pipeline, evidence code specimen, rules table, honest pricing/FAQ —
with a flat green gate-lattice in Three.js and a working in-browser
lock/scan/rug-pull playground as the centrepiece.
