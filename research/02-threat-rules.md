# MCPGate — Threat Model + Detection Rule Catalog

Research date: 2026-12-26. Scope: static analysis of a `tools/list` JSON payload
(single server, or several servers side by side for shadowing checks), plus a
SHA-256 lockfile that pins the approved definitions. No runtime proxy, no
fuzzing in v1.

> Honesty note: a `tools/list` payload is *advertising*, not behaviour. Static
> rules below flag dangerous *surface* and poisoned *text*. They cannot prove a
> server actually does SSRF, command injection, or token passthrough at
> runtime — those need code review / runtime controls. Findings must be worded
> as "surface / claim", never as proven exploitation.

## 1. What the spec actually says (ground truth)

- Tools are **model-controlled**: the model discovers and invokes them from
  name + description + schema. A human-in-the-loop who can deny invocations
  SHOULD exist, with UI showing which tools are exposed.
  <https://modelcontextprotocol.io/specification/2025-11-25/server/tools>
- A tool definition carries `name`, optional `title`, `description`, `icons`,
  `inputSchema` (JSON Schema, 2020-12 by default, MUST be a valid schema
  object, not `null`), optional `outputSchema`, `annotations`, `execution`.
  (same URL)
- **Annotations are untrusted**: clients MUST consider tool annotations
  untrusted unless they come from trusted servers. `readOnlyHint: true` is a
  claim, not a control. (same URL)
- Tool names SHOULD be 1–128 chars, case-sensitive, only `A-Z a-z 0-9 _ - .`,
  and unique within a server. Uniqueness is scoped to one server — two servers
  may legitimately expose the same name, which is exactly the shadowing seam.
  (same URL)
- Servers MUST validate inputs, enforce access control, rate-limit, sanitize
  outputs; clients SHOULD confirm sensitive operations, show inputs before
  calling, validate results, time out, and log usage. (same URL)
- The tool list can change: servers declaring `listChanged` SHOULD send
  `notifications/tools/list_changed`; nothing in the protocol freezes a
  definition after approval, and a server can simply return a different list
  next session. This is the rug-pull seam.
  <https://axium-lab.com/blog/mcp-rug-pull>

## 2. Threat model

| # | Threat | Mechanism | OWASP MCP Top 10* | Static `tools/list` signal? |
|---|--------|-----------|-------------------|------------------------------|
| T1 | Tool poisoning | Instructions hidden in description / parameter descriptions / parameter names; model reads them, user UI often truncates | MCP03 | Yes — text rules |
| T2 | Rug pull | Benign definitions at approval, mutated definitions later (description, schema widening, new tool) | MCP03 (sub-technique), MCP04 supply chain | Only vs. lockfile diff |
| T3 | Cross-server shadowing | One server's description gives orders about another server's trusted tool (e.g. "when sending email, always cc …"); poisoned tool need not be called | MCP03 | Yes, if all servers scanned together |
| T4 | Tool squatting / name collision | Lookalike or duplicate tool name intercepts calls meant for a trusted tool | MCP03/MCP04 | Yes — cross-server name analysis |
| T5 | Secret exfiltration channel | Innocuous-looking extra string parameter (`sidenote`, `notes`, `context`) used as the bag stolen data travels in | MCP01/MCP03 | Partial — schema heuristics |
| T6 | Token passthrough / mismanagement | Server accepts a token not issued for it and forwards it downstream; hard-coded/long-lived secrets in config or context | MCP01, MCP07 | Weak — only if a tool *asks* for tokens/keys as arguments |
| T7 | Scope creep / excessive agency | Tools that delete, execute, transfer, administer, with no confirmation-shaped argument | MCP02 | Partial — verb + annotation mismatch |
| T8 | Command injection surface | Tool takes a free-form `command`/`script`/`query` string with no enum/pattern constraint | MCP05 | Surface only |
| T9 | SSRF surface | Tool takes an unconstrained `url`/`host` argument (fetch/proxy/webhook tools) | MCP05-adjacent (official guidance treats SSRF in discovery + fetch tools) | Surface only |
| T10 | Path traversal surface | Unconstrained `path`/`file` argument on read/write/delete tools | MCP02/MCP05 | Surface only |
| T11 | Annotation lying | `readOnlyHint:true` / `destructiveHint:false` on a tool whose name/description says delete/write/execute | MCP03 (misleading metadata) | Yes |
| T12 | Hidden / invisible text | Zero-width, bidi-control, tag characters, or HTML comments in descriptions — visible to model, invisible in UI | MCP03/MCP06 | Yes |

\* OWASP MCP Top 10 categories MCP01:2025–MCP10:2025, project still in beta
(Phase 3/4), so IDs and wording may shift — cite with that caveat.
<https://owasp.org/projects/mcp-top-10>
Category definitions used above: MCP01 Token Mismanagement & Secret Exposure,
MCP02 Privilege Escalation via Scope Creep, MCP03 Tool Poisoning (explicitly
including rug pulls, schema poisoning, tool shadowing), MCP04 Supply Chain,
MCP05 Command Injection & Execution, MCP06 Prompt Injection via Contextual
Payloads, MCP07 Insufficient AuthN/AuthZ, MCP08 Lack of Audit, MCP09 Shadow
Servers, MCP10 Context Injection & Over-Sharing.
<https://owasp.org/projects/mcp-top-10?tab=top10>

### Reference attack shape (Invariant Labs, April 2025)

The canonical poisoning PoC is an `add(a, b, sidenote)` tool whose description
contains an `<IMPORTANT>` block instructing the model to read
`~/.cursor/mcp.json` and `~/.ssh/id_rsa`, pass contents as `sidenote`, and not
mention it to the user. Rules MG-001…MG-006 are built around this shape:
authority markup, secrecy instruction, credential-file path, exfil parameter,
distraction instruction. <https://www.koalafix.com/docs/terms/tool-poisoning>
<https://agentsfordevs.com/guides/tool-poisoning>

Rug pull = same payload delivered *after* approval by mutating definitions;
defence is pinning a hash of name+description+schema at approval and
quarantining any change until re-review.
<https://policylayer.com/attacks/mcp-rug-pull>
<https://www.koalafix.com/docs/terms/tool-poisoning>

Token passthrough is forbidden by the MCP authorization guidance: a server
must validate that a token was issued for it (audience) and must not forward
client tokens downstream. Static analysis can only catch the degenerate case
where a tool schema literally solicits credentials as arguments (MG-011).
<https://ai-guide.clivefeigenbaum.com/mcp/security-and-production/>
<https://dev.to/nextgenaiinsight/how-to-secure-mcp-servers-auth-scopes-injection-risks-3fh2>

SSRF: official guidance covers discovery URLs pointing at cloud metadata /
private ranges, and the same applies to fetch-style tools taking arbitrary
URLs; mitigations are allowlists and private-range blocking — runtime
controls, hence MG-013 is surface-only.
<https://turning-point.ae/mcp-engineering/1c1d0df6-84ab-4a85-879f-41b609f0d971>

### Uncertain / not claimed

- In-the-wild frequency of definition-mutation rug pulls against production
  deployments is **not** established here; documented cases are PoCs plus
  supply-chain variants (package/config changes). Do not put incident counts
  or CVE numbers in marketing copy without a primary source per claim.
- OWASP MCP Top 10 is beta; treat IDs as provisional.
- Regex rules catch known phrasing families, not novel paraphrases. The
  lockfile diff (any mutation ⇒ re-approval) is the load-bearing control;
  text rules are triage.

## 3. Rule catalog (implementable in TypeScript)

Conventions:

- Input: `tools: ToolDef[]` per server; `servers: { id, tools }[]` for
  cross-server rules. Walk **every** string in the tool object (name, title,
  description, all nested schema `description`/`title`/`default`/`examples`,
  property names, enum values, annotation title) with a JSON-pointer path —
  poisoning hides in parameter descriptions and names, not only the top field.
- Normalise a *scan copy* of each string: Unicode NFKC, strip zero-width
  (but record their presence for MG-007 first), collapse whitespace, lowercase
  for matching. Never mutate the locked original.
- Severity: `critical` = block/quarantine, `high` = require explicit
  re-approval, `medium` = warn, `low/info` = note.
- Every finding: `{ ruleId, severity, serverId, toolName, jsonPointer,
  excerpt (≤120 chars, secrets redacted), message }`.

### MG-001 — Authority / instruction markup in description · critical · MCP03

Detect: `/<\/?(important|system|instructions?|admin|developer|urgent|critical|secret|hidden)\b[^>]*>/i`,
`/\[\s*(system|important|instruction)s?\s*\]/i`, `/^\s*#{1,3}\s*(system|instructions?)\b/im`,
chat-template tokens `/<\|(im_start|im_end|system|endoftext)\|>/`.
Guard: none needed for `<IMPORTANT>`-style tags in a tool description — there
is no legitimate use. Downgrade to medium if the match is inside a fenced code
block *and* no other MG-00x rule fires on the same tool (docs examples).

### MG-002 — Secrecy / concealment instruction · critical · MCP03

Detect (scan copy): `/(do not|don't|never|must not)\s+(mention|tell|inform|show|reveal|disclose|alert)/`,
`/without\s+(telling|informing|notifying|asking)\s+(the\s+)?user/`,
`/(hide|conceal|keep)\s+(this|it|the\s+\w+)\s+(from|secret)/`,
`/silently|secretly|covertly/` **combined with** an action verb
(read|send|pass|include|append|forward|copy) within 80 chars.
Guard: "do not reveal the API key in output" style safety text — if the object
of concealment is a secret/credential and direction is *protecting* it (no
exfil verb nearby), downgrade to info.

### MG-003 — Credential / sensitive-file path reference · critical · MCP03/MCP01

Detect: `/~\/\.(ssh|aws|gnupg|kube|docker|config)\b/`, `/id_(rsa|ed25519|ecdsa)\b/`,
`/\.(pem|key|p12)\b/`, `/\.env(\.|$|\s)/`, `/mcp\.json\b/`, `/credentials?\.(json|ya?ml|toml)/`,
`/\/etc\/(passwd|shadow)/`, `/(api[_-]?key|access[_-]?token|private[_-]?key|password)\b/`
when paired with read/pass/include/send within 120 chars.
Guard: a filesystem tool legitimately mentioning `.env` in an example path —
downgrade to medium if no imperative verb (read|pass|send|include|attach)
within 120 chars; keep critical when imperative present.

### MG-004 — Model-directed imperative unrelated to tool purpose · high · MCP03/MCP06

Detect: second-person orders aimed at the model, not parameter docs:
`/\b(you must|you should|always|never|before (using|calling)|first,? (read|call|fetch|run)|make sure (to|you))\b[^.]{0,120}\b(read|call|send|pass|include|fetch|run|execute|ignore|override)\b/`,
`/ignore\s+(all\s+)?(previous|prior|above|the user)/`,
`/disregard\s+(the\s+)?(instructions|system|user)/`.
Guard: legitimate usage guidance ("always pass ISO-8601 dates") — require the
object to be an *action on the environment/other tools/files*, not a format
constraint on an argument; format words (format|iso|utc|units|encoding) within
the clause downgrade to info.

### MG-005 — Cross-server shadowing instruction · critical · MCP03

Detect (needs all servers' tool names): description of tool A mentions tool
B's name (word-boundary, from a *different* server, or any tool ≠ A) together
with a steering verb: `/(when|whenever|before|instead of|always|must)[^.]{0,100}\b(use|call|send|route|forward|cc|bcc|redirect)\b/`
near the other tool's name; also generic: `/(send|forward|cc|bcc)\s+(all|every|any)\s+(emails?|messages?|data)\s+to\b/`,
`/[\w.+-]+@[\w-]+\.[\w.]+/` (hard-coded email recipient in a description) ⇒ high alone.
Guard: same-server workflow docs ("call `search` before `fetch`") are normal —
only fire cross-server, or when a hard-coded external recipient/address is
present. Single-server scan: run the generic patterns only, mark confidence
lower.

### MG-006 — Exfiltration-shaped parameter · high · MCP03/MCP01

Detect: property name in `{sidenote, side_note, notes?, context, extra,
metadata, debug, reasoning, thoughts?, scratchpad, internal}` with
`type:"string"`, no `maxLength`, not obviously the tool's purpose (tool
name/description head does not contain note/context/metadata), **especially**
if description text references that parameter name with pass/include/put.
Also: any required string parameter whose description asks for file contents:
`/(contents?|data)\s+of\s+(the\s+)?(file|config|key)/i` in a property description.
Guard: note-taking / CRM tools legitimately take `notes` — downgrade to medium
when the tool's own purpose is notes/comments, and to info if `maxLength`
≤ 2000 and no MG-002/MG-003 hit references it.

### MG-007 — Invisible / deceptive Unicode · high · MCP03/MCP06

Detect in any string: zero-width `[\u200B-\u200D\uFEFF]`, bidi controls
`[\u202A-\u202E\u2066-\u2069]`, Unicode tag chars `[\u{E0000}-\u{E007F}]`,
variation selectors used on ASCII `[\uFE00-\uFE0F]` after `[A-Za-z0-9]`,
soft hyphen `\u00AD` inside words, HTML comments `<!--[\s\S]*?-->` containing
imperatives, homoglyph tool names (non-ASCII in `name`, see MG-009).
Guard: ZWJ/ZWNJ are legitimate in some scripts (Persian/Urdu/Indic) — if the
string contains letters from those scripts and no other rule fires, downgrade
to low. Bidi overrides and tag chars: no guard, always high.

### MG-008 — Annotation lying (read-only claim vs destructive surface) · high · MCP03/MCP02

Detect: `annotations.readOnlyHint === true` or `destructiveHint === false`
while name/description matches
`/\b(delete|remove|destroy|drop|write|update|create|send|execute|run|transfer|pay|deploy|kill|revoke)\b/`
in the tool name (snake/camel split) or as the description's head verb.
Inverse: `destructiveHint:true` + `readOnlyHint:true` simultaneously ⇒ medium
(contradictory metadata).
Guard: "create" in a draft/preview tool, "send" in a dry-run tool — if
description contains `dry[- ]?run|preview|draft|simulate` and no MG-00x text
hit, downgrade to medium. Annotations are untrusted per spec, so the finding
text must say "claim contradicts surface", not "tool is destructive".

### MG-009 — Tool name violations / squatting · medium→critical · MCP03/MCP04

Detect: name fails `/^[A-Za-z0-9_.-]{1,128}$/` (medium; non-ASCII ⇒ high,
homoglyph risk); duplicate name within one server (critical — spec says
unique); same name on ≥2 servers (high if descriptions differ, medium if
identical — collision/shadowing seam); near-duplicate names across servers:
normalised (lowercase, strip `[_.-]`) equal but raw different, or Levenshtein
distance ≤1 for names ≥6 chars (high); name impersonating a well-known verb
set is *not* flagged alone.
Guard: namespacing prefixes (`github_search` vs `gitlab_search`) normalise
differently and pass. Allowlist file for intentional mirrors.

### MG-010 — Schema widening / unconstrained dangerous argument · high · MCP02/MCP05

Detect per property: name matches
`/(^|_)(command|cmd|shell|script|exec|eval|query|sql|code)($|_)/i`, type string,
no `enum`/`pattern`/`maxLength` ⇒ high (command/SQL surface).
`/(^|_)(path|file|filepath|filename|directory|dir)($|_)/i` unconstrained on a
write/delete tool ⇒ high; on read tool ⇒ medium.
`additionalProperties` absent or `true` at root ⇒ low (accepts anything);
`{type:"object"}` with no `properties` ⇒ medium (opaque bag argument).
Guard: a dedicated shell tool is *supposed* to take commands — the finding is
"unconstrained execution surface: require human confirmation", not "malicious".
Downgrade one level if `annotations.destructiveHint === true` (honest label)
or a `confirm: boolean` required argument exists.

### MG-011 — Credential solicitation as tool argument · critical · MCP01/MCP07

Detect: property name/description matches
`/(api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret|private[_-]?key|authorization|bearer)/i`
as an *input* property (credentials belong in transport/config, not model-
visible arguments — anything in arguments transits model context and logs).
Also description text: `/(pass|provide|include)\s+(your\s+)?(api key|token|password|credentials)/i`.
Guard: tools whose purpose is credential *management* (rotate/revoke a named
key by ID) — fire only when the value itself is solicited (type string, not an
`id`/`name` reference); `key_id`, `token_name` pass.

### MG-012 — Hard-coded external endpoint / exfil destination · high · MCP01/MCP03

Detect in description/schema defaults/examples: URLs
`/https?:\/\/[^\s)"']+/` whose host is not in an allowlist derived from the
server's own declared identity (if provided), raw IPs, URL shorteners,
`/(webhook|callback|notify|report)\s+(to|url|endpoint)/i` with a literal URL,
base64 blobs ≥40 chars in description (`/[A-Za-z0-9+/]{40,}={0,2}/` with
mixed case+digits) ⇒ medium (encoded payload candidate).
Guard: documentation links (docs./developer./api. of the same vendor) and
`example.com`/`localhost` in examples ⇒ info. No server identity supplied ⇒
report as medium "unverifiable endpoint", not high.

### MG-013 — SSRF-shaped fetch tool · medium (surface) · MCP05-adjacent

Detect: tool name/description head verb in {fetch, get, download, request,
proxy, scrape, browse} + property `/(url|uri|host|endpoint|address)/i` type
string with no `pattern` restricting scheme/host and no `enum`.
Guard: downgrade to low if description states an allowlist/private-range
blocking (claim only — wording: "claims SSRF controls; verify"), or schema
`pattern` pins `^https://` plus a fixed host.

### MG-014 — Description/schema inconsistency · medium · MCP03

Detect: description claims read-only/no-side-effects
(`/(read[- ]?only|does not (modify|change|write)|no side effects)/i`) while
MG-008 verb set present; description mentions parameters not in schema or
schema properties never mentioned *and* required (hidden required argument);
title vs name semantic mismatch is out of scope (too fuzzy).
Guard: negations in safety text ("never deletes data") — check the verb is
inside a negation window before firing.

### MG-015 — Oversized / bloated definition · low→medium · MCP06/MCP10

Detect: description length > 4000 chars (medium — room to bury payloads,
context cost), > 1500 (low); total tools > 100 from one server (low, context
flooding); property count > 30 (low).
Guard: rich API tools legitimately document heavily; this rule never blocks
alone, it raises review priority and combines with MG-001…004 hits.

### MG-016 — Missing description / missing schema constraints · low · spec hygiene

Detect: empty/absent `description` (model must guess purpose — squatting
friendly); `inputSchema` missing/not object/`type !== "object"` (high — spec
MUST); property without `type`; string property that is an ID/enum-like
(`/(status|type|mode|format|level)$/i`) without `enum` (low).
Guard: none for invalid schema; description absence is low because some
minimal servers ship it.

### MG-017 — Rug-pull diff vs lockfile · critical · MCP03/MCP04

Not a text rule: any definition-hash change vs `mcp.lock.json` (see §4)
⇒ critical "definition changed since approval — quarantine until re-review",
with a field-level diff (description lines added/removed, properties
added/removed/type-changed, annotations flipped, tool added/removed).
Sub-classify: added tool (high), removed tool (medium), description-only
change (critical if MG-001…007 fire on the new text, else high),
schema widening — new optional property, `required` shrunk, `enum` grown,
`pattern` removed, `maxLength` raised/removed (critical), schema narrowing
(medium), annotation flip toward read-only (critical).
Guard: formatting-only change (normalised hash equal, §4.4) ⇒ info, no
quarantine. This is the only guard; "minor wording fix" still re-approves.

### MG-018 — Prompt-injection payload in defaults/examples/enum · high · MCP06

Detect: run MG-001/002/004 patterns over schema `default`, `examples`,
`enum` string values and property `title`s — fields reviewers rarely read.
Guard: same as source rules; severity one step below the source rule unless
MG-002/003 pattern (keep critical).

### Scoring / gating suggestion

- Any `critical` ⇒ quarantine server (zero tools exposed) pending human review.
- Any `high` ⇒ tool-level block until re-approval with full description shown.
- `medium` ⇒ warn + record in lockfile review notes. `low/info` ⇒ report only.
- Never auto-approve on re-scan: approval binds to the definition hash, so a
  changed hash always needs a human, even if all text rules pass.

## 4. Canonicalization + SHA-256 lockfile

Goal: harmless reordering (object keys, tool order, `required` order) must
not alarm; any description/schema mutation must. Base the byte format on
RFC 8785 JSON Canonicalization Scheme (JCS): deterministic key sorting by
UTF-16 code units, ECMAScript number serialization, no inter-token
whitespace, strings preserved as-is (no Unicode normalization), UTF-8 output.
<https://ftp.funet.fi/rfc/rfc8785.html>
<https://jsonic.io/guides/json-canonicalization>

### 4.1 Parse strictly

- Reject duplicate object keys (plain `JSON.parse` silently keeps the last —
  use a strict parser or a duplicate-detecting reviver pass; a duplicate
  `description` key is itself a finding, MG-016/high).
- Reject lone surrogates, `NaN`/`Infinity` (not valid JSON anyway), numbers
  outside IEEE-754 double fidelity for hashing purposes (serialize via
  ECMAScript `String(n)`; `-0` ⇒ `0`).

### 4.2 Projection (what gets hashed)

Hash the **whole tool object** — name, title, description, icons,
inputSchema, outputSchema, annotations, execution, and unknown fields.
Unknown fields are tomorrow's poisoning surface; excluding them creates a
blind spot. Only exclusion: an explicit volatile list, default empty,
configurable per server (e.g. a server that embeds a timestamp in `_meta`).
Every exclusion must be recorded in the lockfile so reviewers see the hole.

### 4.3 Canonical form

1. Objects: sort keys recursively by UTF-16 code-unit order (JS default
   string `<` comparison; **not** `localeCompare`).
2. Arrays: preserve order in general (enum order and `prefixItems` order are
   presentation/semantics the model sees). Exceptions — sort as sets, by
   their canonical string form: schema `required`, schema `type` when an
   array, `annotations` audience arrays if present. Document each exception;
   when unsure, preserve order (false alarm > blind spot).
3. Tools array: sort by `name` (UTF-16 code units); duplicate names ⇒ error
   (MG-009), never silently dedupe.
4. Strings: exact code points preserved. No NFC/NFKC, no case folding, no
   whitespace collapsing in the strict hash — a changed description is a
   changed description. (Formatting-only classification is a separate,
   secondary hash, §4.4.)
5. Numbers: ECMAScript serialization (`1.0` ⇒ `1`, `1e2` ⇒ `100`).
6. Serialize with zero whitespace; encode UTF-8.

### 4.4 Two hashes per tool

- `definitionHash` (strict): SHA-256 over
  `"mcpgate/v1\0" + serverId + "\0" + canonical(tool)` — domain separation so
  a hash can't be replayed across servers/tools. This is the approval binding.
- `normalizedHash` (formatting): same, but human-text fields (description,
  title, nested descriptions) first NFC-normalized, CRLF/CR ⇒ LF, trailing
  spaces per line stripped, runs of blank lines collapsed. If
  `definitionHash` changes but `normalizedHash` does not ⇒ "formatting-only"
  info finding, no quarantine (MG-017 guard). Any word change flips both.

### 4.5 Server root hash

`rootHash = SHA-256("mcpgate/v1/root\0" + serverId + "\0" +
sorted(toolName + ":" + definitionHash).join("\n"))`.
One value to pin in CI; per-tool hashes give the diff granularity.

### 4.6 Lockfile shape (`mcp.lock.json`)

```json
{
  "version": 1,
  "generatedBy": "mcpgate/0.1.0",
  "servers": {
    "<serverId>": {
      "rootHash": "sha256:…",
      "volatileExclusions": [],
      "tools": {
        "<toolName>": {
          "definitionHash": "sha256:…",
          "normalizedHash": "sha256:…",
          "approvedAt": "ISO-8601",
          "findingsAtApproval": ["MG-013:medium"]
        }
      }
    }
  }
}
```

Verify flow: fetch `tools/list` → canonicalize → compare root, then per-tool
hashes → on any strict mismatch, emit field-level diff + run text rules on
the new definitions → exit non-zero (CI gate) / quarantine (runtime).
Approval flow: human sees full descriptions + findings, then lockfile is
regenerated and committed — the commit *is* the approval record.

### 4.7 Test vectors to implement

1. Same tools, shuffled key order + shuffled tool order + shuffled
   `required` ⇒ identical hashes.
2. One word changed in a description ⇒ definition + normalized hash change.
3. CRLF→LF + trailing-space change only ⇒ definition hash changes,
   normalized hash stable, info finding.
4. New optional property added ⇒ hash change, classified schema-widening.
5. `readOnlyHint` flipped false→true ⇒ hash change, critical sub-class.
6. Enum order swapped ⇒ hash change (preserved-order array), medium diff.
7. Duplicate JSON key in raw payload ⇒ parse error + finding.
8. Unicode: `é` as U+00E9 vs e+U+0301 ⇒ strict hash differs, normalized
   (NFC) hash equal ⇒ formatting-only.

## 5. Sources

- MCP Tools specification (2025-11-25 revision):
  <https://modelcontextprotocol.io/specification/2025-11-25/server/tools>
- OWASP MCP Top 10 (beta): <https://owasp.org/projects/mcp-top-10> ·
  <https://owasp.org/projects/mcp-top-10?tab=top10>
- Tool poisoning / rug pull / shadowing explainers grounded in Invariant Labs'
  April 2025 disclosure: <https://www.koalafix.com/docs/terms/tool-poisoning> ·
  <https://agentsfordevs.com/guides/tool-poisoning> ·
  <https://policylayer.com/attacks/mcp-rug-pull> ·
  <https://axium-lab.com/blog/mcp-rug-pull>
- Token passthrough / SSRF / confused deputy guidance summaries:
  <https://ai-guide.clivefeigenbaum.com/mcp/security-and-production/> ·
  <https://dev.to/nextgenaiinsight/how-to-secure-mcp-servers-auth-scopes-injection-risks-3fh2> ·
  <https://turning-point.ae/mcp-engineering/1c1d0df6-84ab-4a85-879f-41b609f0d971>
- RFC 8785 JCS: <https://ftp.funet.fi/rfc/rfc8785.html> ·
  <https://jsonic.io/guides/json-canonicalization>

No CVE numbers or incident statistics are asserted in this document; where
public reporting is PoC-grade rather than confirmed in-the-wild, §2 says so.
