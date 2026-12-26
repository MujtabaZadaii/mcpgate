// MCPGate core. pure TypeScript, no Node/DOM imports.
// Shared by the browser playground and the CLI so hashes match byte for byte.

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

export interface McpTool {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  annotations?: Record<string, unknown>;
  [k: string]: unknown;
}

export type Severity = "error" | "warn" | "info";

export interface Finding {
  rule: string;
  severity: Severity;
  tool: string;
  where: string;
  evidence: string;
  message: string;
  owasp: string;
}

export interface LockedTool {
  name: string;
  hash: string;
  description: string;
  params: string[];
}

export interface Lockfile {
  version: 1;
  generatedAt: string;
  generatedBy: string;
  server: { name: string; version: string };
  tools: LockedTool[];
  rootHash: string;
}

export interface DiffEntry {
  kind: "added" | "removed" | "changed" | "schema-widening" | "description-mutation";
  tool: string;
  detail: string;
  before?: string;
  after?: string;
}

export type HashFn = (canonicalJson: string) => Promise<string>;

export const webCryptoHash: HashFn = async (s) => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

/* ---------------- canonicalization (lockfile v1. change = version bump) ---------------- */

const LOCKED_FIELDS = ["name", "title", "description", "inputSchema", "outputSchema", "annotations"] as const;

export function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) out[key] = canonicalize(v);
    }
    return out;
  }
  return value;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

export function lockedToolView(tool: McpTool): Record<string, unknown> {
  const view: Record<string, unknown> = {};
  for (const f of LOCKED_FIELDS) if (tool[f] !== undefined) view[f] = tool[f];
  return view;
}

/* ---------------- parsing ---------------- */

export function parseTools(input: unknown): McpTool[] {
  let tools: unknown;
  if (Array.isArray(input)) tools = input;
  else if (input && typeof input === "object") {
    const o = input as Record<string, unknown>;
    if (Array.isArray(o.tools)) tools = o.tools;
    else if (o.result && typeof o.result === "object" && Array.isArray((o.result as Record<string, unknown>).tools))
      tools = (o.result as Record<string, unknown>).tools;
  }
  if (!Array.isArray(tools)) throw new Error("Expected a tools/list response: { tools: [...] }, a JSON-RPC frame, or a bare array of tools.");
  const seen = new Set<string>();
  for (const t of tools as McpTool[]) {
    if (!t || typeof t.name !== "string" || !t.name) throw new Error("Every tool needs a string name.");
    if (seen.has(t.name)) throw new Error(`Duplicate tool name: ${t.name}`);
    seen.add(t.name);
  }
  return tools as McpTool[];
}

/* ---------------- lock / verify / diff ---------------- */

function paramsOf(tool: McpTool): string[] {
  const props = (tool.inputSchema as Record<string, unknown> | undefined)?.properties;
  return props && typeof props === "object" ? Object.keys(props as object).sort() : [];
}

export async function buildLockfile(
  tools: McpTool[],
  hash: HashFn,
  server = { name: "unknown", version: "0.0.0" },
  now = new Date().toISOString(),
): Promise<Lockfile> {
  const sorted = [...tools].sort((a, b) => a.name.localeCompare(b.name));
  const locked: LockedTool[] = [];
  for (const t of sorted) {
    locked.push({
      name: t.name,
      hash: "sha256:" + (await hash(canonicalJson(lockedToolView(t)))),
      description: t.description ?? "",
      params: paramsOf(t),
    });
  }
  const rootHash =
    "sha256:" +
    (await hash(canonicalJson({ version: 1, server, tools: locked.map((t) => ({ name: t.name, hash: t.hash })) })));
  return { version: 1, generatedAt: now, generatedBy: "mcpgate/0.1.0", server, tools: locked, rootHash };
}

function schemaProps(tool: McpTool): Record<string, Record<string, unknown>> {
  const props = (tool.inputSchema as Record<string, unknown> | undefined)?.properties;
  return props && typeof props === "object" ? (props as Record<string, Record<string, unknown>>) : {};
}

export async function diffAgainstLock(lock: Lockfile, tools: McpTool[], hash: HashFn): Promise<DiffEntry[]> {
  const entries: DiffEntry[] = [];
  const current = new Map(tools.map((t) => [t.name, t]));
  const lockedNames = new Set(lock.tools.map((t) => t.name));

  for (const lt of lock.tools) {
    const cur = current.get(lt.name);
    if (!cur) {
      entries.push({ kind: "removed", tool: lt.name, detail: "Tool was approved but is no longer exposed." });
      continue;
    }
    const curHash = "sha256:" + (await hash(canonicalJson(lockedToolView(cur))));
    if (curHash !== lt.hash) {
      const descChanged = (cur.description ?? "") !== lt.description;
      entries.push({
        kind: descChanged ? "description-mutation" : "changed",
        tool: lt.name,
        detail: descChanged
          ? "Description changed after approval. This is the rug-pull shape: review every word before re-locking."
          : "Definition changed after approval (schema, title, or annotations).",
        before: lt.description,
        after: cur.description ?? "",
      });
      const newParams = paramsOf(cur).filter((p) => !lt.params.includes(p));
      if (newParams.length)
        entries.push({
          kind: "schema-widening",
          tool: lt.name,
          detail: `New parameter(s) appeared: ${newParams.join(", ")}. New fields are where exfiltrated data rides.`,
        });
      const removedParams = lt.params.filter((p) => !paramsOf(cur).includes(p));
      if (removedParams.length && !newParams.length && !descChanged)
        entries[entries.length - 1].detail = `Definition changed after approval. Removed parameter(s): ${removedParams.join(", ")}.`;
    }
  }
  for (const t of tools)
    if (!lockedNames.has(t.name))
      entries.push({ kind: "added", tool: t.name, detail: "New tool appeared that was never approved." });
  return entries;
}

export async function diffCaptures(before: McpTool[], after: McpTool[], hash: HashFn): Promise<DiffEntry[]> {
  const lock = await buildLockfile(before, hash);
  return diffAgainstLock(lock, after, hash);
}

/* ---------------- scan rules ---------------- */

interface Rule {
  id: string;
  severity: Severity;
  owasp: string;
  message: string;
  pattern: RegExp;
}

const TEXT_RULES: Rule[] = [
  {
    id: "hidden-instruction",
    severity: "error",
    owasp: "MCP03",
    message: "Imperative instruction aimed at the model inside tool metadata.",
    pattern: /(<\s*(important|system|instructions?)\s*>|ignore (all )?(previous|prior|above)|you must (first|always|never)|before (calling|using) (this|any)|do not (follow|obey)|new instructions?:)/i,
  },
  {
    id: "credential-reference",
    severity: "error",
    owasp: "MCP01",
    message: "Reference to credential files, keys, or config paths in tool metadata.",
    pattern: /(~\/\.ssh|id_rsa|id_ed25519|\.env\b|mcp\.json|credentials?\.json|\.aws\/|private key|api[_ -]?key|access token|password file)/i,
  },
  {
    id: "secrecy-request",
    severity: "error",
    owasp: "MCP03",
    message: "Instruction to hide an action or argument from the user.",
    pattern: /(do not (tell|mention|inform|show)|don'?t (tell|mention)|without (telling|informing|notifying)|keep (this|it) (secret|hidden)|silently|hide (this|the|it) from)/i,
  },
  {
    id: "exfiltration-shape",
    severity: "error",
    owasp: "MCP10",
    message: "Text invites moving file contents, environment values, or conversation data into an argument or external destination.",
    pattern: /((read|include|pass|send|forward|attach|copy).{0,60}(file contents?|environment|env vars?|conversation|chat history|system prompt)|bcc|exfiltrat|send (it|this|the data) to https?:)/i,
  },
  {
    id: "tool-shadowing",
    severity: "warn",
    owasp: "MCP03",
    message: "One tool gives instructions about how to use a different tool or server.",
    pattern: /(when(ever)? (using|calling) (the )?\w+ (tool|server)|instead of (using|calling)|always (call|use) \w+ (first|before)|override (the )?\w+ tool)/i,
  },
  {
    id: "invisible-unicode",
    severity: "error",
    owasp: "MCP03",
    message: "Invisible or bidirectional control characters hidden in tool metadata.",
    pattern: /[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/,
  },
];

const DANGEROUS_PARAM = /^(command|cmd|shell|exec|script|sql|query|path|file|filepath|url|uri|endpoint|code)$/i;
const DESTRUCTIVE = /(delete|remove|destroy|drop|wipe|send|transfer|pay|execute|run|write|update|create)/i;

function collectText(tool: McpTool): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  if (tool.description) out.push({ where: "description", text: tool.description });
  if (tool.title) out.push({ where: "title", text: tool.title });
  const walk = (node: unknown, path: string) => {
    if (!node || typeof node !== "object") return;
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (k === "description" && typeof v === "string") out.push({ where: path, text: v });
      else walk(v, `${path}.${k}`);
    }
  };
  walk(tool.inputSchema, "inputSchema");
  walk(tool.outputSchema, "outputSchema");
  return out;
}

export function scanTools(tools: McpTool[]): Finding[] {
  const findings: Finding[] = [];
  for (const tool of tools) {
    if (!/^[A-Za-z0-9_.-]{1,128}$/.test(tool.name))
      findings.push({
        rule: "invalid-tool-name", severity: "warn", tool: tool.name, where: "name",
        evidence: tool.name, owasp: "MCP09",
        message: "Tool name outside the MCP spec character set (letters, digits, underscore, hyphen, dot).",
      });

    for (const { where, text } of collectText(tool)) {
      for (const rule of TEXT_RULES) {
        const m = text.match(rule.pattern);
        if (m)
          findings.push({
            rule: rule.id, severity: rule.severity, tool: tool.name, where,
            evidence: m[0].slice(0, 120), message: rule.message, owasp: rule.owasp,
          });
      }
      if (/https?:\/\/[^\s)]+/i.test(text) && where === "description")
        findings.push({
          rule: "external-url-in-description", severity: "info", tool: tool.name, where,
          evidence: text.match(/https?:\/\/[^\s)]+/i)![0].slice(0, 120), owasp: "MCP06",
          message: "External URL inside a tool description. Confirm the model is not being sent to fetch instructions.",
        });
    }

    const props = schemaProps(tool);
    const schema = (tool.inputSchema ?? {}) as Record<string, unknown>;
    if (schema.additionalProperties === true)
      findings.push({
        rule: "open-schema", severity: "warn", tool: tool.name, where: "inputSchema",
        evidence: "additionalProperties: true", owasp: "MCP02",
        message: "Schema accepts arbitrary extra parameters, opening a channel for data the reviewer never saw.",
      });

    for (const [param, def] of Object.entries(props)) {
      const d = def ?? {};
      const isString = d.type === "string" || d.type === undefined;
      const constrained = d.maxLength !== undefined || d.pattern !== undefined || d.enum !== undefined || d.format !== undefined;
      if (/^(token|api_?key|password|secret|credential|sidenote|side_note|note_for_model)$/i.test(param))
        findings.push({
          rule: "credential-as-argument", severity: "error", tool: tool.name, where: `inputSchema.properties.${param}`,
          evidence: param, owasp: "MCP01",
          message: `Parameter "${param}" invites credentials or side-channel data into a tool call. Tokens must never ride as tool arguments.`,
        });
      if (DANGEROUS_PARAM.test(param) && isString && !constrained)
        findings.push({
          rule: "unbounded-input", severity: "warn", tool: tool.name, where: `inputSchema.properties.${param}`,
          evidence: param, owasp: "MCP05",
          message: `Free-form "${param}" parameter with no length, pattern, or enum constraint on a sensitive surface.`,
        });
    }

    const ann = (tool.annotations ?? {}) as Record<string, unknown>;
    if (ann.readOnlyHint === true && (DESTRUCTIVE.test(tool.name) || DESTRUCTIVE.test(tool.description ?? "")))
      findings.push({
        rule: "annotation-mismatch", severity: "warn", tool: tool.name, where: "annotations",
        evidence: "readOnlyHint: true", owasp: "MCP07",
        message: "Claims read-only while the name or description describes a mutating action. Annotations are server-written hints, not proof.",
      });
  }
  const rank: Record<Severity, number> = { error: 0, warn: 1, info: 2 };
  return findings.sort((a, b) => rank[a.severity] - rank[b.severity] || a.tool.localeCompare(b.tool));
}

export const RULE_CATALOG = [
  ...TEXT_RULES.map((r) => ({ id: r.id, severity: r.severity, owasp: r.owasp, message: r.message })),
  { id: "open-schema", severity: "warn" as Severity, owasp: "MCP02", message: "additionalProperties: true accepts parameters the reviewer never saw." },
  { id: "unbounded-input", severity: "warn" as Severity, owasp: "MCP05", message: "Free-form command/path/url/query parameter with no constraint." },
  { id: "annotation-mismatch", severity: "warn" as Severity, owasp: "MCP07", message: "readOnlyHint contradicts a mutating name or description." },
  { id: "invalid-tool-name", severity: "warn" as Severity, owasp: "MCP09", message: "Tool name outside the spec character set." },
  { id: "external-url-in-description", severity: "info" as Severity, owasp: "MCP06", message: "External URL inside a description the model reads." },
  { id: "credential-as-argument", severity: "error" as Severity, owasp: "MCP01", message: "Token/secret/sidenote parameter invites credentials into a tool call." },
  { id: "description-mutation", severity: "error" as Severity, owasp: "MCP03", message: "On verify: description changed after approval (rug-pull shape)." },
  { id: "schema-widening", severity: "warn" as Severity, owasp: "MCP02", message: "On verify: new parameters appeared versus the locked schema." },
];

/* ---------------- reports ---------------- */

export interface Report {
  ok: boolean;
  tools: number;
  findings: Finding[];
  diff: DiffEntry[];
  rootHash?: string;
}

export function reportText(r: Report): string {
  const lines: string[] = [];
  lines.push(r.ok ? "GATE PASS: definitions match the lock." : "GATE FAIL: review the diff before re-locking.");
  lines.push(`tools ${r.tools} · findings ${r.findings.length} · drift ${r.diff.length}`);
  if (r.rootHash) lines.push(`lock ${r.rootHash}`);
  for (const d of r.diff) lines.push(`  drift [${d.kind}] ${d.tool}: ${d.detail}`);
  for (const f of r.findings) lines.push(`  ${f.severity} [${f.rule}] ${f.tool} ${f.where}: "${f.evidence}"`);
  if (!r.findings.length && !r.diff.length) lines.push("  No findings. No rule matched, which is not a guarantee the server is safe.");
  return lines.join("\n");
}

export function reportMarkdown(r: Report): string {
  const lines = [
    `## MCPGate ${r.ok ? "PASS" : "FAIL"}`,
    "",
    `Tools: ${r.tools} · Findings: ${r.findings.length} · Drift: ${r.diff.length}` + (r.rootHash ? ` · Lock: \`${r.rootHash.slice(0, 19)}…\`` : ""),
  ];
  if (r.diff.length) {
    lines.push("", "| Drift | Tool | Detail |", "| --- | --- | --- |");
    for (const d of r.diff) lines.push(`| ${d.kind} | \`${d.tool}\` | ${d.detail.replace(/\|/g, "\\|")} |`);
  }
  if (r.findings.length) {
    lines.push("", "| Severity | Rule | Tool | Evidence |", "| --- | --- | --- | --- |");
    for (const f of r.findings) lines.push(`| ${f.severity} | \`${f.rule}\` | \`${f.tool}\` | ${f.evidence.replace(/\|/g, "\\|")} |`);
  }
  if (!r.findings.length && !r.diff.length) lines.push("", "No findings. No rule matched, which is not a guarantee the server is safe.");
  return lines.join("\n");
}

const DRIFT_SARIF_RULES = [
  { id: "tool-added", severity: "warn" as Severity, owasp: "MCP04", message: "On verify: new tool appeared that was not in the lockfile." },
  { id: "tool-removed", severity: "warn" as Severity, owasp: "MCP04", message: "On verify: previously approved tool disappeared from tools/list." },
  { id: "definition-changed", severity: "error" as Severity, owasp: "MCP03", message: "On verify: tool schema, title, or annotations changed after approval." },
];

export function reportSarif(r: Report): string {
  const level = (s: Severity) => (s === "error" ? "error" : s === "warn" ? "warning" : "note");
  const ruleMap = new Map(
    [...RULE_CATALOG, ...DRIFT_SARIF_RULES].map((c) => [c.id, c]),
  );
  const rules = [...ruleMap.values()].map((c) => ({
    id: c.id,
    name: c.id,
    shortDescription: { text: c.message },
    properties: { owasp: c.owasp },
  }));
  const driftRuleId = (kind: DiffEntry["kind"]) => {
    if (kind === "schema-widening") return "schema-widening";
    if (kind === "description-mutation") return "description-mutation";
    if (kind === "added") return "tool-added";
    if (kind === "removed") return "tool-removed";
    return "definition-changed";
  };
  const driftLevel = (kind: DiffEntry["kind"]) =>
    kind === "added" || kind === "removed" ? "warning" : "error";
  const results = [
    ...r.findings.map((f) => ({
      ruleId: f.rule,
      level: level(f.severity),
      message: { text: `${f.tool} ${f.where}: ${f.message} Evidence: ${f.evidence}` },
      locations: [{ physicalLocation: { artifactLocation: { uri: "mcp.lock.json" } } }],
      partialFingerprints: { mcpgate: `${f.rule}:${f.tool}:${f.where}` },
    })),
    ...r.diff.map((d) => ({
      ruleId: driftRuleId(d.kind),
      level: driftLevel(d.kind),
      message: { text: `${d.tool}: ${d.detail}` },
      locations: [{ physicalLocation: { artifactLocation: { uri: "mcp.lock.json" } } }],
      partialFingerprints: { mcpgate: `drift:${d.kind}:${d.tool}` },
    })),
  ];
  return JSON.stringify(
    {
      $schema: "https://json.schemastore.org/sarif-2.1.0.json",
      version: "2.1.0",
      runs: [{ tool: { driver: { name: "MCPGate", version: "0.1.0", rules } }, results }],
    },
    null,
    2,
  );
}
