# MCPGate — Competitor Research (checked 26 Dec 2026)

## Bottom line first (honest)

MCPGate does **not** enter an empty market, and the site must never say
"zero competitors" or "first lockfile for MCP". By late 2026 every core
MCPGate ingredient already exists somewhere:

- **Scanning tool descriptions for poisoning** — Snyk Agent Scan (ex-Invariant
  mcp-scan) and Cisco's mcp-scanner both do this, free and open source.
- **SHA-256 pinning / rug-pull detection** — Invariant's original mcp-scan had
  built-in tool pinning via hashing; DatOps pins canonical tool sets by
  SHA-256 and quarantines on change.
- **Lockfile + CI gate + SARIF + GitHub Action** — small OSS projects
  (Lockward, MCPSonar, Asa, mcpx) already ship exactly this combination.
- **Runtime gateway / governance** — Scalekit, Runlayer and DatOps sell
  identity, policy and audit control planes; MCPGate cannot and should not
  pretend to compete there.

MCPGate's defensible wedge is narrower and real: **TypeScript/npm-native,
browser-first (paste a `tools/list` response, get a lockfile and a diff with
zero install and zero upload), deterministic explainable rules, and pairing
with TokenLock's existing lockfile/CI/SARIF design language.** That is a UX
and ecosystem wedge, not a capability monopoly. Copy on the site should say
exactly that.

---

## 1. Snyk Agent Scan (formerly Invariant Labs mcp-scan)

- **What it does:** Open-source CLI (Apache-2.0) that auto-discovers agent
  configs (Claude Code/Desktop, Cursor, Windsurf, VS Code, Copilot, Gemini
  CLI, Codex and more), inventories MCP servers and agent skills, starts
  stdio servers / connects to remote ones to fetch tool descriptions, and
  scores risks: prompt injection in tool descriptions, tool poisoning,
  private-data exposure, destructive capabilities, malicious skill code,
  hard-coded secrets. `inspect` mode lists components without analysis.
  Background/MDM mode reports fleet results to Snyk Evo.
  Sources: https://ragspaces.com/blog/snyk-agent-scan-review ·
  https://www.reef-sentinel.net/d/141
- **Pricing:** Free with a Snyk account + `SNYK_TOKEN`, subject to a daily
  usage limit on the free tier; higher limits / fleet features are commercial
  via Snyk Evo. Source: https://zairalabs.ai/guide/tools/snyk-agent-scan/
- **Lockfile / pinning:** The original Invariant mcp-scan shipped built-in
  **Tool Pinning** (tool hashing) to detect rug pulls
  (https://invariantlabs.ai/blog/introducing-mcp-scan). Whether current Snyk
  Agent Scan exposes a committable lockfile / verify-diff workflow is
  **unknown** from public docs checked — its documented flow is
  discover → scan → risk score, with `--json` and `--ci` exit codes.
- **CI / SARIF:** `--ci` flag returns failing exit codes and `--json` gives
  structured output, but output is documented as **experimental**; no SARIF
  output or official GitHub Action was found in sources checked.
  Sources: https://theowf.org/viewtopic.php?t=6605 ·
  https://ragspaces.com/blog/skill-scanner-vs-snyk-agent-scan
- **Gaps MCPGate can use:** Requires an account/token; tool descriptions and
  skill content are sent to Snyk's analysis API (not fully local); Python/uv
  install, no npm package; scanning executes/connects to the servers in your
  config (consent prompt; `--dangerously-run-mcp-servers` in CI); no browser
  playground; no human-readable committed lockfile diff as the headline flow.

## 2. Invariant Labs (origin of mcp-scan; now part of Snyk)

- **What it does:** Invariant named/disclosed tool poisoning (Apr 2025) and
  built mcp-scan: static scan of installed MCP servers for tool poisoning,
  rug pulls, cross-origin escalation/tool shadowing and prompt injection,
  plus a runtime **proxy** mode enforcing guardrail policies (PII/secrets
  blocking, tool restrictions, custom policies) on live MCP traffic.
  Analysis combined local checks with the Invariant Guardrails API; tool
  names/descriptions were shared with invariantlabs.ai.
  Sources: https://invariantlabs.ai/blog/introducing-mcp-scan ·
  https://awesome.ecosyste.ms/projects/github.com%2Finvariantlabs-ai%2Fmcp-scan
- **Pricing:** mcp-scan was open source/free; Guardrails platform was
  early-access/commercial. Current standalone pricing: **unknown** (the tool
  now lives on as Snyk Agent Scan; Snyk acquired Invariant's mcp-scan in
  June 2025 — https://www.agentbeam.com/compare/snyk-agent-scan).
- **Lockfile / pinning:** Yes — built-in tool pinning via hashing to catch
  post-approval description changes. This is the direct ancestor of
  MCPGate's `mcp.lock.json` idea; credit it on the site, don't claim novelty.
- **CI / SARIF:** Unknown / not documented in sources checked.
- **Gaps:** Standalone Invariant offering effectively absorbed into Snyk;
  API-dependent analysis; proxy mode is heavier than a lockfile gate.

## 3. Cisco AI Defense — mcp-scanner

- **What it does:** Open-source Python scanner (Apache-2.0) combining three
  engines — YARA rules, LLM-as-a-judge, and the Cisco AI Defense inspect API
  — over tools, prompts, resources and server instructions. Also:
  behavioural source-code scanning, vulnerable-package scanning
  (pip-audit), readiness checks, VirusTotal binary lookups, REST API server
  mode, and **static/offline scanning of pre-generated JSON** for CI and
  air-gapped use. Source: https://cisco-ai-defense.github.io/docs/mcp-scanner
- **Pricing:** Scanner free/OSS. YARA engine needs no key; LLM analyzer needs
  a provider key (or local LLM); Cisco AI Defense API is commercial
  (price **unknown** from sources checked).
- **Lockfile / pinning:** No committable lockfile / approved-baseline diff
  found in sources checked — it is a point-in-time scanner, not a
  change-approval gate. (Mark "not documented", not "No", if unsure.)
- **CI / SARIF:** Static JSON mode is explicitly pitched for CI/CD; SARIF
  output for mcp-scanner itself **unknown** (Cisco's separate Skill Scanner
  does emit SARIF — don't conflate the two on the site).
- **Gaps:** Python-only, heavy multi-engine setup, best results need API/LLM
  keys, no browser playground, no lockfile-diff workflow, enterprise-vendor
  feel rather than indie-devtool feel.

## 4. DatOps

- **What it does:** Hosted agent control plane (identity, scoped access,
  signed audit trail). For connected third-party MCP servers it scans tool
  names/descriptions/parameters for hidden instructions (5 categories,
  23 patterns), **pins the tool set by SHA-256** (canonical, order-insensitive),
  re-checks every 6 hours plus at registration/discovery/task-load, and
  **quarantines** the server (zero tools) on hash mismatch until an admin
  re-approves by submitting the reviewed hash; events go to SIEM.
  Sources: https://www.datops.ai/pages/blog/catching-an-mcp-rug-pull ·
  https://www.datops.ai/pages/features/mcp-tool-servers
- **Pricing:** No public prices; packages (Essentials/Business/Enterprise)
  quoted after a pilot; 90-day pilot promoted; free SDK/Trust API start for
  developers. Source: https://www.datops.ai/pages/pricing
- **Lockfile / pinning:** Pinning yes (server-side, platform-managed) — but
  no repo-committed lockfile you own/diff in a PR; approval lives in DatOps.
- **CI / SARIF:** Not a CI tool; SIEM export and audit evidence instead.
  SARIF: unknown/not applicable.
- **Gaps:** Enterprise sales motion, hosted control plane (your agents run
  through it), no OSS CLI, no self-serve price, no browser playground.
  MCPGate is the opposite shape: local, repo-owned, free.

## 5. Scalekit (AgentKit + Agent Gateway)

- **What it does:** Identity-first MCP gateway, not a scanner. Per-user
  connected accounts with credentials in a vault the agent never holds,
  Virtual MCP servers exposing only allowlisted tools per role, short-lived
  read-only session tokens, per-tool scope, approval for writes, audit/SIEM.
  Their own writing is explicit that vetting/pinning descriptions stays with
  you — Scalekit limits blast radius, it does not audit tool definitions.
  Sources: https://www.scalekit.com/blog/vet-third-party-mcp-servers ·
  https://www.scalekit.com/blog/mcp-tool-poisoning
- **Pricing (public):** AgentKit Free $0 (10k tool calls/mo), Growth
  $99/mo (100k calls), Scale $699/mo (500k calls), Enterprise custom.
  Agent Gateway Free $0 (≤5 users), Growth $99/mo + $10/extra user.
  Sources: https://docs.scalekit.dev/agentkit/agent-gateway/plans-and-limits/ ·
  https://www.revoyant.com/product/scalekit
- **Lockfile / pinning:** No definition pinning/lockfile found; allowlists
  are by tool name/role, which their own blog notes a rug pull defeats.
- **CI / SARIF:** No (runtime gateway; logs/SIEM on higher tiers).
- **Gaps:** Solves credentials/scope, not definition integrity; hosted
  dependency; per-call pricing. Complementary to MCPGate, not a substitute —
  site copy can say "use a gateway for credentials, a lockfile for
  definitions" without disparaging them.

## 6. Runlayer (enterprise gateway, for context)

- **What it does:** Managed MCP gateway + control plane: curated registry,
  SSO/SCIM, per-call policy and audit, ToolGuard ML models scanning tool
  definitions/calls/outputs for poisoning and injection, shadow-AI discovery
  via MDM endpoint agent. Source: https://ooligo.com/en/tools/runlayer/
- **Pricing:** No public price, no free tier/self-serve; demo-led enterprise
  deals. Source: https://runoperators.com/resources/runlayer-alternative/
- **Lockfile / CI / SARIF:** Registry approval workflows, but no repo
  lockfile, CI gate or SARIF found in sources checked.
- **Gap:** Everything MCPGate is not — closed, enterprise, in the request
  path. Mention only to show the market is real and funded; don't compare
  feature-by-feature as if same category.

## 7. Small OSS lockfile tools — the real head-to-head

These matter most, because they already ship MCPGate's exact headline combo.
All facts below are from their public repos/pages; maturity/stars are small
and fast-moving, so re-check before publishing numbers.

### Lockward (Go, Apache-2.0)
Pins skills, MCP servers, hooks and rules files across Claude Code/Cursor/
Codex/Gemini CLI/etc. into `lockward.lock`, offline, no account, no LLM;
`verify --format text|json|sarif`, GitHub Action (Marketplace-listed) that
verifies Sigstore signature, writes job summary and uploads SARIF;
CycloneDX AI-BOM output. Broader than MCPGate (whole agent supply chain),
Go binary, no browser playground found.
Source: https://github.com/Breaktroughf1/lockward

### MCPSonar (Python, self-hosted)
Pins every tool definition (name/title/description/inputSchema/outputSchema/
annotations, SHA-256, key-order-insensitive), diffs each `tools/list`,
holds changes for human review, flags poisoning patterns; continuous
self-hosted monitor (SQLite, no cloud) **and** CI lockfile
(`mcp-tools.lock.json`, exit 1 on drift) + GitHub Action + SARIF 2.1.0.
Closest single competitor to MCPGate's full pitch. Python/pip, monitor-first
UX, no browser playground found.
Source: https://github.wizhauntedhouse.com/alefra93/MCPSonar

### Asa / asa-gateway (Python, Apache-2.0)
Runtime policy gateway + `asa.lock.json` SHA-256 tool pinning, taint
firewall, HITL approval tokens, HTTP/stdio proxies, pre-flight scanner with
SARIF 2.1.0 + SIEM export, GitHub Action. Much heavier scope than MCPGate;
Python. Source: https://pypi.org/project/asa-gateway/

### mcpx (Go, MIT)
One-binary gateway + scanner: 15 fixed rules (hidden unicode, prompt
injection, exfiltration, tool shadowing, rug pull via `--baseline` hash
pinning, unpinned package, insecure transport…), text/JSON/SARIF output,
`--fail-on` CI gate, GitHub Action, no account/API key/LLM. 0.x project.
Source: https://github.com/rohitgollarahalli/mcpx

**Takeaway:** "lockfile + verify + SARIF + Action" is table stakes in this
niche already. MCPGate must win on distribution and experience, not on
existing.

---

## Honest differentiation for MCPGate (solo OSS CLI + Astro site)

What MCPGate can truthfully claim (once shipped — label roadmap items as
planned on the site):

1. **Browser-first, zero-install playground.** Paste a `tools/list` JSON,
   generate `mcp.lock.json`, simulate a rug pull, see the diff — entirely
   client-side, nothing uploaded. None of the tools above offer this;
   Snyk/Cisco need installs + keys, DatOps/Scalekit/Runlayer need accounts
   and sales/pilot flows, Lockward/MCPSonar/mcpx are terminal-only.
2. **TypeScript / npm-native.** The JS/TS agent ecosystem (Cursor, Claude
   Code, Vercel AI SDK, LangChain.js) gets `npx mcpgate` in the toolchain it
   already uses. Incumbents are Python (Snyk, Cisco, MCPSonar, Asa) or Go
   (Lockward, mcpx).
3. **No account, no token, no upload, deterministic rules.** Every finding
   cites the exact rule and the exact text that matched — reproducible in
   CI, reviewable in a PR. Contrast Snyk (token + API analysis + daily
   limit + experimental output) without naming-and-shaming: just state
   MCPGate's properties.
4. **Diff-first UX.** The product is the review moment: what changed, where,
   how risky, approve or block — rendered beautifully in browser and as PR
   Markdown/SARIF. Scanners output scores; gateways output logs; MCPGate
   outputs a decision.
5. **TokenLock pairing.** Same lockfile DNA, same CI/SARIF conventions, one
   mental model for design tokens *and* tool definitions. A real, if modest,
   suite advantage no competitor above has.
6. **Scope honesty as a feature.** MCPGate pins definitions; it does not
   sandbox servers, broker credentials, or judge runtime behaviour — and the
   site says so, pointing to gateways (Scalekit/Runlayer) and scanners
   (Snyk/Cisco) for those layers. In security tooling, stated limits build
   more trust than feature sprawl.

What MCPGate must **not** claim: first/only MCP lockfile, zero competitors,
"blocks all rug pulls" (pinning catches definition drift, not a swapped
implementation behind identical definitions — Scalekit's own analysis makes
this point: https://www.scalekit.com/blog/mcp-tool-poisoning), enterprise
governance, runtime enforcement (unless a proxy actually ships), or
detection rates that were never measured.

Suggested positioning line (honest + sharp):
*"Snyk scans it. Gateways govern it. MCPGate locks what you approved — and
shows you the diff when it changes."*

---

## Site-ready comparison table (verified cells only; "—" = not documented)

Legend: ✅ verified present · ❌ verified absent/not the product's job ·
— not documented in public sources checked (26 Dec 2026). MCPGate column
describes the v0.1 target; only publish ✅ for what actually ships.

| Capability | MCPGate (v0.1 target) | Snyk Agent Scan | Cisco mcp-scanner | DatOps | Scalekit | Lockward | MCPSonar |
|---|---|---|---|---|---|---|---|
| Type | OSS CLI + web playground | OSS CLI + SaaS analysis | OSS CLI/REST | Hosted control plane | Hosted gateway | OSS CLI | OSS monitor + CLI |
| Price | Free (MIT) | Free w/ token, daily limit; Evo paid | Free OSS; API/LLM keys extra | Quote / pilot | $0–$699/mo, Enterprise custom | Free (Apache-2.0) | Free (OSS) |
| Account / token required | No | Yes (`SNYK_TOKEN`) | No for YARA; keys for API/LLM | Yes | Yes | No | No |
| Tool descriptions leave your machine | No (local/browser) | Yes (Snyk API) | Only if API/LLM engine used | Yes (hosted) | n/a (gateway) | No (offline) | No (self-hosted) |
| Poisoning / injection scan | ✅ deterministic rules | ✅ scored risks | ✅ YARA + LLM + API | ✅ 23 patterns | ❌ (blast-radius only) | — (change detection focus) | ✅ heuristics |
| SHA-256 definition pinning | ✅ | — (ex-Invariant pinning; current lockfile undocumented) | — | ✅ server-side | ❌ | ✅ | ✅ |
| Committed lockfile in your repo | ✅ `mcp.lock.json` | — | — | ❌ (platform-held) | ❌ | ✅ `lockward.lock` | ✅ `mcp-tools.lock.json` |
| Verify / diff with exit codes | ✅ | `--ci` exit codes, experimental JSON | Static JSON mode for CI | ❌ (quarantine + SIEM) | ❌ | ✅ | ✅ |
| SARIF output | ✅ (target) | — | — | — | ❌ | ✅ | ✅ |
| GitHub Action | ✅ (target) | — | — | ❌ | ❌ | ✅ Marketplace | ✅ |
| Browser playground, zero install | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Runtime proxy / enforcement | ❌ (by design) | Guard hooks (separate) | ❌ | ✅ | ✅ | ❌ | Monitor + hold |
| Credential brokering / per-user auth | ❌ (by design) | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ |
| Language / install | TypeScript, `npx` | Python, `uvx`/binary | Python, `uv` | Hosted | Hosted + SDKs | Go binary | Python, `pip` |

Notes for whoever builds the site section:
- Keep the "—" cells as "—" with a footnote ("not documented in public
  sources, checked Dec 2026"), never render them as ❌.
- Link each competitor name to its source above; linking out is a trust
  signal and keeps the table defensible.
- If MCPGate v0.1 ships without SARIF or the Action, flip those cells to
  "Planned" before publishing — the table's credibility is the point.
