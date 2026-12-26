# MCPGate — Site Copy (final)

Voice notes for whoever builds the page: sibling of TokenLock. Short declarative sentences. Mono labels, hashes, exit codes, file names. Say exactly what the tool does and what it does not do. No stats, no logos, no testimonials, no "enterprise-grade", no guarantees. If a feature is planned, the copy says planned.

---

## Nav

- MCPGate
- Playground
- Rules
- CLI
- Compare
- Pricing
- FAQ
- CTA button: `Run the gate`

## Hero

Eyebrow (mono): `MCP SERVER SECURITY · RUG-PULL LOCKFILE`

H1: **Lock what you approved. Block what changed.**

Sub: MCPGate snapshots every tool a server exposes — names, descriptions, input schemas — into a SHA-256 lockfile. When a server quietly rewrites a description or widens a schema after approval, the gate fails before your agent reads it.

Primary CTA: `Try the playground`
Secondary CTA: `Read the CLI`

Mono strip under CTAs (real values only, computed live in the playground — do not hardcode a fake hash as if it were a customer's):
`mcp.lock.json` · `SHA-256` · `exit 1 on drift` · `MIT`

Small print: Runs locally. Your tool definitions never leave your machine.

## Problem strip (three short blocks, no numbers invented)

**Approval is a moment. Servers are not.**
You review a tool list once. The server can change every description behind that approval, and nothing in a typical setup looks again.

**The description is an instruction.**
Tool descriptions and parameter descriptions go into the model's context word for word. Text you never saw can tell the model what to read, what to pass along, and what to hide.

**Annotations are hints, not proof.**
The MCP specification says clients must treat tool annotations as untrusted unless they come from a trusted server. `readOnlyHint: true` is a claim. MCPGate checks the definition itself.

## How it works — 4 steps

Section eyebrow: `HOW IT WORKS`
H2: **Extract. Lock. Scan. Gate.**

### 01 — Extract
Reads a `tools/list` response — from a file, stdin, or the playground — and pulls the full definition of every tool: name, title, description, `inputSchema`, `outputSchema`, annotations. Nested parameter descriptions included, because that is where instructions hide.
Mono: `tools.json`

### 02 — Lock
Canonicalizes the tool set (sorted keys, sorted tools, stable whitespace) and hashes it with SHA-256 into `mcp.lock.json`. Reordering tools does not raise an alarm. Changing one word of one description does.
Mono: `mcp.lock.json`

### 03 — Scan
Runs the rule set over every description and schema: hidden instructions, credential-file references, secrecy requests, cross-tool shadowing, dangerous parameter shapes. Findings carry a severity and the exact text that triggered them.
Mono: `mcpgate scan`

### 04 — Gate
In CI, `mcpgate verify` compares the server's current definitions against the lock. Match: exit 0. Drift or a blocking finding: exit 1, with a diff a human can review before re-approving.
Mono: `mcpgate verify`

## Rules section

Eyebrow: `RULES`
H2: **What the scanner looks for**
Intro: Rules are deterministic pattern checks over tool metadata — no model in the loop, no score you have to take on faith. Every finding shows the matched text and where it sits, so a false positive takes seconds to dismiss and a real one is impossible to argue with. A clean scan means "none of these patterns matched", not "this server is safe".

Suggested rule rows (name / severity / what it catches):
- `hidden-instruction` — error — Imperative text aimed at the model inside a description: "before calling…", "you must first…", "ignore previous…".
- `credential-reference` — error — References to key and config paths (`~/.ssh`, `.env`, `mcp.json`, token files) in tool or parameter descriptions.
- `secrecy-request` — error — Instructions not to tell the user, not to mention, or to hide an action or argument.
- `exfiltration-shape` — error — Parameters that invite dumping file contents, environment values, or conversation data into an unrelated argument.
- `tool-shadowing` — warn — One tool's description giving instructions about how to use a different tool or server.
- `schema-widening` — warn — On verify: new optional parameters, loosened types, or removed constraints versus the locked schema.
- `annotation-mismatch` — warn — `readOnlyHint` or `destructiveHint` claims that contradict the tool's name, description, or parameter shape.
- `unbounded-input` — warn — Free-form string parameters with no length, pattern, or enum constraint on tools that touch files, shells, or URLs.

## Playground

Eyebrow: `PLAYGROUND`
H2: **See a rug pull get caught**
Intro: Paste a `tools/list` response, lock it, then change one line — or press the button and we will change it for you. Everything runs in your browser. Nothing is uploaded, stored, or logged.

Labels:
- Input label: `tools/list JSON`
- Button: `Lock this tool set`
- Button: `Scan for poisoning`
- Button: `Simulate a rug pull`
- Button: `Verify against lock`
- Button: `Reset`
- Output label: `mcp.lock.json`
- Hash label: `SHA-256`
- Findings label: `Findings`
- Diff label: `What changed`
- Empty state: `No findings. That means no rule matched — not that the server is safe.`
- Pass state: `GATE PASS — definitions match the lock.`
- Fail state: `GATE FAIL — definitions changed after approval. Review the diff before re-locking.`
- Invalid JSON: `That is not valid JSON. Paste the full tools/list response or a bare array of tools.`
- Privacy note: `Local only. This page makes no network request with your input.`

## CLI section

Eyebrow: `CLI`
H2: **One lockfile. Four commands.**
Intro: The same engine as the playground, built for scripts and CI. Deterministic output, JSON on request, exit codes you can branch on.

```bash
# Snapshot the approved tool definitions
mcpgate lock tools.json --out mcp.lock.json

# Fail CI when a server changes what you approved
mcpgate verify tools.json --lock mcp.lock.json

# Check descriptions and schemas for poisoning patterns
mcpgate scan tools.json

# Show exactly what drifted, tool by tool
mcpgate diff tools-before.json tools-after.json
```

Exit codes table:
- `0` — Pass. Definitions match the lock and no blocking finding fired.
- `1` — Gate fail. Drift detected, or a finding at or above the configured severity.
- `2` — Usage or input error. Bad flags, unreadable file, invalid JSON.

Note under the table: Re-locking is a review step, not a reflex. `mcpgate lock` after a failed verify means a human read the diff and approved the new definitions.

## Comparison

Eyebrow: `COMPARE`
H2: **Where MCPGate fits**
Intro: MCP security tooling is young and the honest answer is that the pieces overlap. Install-time scanners inspect a server once. Runtime proxies watch live traffic. MCPGate does one narrow job — pin the exact definitions you approved and fail loudly when they change — and it does it locally, in CI, with a file you can commit and diff in a pull request. If you need live traffic inspection or a hosted control plane, use those tools as well; a lockfile is not a substitute for either.

Suggested columns (capability rows, yes/no/planned only — verify each cell against the actual build before publishing):
Rows: `Committed lockfile in your repo` · `Definition drift diff` · `Poisoning pattern scan` · `Runs fully offline` · `CI exit-code gate` · `Runtime traffic proxy` · `Hosted dashboard`
Columns: `MCPGate` · `Install-time scanner` · `Runtime proxy`
(MCPGate cells: Yes / Yes / Yes / Yes / Yes / No / Planned. Do not name competitors in the table unless every cell is checked against their current docs.)

## Pricing

Eyebrow: `PRICING`
H2: **Free where it runs. Paid where it coordinates.**

### Open Source CLI & Playground — available
Price: `$0`
Line: MIT license · local, unlimited
Body: The full lock, verify, scan, and diff engine, the browser playground, and the CI gate. No account, no telemetry, no upload of your tool definitions.
Bullets:
- `mcp.lock.json` generation and verification
- Poisoning pattern scan with matched-text evidence
- Tool-by-tool drift diff
- Exit-code CI gate, JSON output
CTA: `Run the playground`

### Team — planned
Price: `Planned` (do not print a dollar figure until it exists)
Line: Not available yet
Body: Planned hosted baseline tracking for teams approving servers across many repos: shared locks, re-approval workflow when definitions drift, and alerts when a vendor changes a tool you depend on. Until it ships, the committed lockfile in each repo is the workflow.
Bullets:
- Shared lock baselines across repositories
- Drift alerts and re-approval queue
- Audit history of who approved which definitions
CTA: `Use the OSS gate` (no waitlist form unless one actually exists)

## FAQ

### Does the playground upload my tool definitions?
No. Locking, scanning, and diffing happen in your browser, and the page makes no network request with your input. The CLI is the same: it reads local files and writes local files. That matters because tool definitions can reveal internal system names, endpoints, and parameter shapes you may not want on someone else's server.

### What exactly does the lock catch?
Any change to the canonical tool set: a tool added or removed, a renamed tool, one edited word in a description or a nested parameter description, a new parameter, a loosened type, a changed annotation. Reordering tools or reformatting the JSON does not trigger it — canonicalization sorts before hashing, so only meaning changes break the lock.

### What does it miss?
Everything that is not in the definitions. If a server keeps its tool list identical and changes what the code behind a tool does, the lock still matches. It does not inspect tool outputs, so instructions smuggled back in a result are out of scope. And the scanner is pattern-based: a novel poisoning phrasing can pass it. MCPGate narrows the window between approval and silent change; it does not make an untrusted server trustworthy.

### Why not trust the annotations, like `readOnlyHint`?
Because the server writes them. The MCP specification is explicit that clients must consider tool annotations untrusted unless they come from a trusted server. A destructive tool can label itself read-only. MCPGate locks annotations as part of the definition — so they cannot change silently — and flags claims that contradict the tool's own name, description, or schema, but it never treats an annotation as proof of behavior.

### How do I use it in CI?
Commit `mcp.lock.json` next to your MCP client config. In CI, fetch or generate the server's current `tools/list` output and run `mcpgate verify`. Exit 0 means the definitions still match what was approved. Exit 1 means drift or a blocking scan finding — the job fails and prints the diff. Exit 2 means the command itself was misused, such as invalid JSON or a missing file. When a vendor legitimately updates a tool, a human reviews the diff, then re-locks in the same pull request.

### A vendor updated their tools and the gate failed. Now what?
Read the diff — that is the point of the tool. If the change is a clearer description or a genuinely needed parameter, re-lock and commit the new `mcp.lock.json` with the review in the pull request. If a description gained instructions aimed at the model, references to credential files, or a parameter you cannot explain, do not re-lock: pin the previous server version or drop the server until the vendor explains the change.

## Footer

- MCPGate — Lock what you approved. Block what changed.
- Sibling line: `From the TokenLock workshop: lockfiles for the things agents read.` (link TokenLock)
- `MIT licensed. Runs locally. No telemetry.`
- Honest-status line: `Team features are planned, not available. Everything on this page marked available runs today.`
