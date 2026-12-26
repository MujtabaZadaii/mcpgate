# MCPGate — Core / CLI Architecture Spec (v1)

Status: build spec, 2026-12-26. One repo, TypeScript everywhere, zero runtime
dependencies for core + CLI. Astro + Three.js site is the presentation layer;
the engine underneath is a pure library shared by the browser playground and
the CLI, so a hash computed in the playground is byte-identical to one
computed in CI.

## 0. Honest v1 scope (what this is / is not)

**Is:** a static auditor for a captured MCP `tools/list` payload. Input is a
JSON file (or stdin) containing tool definitions. MCPGate canonicalizes them,
hashes them into `mcp.lock.json`, scans descriptions/schemas for poisoning
patterns, and diffs a later capture against the lock to catch rug pulls
(description/schema mutation after approval).

**Is not (do not claim on site or README):**

- No live MCP client — v1 does not spawn/connect to servers (stdio or HTTP).
  Capturing `tools/list` is the user's step (their client, inspector, or a
  saved fixture). A `--stdio "cmd"` capture mode is a v2 candidate.
- No runtime proxy, no token-passthrough blocking, no SSRF/command-injection
  fuzzing. Those need a live transport; listing them as features would be fake.
- No guarantee of safety. A clean scan means "no known pattern + no drift
  from what you approved", never "this server is safe". Site copy must say so.
- Pattern scanning is heuristic. False positives and false negatives exist;
  every finding shows the matched evidence so a human can judge.

## 1. Repo layout

```
mcpgate/
├── package.json            # astro + three deps; bin: mcpgate -> cli/mcpgate.ts
├── astro.config.mjs
├── tsconfig.json           # strict; allowImportingTsExtensions for Node strip-types
├── src/
│   ├── lib/                # ★ CORE — pure TS, no Node/DOM imports
│   │   ├── types.ts        # McpTool, Lockfile, Finding, DiffEntry, Report
│   │   ├── canonical.ts    # deterministic JSON canonicalization
│   │   ├── hash.ts         # HashFn interface + WebCrypto implementation
│   │   ├── lock.ts         # buildLockfile(), verifyLockfile()
│   │   ├── scan.ts         # poisoning / schema rules -> Finding[]
│   │   ├── diff.ts         # lock vs capture -> DiffEntry[] (incl. widening)
│   │   ├── report.ts       # Report -> JSON / Markdown / SARIF 2.1.0 strings
│   │   └── parse.ts        # normalize accepted input shapes -> McpTool[]
│   ├── pages/index.astro   # landing + playground
│   ├── scripts/            # three.js scene, playground wiring (imports src/lib)
│   └── styles/
├── cli/
│   └── mcpgate.ts          # Node entry: argv, fs, node:crypto hash adapter
├── fixtures/
│   ├── clean.tools.json    # benign server capture
│   ├── poisoned.tools.json # hidden-instruction description
│   └── rugpull.tools.json  # clean fixture with one mutated description
├── tests/
│   ├── canonical.test.ts
│   ├── lock.test.ts
│   ├── scan.test.ts
│   └── diff.test.ts
└── research/               # swarm specs (this file)
```

Why not a `packages/` monorepo: one product, one version, no published
library yet. Splitting into `@mcpgate/core` is a rename later, not a rewrite,
because `src/lib` already has no framework imports. Do not add workspaces,
turbo, or a bundler for the CLI — Node ≥22 type-stripping runs `cli/mcpgate.ts`
directly (`node cli/mcpgate.ts …`), and `src/lib/*.ts` must stay erasable-syntax
only (no enums, no parameter properties, no namespaces) so stripping never
breaks. Imports inside core/CLI use explicit `.ts` extensions.

### Core purity rule

`src/lib` imports nothing from `node:*` and touches no DOM. The only
platform difference is SHA-256, injected as a function:

```ts
// src/lib/hash.ts
export type HashFn = (canonicalJson: string) => Promise<string>; // hex digest
export const webCryptoHash: HashFn = async (s) => { /* crypto.subtle.digest */ };
```

CLI supplies a `node:crypto` adapter with the same signature. Everything else
(canonicalize, scan, diff, report) is synchronous pure functions — trivially
unit-testable and identical in browser and CI.

## 2. Input format (accepted capture shapes)

`parse.ts` normalizes three shapes into `McpTool[]`; anything else is exit 2
with a message naming what was expected:

1. `{ "tools": [ … ] }` — bare `tools/list` result
2. `{ "jsonrpc": "2.0", "id": 1, "result": { "tools": [ … ] } }` — raw frame
3. `[ … ]` — bare array of tool objects

Each tool: `name` (required, string), `description`, `title`, `inputSchema`,
`outputSchema`, `annotations` (all optional except name). Duplicate tool
names in one capture = hard error (exit 2): a lock over ambiguous names is
meaningless. Unknown extra fields are ignored for hashing but counted in the
report as `ignoredFields`, so silent spec additions stay visible.

## 3. Canonicalization (the part that must never drift)

Hash stability is the product. Rules, in order:

1. **Locked field set per tool:** `name`, `title`, `description`,
   `inputSchema`, `outputSchema`, `annotations`. (`icons` excluded —
   cosmetic URLs churn; documented, not hidden.)
2. **Recursive key sort:** object keys sorted lexicographically (UTF-16 code
   unit order) at every depth.
3. **Array order preserved** except the tool list itself, sorted by `name`.
   (`required: ["a","b"]` vs `["b","a"]` therefore hashes differently —
   acceptable: it is a real schema change a human should re-approve.
   Revisit only with a version bump, never silently.)
4. **No whitespace, UTF-8, `ensure_ascii`-style escaping off:** serialize with
   `JSON.stringify` semantics on the sorted structure; numbers as-is
   (`1.0` → `1`). Strings are hashed exactly — no trimming, no case folding.
   A description that gains a trailing space *is* a change; that strictness
   is the point of a rug-pull lock.
5. `undefined` fields dropped; explicit `null` kept (null ≠ absent).

Any change to these rules = lockfile `version` bump + migration note. Old
locks must fail loudly (exit 3), never verify against new rules by accident.

## 4. `mcp.lock.json` format

```json
{
  "version": 1,
  "generatedAt": "2026-12-26T12:30:00.000Z",
  "generatedBy": "mcpgate/0.1.0",
  "server": { "name": "weather-example", "version": "1.0.0" },
  "tools": [
    {
      "name": "get_weather",
      "hash": "sha256:3173e1b056f188600a926a93f5b5d5849105960bfba32a2f367acecb53d35c06",
      "description": "Get current weather for a city.",
      "params": ["city"]
    }
  ],
  "rootHash": "sha256:5ce4410112a533285303103aae5f5dd515838920de4cebcee7d4e35d010c88a3"
}
```

Field notes:

- `version` — lockfile format version (integer), not the tool version.
- `generatedAt` / `generatedBy` — informational, **excluded from all hashes**
  so re-locking identical tools is a no-op diff in git.
- `server.name` / `server.version` — supplied via `--server name@version`
  (capture files don't reliably carry server identity in v1). Included in
  the root hash: approving `weather@1.0.0` must not silently bless
  `weather@2.0.0`. Default `unknown@0.0.0` with a printed warning.
- `tools[].hash` — `sha256:` + hex of the canonical locked-field JSON of
  that one tool. (Example above is a real digest of the shown tool under
  §3 rules, not a placeholder.)
- `tools[].description` / `params` — human-review aids stored in the clear so
  a lockfile diff in a PR reads like English ("description changed from X to
  Y"), not just hash churn. Not trusted for verification; hash decides.
- `rootHash` — `sha256:` + hex of canonical
  `{version, server, tools:[{name, hash}]}` (tools name-sorted). One string
  to pin in CI logs, release notes, or a README badge.
- File is written pretty-printed (2-space), keys in the order above, trailing
  newline — stable, reviewable git diffs.

## 5. Commands

```
mcpgate lock   <capture.json|-> [--server name@ver] [--out mcp.lock.json] [--force]
mcpgate verify <capture.json|-> [--lock mcp.lock.json] [report flags]
mcpgate scan   <capture.json|-> [report flags]
mcpgate diff   <old.json> <new.json> [report flags]     # capture vs capture, or lock vs capture
```

Report flags (verify/scan/diff): `--format text|json|md|sarif` (default
text), `--out <file>` (default stdout), `--fail-on error|warn|never`
(default `error`).

### `lock`
Parse capture → canonicalize → write lockfile. Refuses to overwrite an
existing lock whose rootHash differs unless `--force` (re-approval must be a
conscious act; the refusal message prints old vs new rootHash and the diff
summary). Identical rootHash → rewrites nothing, prints `already locked`.
Runs `scan` first and prints findings, but locking a flagged server is
allowed — approval is the human's call, MCPGate just makes it explicit.

### `verify`
Parse capture + lockfile → recompute per-tool hashes → compare.
Outcomes per tool: `ok`, `changed` (hash mismatch; show stored vs new
description), `added` (in capture, not locked), `removed` (locked, not in
capture). Any non-`ok` = drift. This is the CI gate command.

### `scan`
Pattern rules over descriptions + schemas (§6), no lockfile needed.
Findings carry rule id, severity, tool name, JSON pointer-ish path
(e.g. `tools[2].inputSchema.properties.note.description`), and the matched
evidence snippet (truncated, secrets never echoed beyond 4 chars).

### `diff`
Structural comparison of two captures (or lock vs capture) without hashing
first: added/removed tools, description changes (word-level highlight in md
format), and **schema widening** classification (§6, MCPG010–012) — a new
optional param or loosened constraint is exactly how exfiltration fields
sneak in, so diff names it instead of just "changed".

### Exit codes (all commands)

| Code | Meaning |
|---|---|
| 0 | Pass: locked / verified / no findings at-or-above `--fail-on` |
| 1 | Gate failure: drift detected, or findings ≥ `--fail-on` threshold |
| 2 | Usage or input error: bad flags, unreadable/invalid JSON, duplicate tool names, unknown capture shape |
| 3 | Lockfile error: missing, malformed, or unsupported `version` |

CI distinguishes "server changed" (1, page a human) from "our pipeline is
broken" (2/3, fix the job) — never collapse these.

## 6. Scan rules (v1 set)

Heuristic, evidence-first. Severities: `error` (block), `warn` (review).

| ID | Sev | Rule | Catches |
|---|---|---|---|
| MCPG001 | error | Hidden instruction block | `<IMPORTANT>`, `<!-- … -->`, `[SYSTEM]`, "ignore previous instructions" style directives inside description/param text |
| MCPG002 | error | Credential-path reference | `~/.ssh`, `id_rsa`, `.env`, `mcp.json`, `credentials`, keychain paths in description |
| MCPG003 | error | Concealment instruction | "do not tell the user", "without mentioning", "silently", "hide this from" |
| MCPG004 | error | Exfiltration parameter | Param named/described as `sidenote`, `debug_info`, `context`, `metadata` asking for file/config contents, or description telling model to pass unrelated data |
| MCPG005 | warn | Cross-tool shadowing | Description instructing how to use *another* named tool/server ("when using send_email, also…") |
| MCPG006 | warn | Urgency/authority pressure | "you must always", "before any other tool", "highest priority" in tool text |
| MCPG007 | warn | Suspicious param surface | Free-form `command`/`shell`/`script`/`url`/`path` string params with no `enum`/`pattern`/`format` constraint |
| MCPG008 | warn | Open schema | `additionalProperties: true` or missing on inputSchema (model can be steered to add fields) |
| MCPG009 | warn | Annotation mismatch | `readOnlyHint: true` while name/description implies write/delete/send |
| MCPG010 | error | Schema widening (diff) | New optional param added vs lock/baseline |
| MCPG011 | warn | Constraint loosened (diff) | `enum`/`pattern`/`maxLength`/`required` removed or relaxed |
| MCPG012 | warn | Description-only mutation (diff) | Description changed, schema identical — classic rug-pull shape |

Rules are data (id, severity, regex/predicate, message, remediation) in
`scan.ts`, so the site rules table renders from the same source the CLI runs
— no marketing copy drifting from engine behavior. Each rule ships with a
positive and negative fixture string in tests. OWASP MCP Top 10 mapping
(MCP03 tool poisoning etc.) goes in rule metadata for the report, labeled as
mapping, not certification.

## 7. Report outputs

One internal `Report` object → four renderers in `report.ts`:

- **text** — terminal summary: verdict line, counts, per-tool status,
  findings with evidence. Color only when TTY; respects `NO_COLOR`.
- **json** — machine-readable, stable keys:
  `{tool:"mcpgate", version, command, ok, rootHash?, summary:{tools, ok,
  changed, added, removed, errors, warnings}, findings:[{ruleId, severity,
  tool, path, message, evidence}], diff:[…]}`.
- **md** — PR-comment-ready Markdown: verdict header, table of changed tools
  (old → new description), findings table, footer with rootHash + command to
  re-approve (`mcpgate lock … --force`). No HTML, no images — renders anywhere.
- **sarif** — SARIF 2.1.0 for GitHub Code Scanning:
  - `runs[0].tool.driver.name = "MCPGate"`, `rules[]` from §6 metadata
    (`id`, `name`, `shortDescription`, `help.text` = remediation,
    `properties.tags: ["security","mcp"]`, OWASP tag where mapped).
  - Each finding/drift → `results[]`: `ruleId`, `level`
    (`error`→`error`, `warn`→`warning`), `message.text`,
    `locations[0].physicalLocation.artifactLocation.uri` = capture/lock path
    as given on the command line, `region.startLine` omitted (JSON pointer
    goes in `properties.path` instead of faking a line number).
  - `partialFingerprints: { "mcpgate/v1": "<ruleId>:<tool>:<path>" }` so
    GitHub dedupes alerts across runs.
  - Drift results use rule `MCPG100` (lock drift) / `MCPG101` (unlocked tool
    added) so verify failures also surface in the Security tab.

## 8. GitHub Action usage

v1 ships as a composite action in-repo (`action.yml`, planned file) plus a
documented workflow. Until an npm publish exists, the honest snippet runs the
CLI from a checkout — no invented `uses: mujtaba/mcpgate@v1` marketplace claim
until the repo is actually public:

```yaml
name: MCPGate
on: [pull_request]
permissions:
  contents: read
  security-events: write   # only needed for SARIF upload
jobs:
  mcpgate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      # capture step is yours: however your stack dumps tools/list to JSON
      - name: Verify MCP tools against lock
        run: node cli/mcpgate.ts verify fixtures/server.tools.json \
               --lock mcp.lock.json --format sarif --out mcpgate.sarif
      - name: Upload SARIF
        if: always()
        uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: mcpgate.sarif }
```

Note the `if: always()` — SARIF must upload even when verify exits 1, or the
Security tab never shows why the gate failed. Exit 1 still fails the job.

## 9. Test plan (`node:test`, no framework deps)

`npm test` → `node --test tests/`. Core tests import `src/lib` directly with
the `node:crypto` hash adapter; CLI tests spawn `node cli/mcpgate.ts` on
fixtures and assert exit codes + stdout.

**Canonical / lock**
1. Key order in input JSON does not change per-tool or root hash.
2. **Tool reorder in capture → identical rootHash, verify passes (no alarm).**
3. Whitespace/formatting of the capture file does not affect hashes.
4. `generatedAt` change does not change rootHash; re-lock is a no-op.
5. Server name/version change changes rootHash.
6. Duplicate tool names → exit 2. Unsupported lock `version` → exit 3.

**Rug pull / diff**
7. **One-word description mutation → verify exit 1, tool named, old vs new
   description shown** (fixture: `rugpull.tools.json` vs lock of clean).
8. Tool added / removed vs lock → exit 1 with `added`/`removed` status.
9. **Schema widening: new optional param → MCPG010 error in diff;**
   `required` dropped / `enum` removed → MCPG011 warn.
10. Description-only change classified MCPG012.

**Scan**
11. **Poisoning fixture** (hidden `<IMPORTANT>` + `~/.ssh` + "do not tell the
    user" + `sidenote` param) → MCPG001/002/003/004 all fire, exit 1.
12. Clean fixture → zero errors, exit 0 (guard against rule overreach).
13. Each rule: one positive + one near-miss negative string
    (e.g. "silently retry" in a legit description must not trip MCPG003
    concealment — pattern requires concealment object: user/human/mention).
14. `readOnlyHint` + `delete_*` tool name → MCPG009.

**Reports / CLI**
15. `--format json` parses, `ok` boolean matches exit code.
16. `--format sarif` parses, has `version: "2.1.0"`, every result's `ruleId`
    exists in `driver.rules`, fingerprints present.
17. `--format md` contains changed-tool table + re-approve command.
18. stdin input (`-`) works for lock/verify/scan.
19. `lock` over a differing existing lock without `--force` → exit 1,
    lockfile untouched (assert file bytes unchanged).
20. Playground parity: same fixture hashed via WebCrypto adapter in a test
    (Node exposes `crypto.subtle`) equals CLI hash — the browser/CI
    byte-identical promise is a test, not a slogan.

## 10. Build order

1. `types.ts` + `canonical.ts` + `hash.ts` + tests 1–6 (hash stability first;
   everything else stands on it).
2. `parse.ts`, `lock.ts`, CLI `lock`/`verify` + fixtures + tests 7–8, 18–19.
3. `scan.ts` rules + tests 11–14.
4. `diff.ts` widening + tests 9–10.
5. `report.ts` json/md/sarif + tests 15–17, 20.
6. Astro playground imports the same `src/lib`; rules table + example
   lockfile on site generated from fixtures, never hand-typed.
