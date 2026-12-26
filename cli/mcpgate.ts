#!/usr/bin/env node
// MCPGate CLI. Node >=22 type-stripping, zero runtime dependencies.
// Exit codes: 0 pass · 1 gate fail · 2 usage/input error · 3 lockfile error
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  buildLockfile, diffAgainstLock, diffCaptures, parseTools, reportMarkdown,
  reportSarif, reportText, scanTools,
  type HashFn, type Lockfile, type Report, type Severity,
} from "../src/lib/core.ts";

const hash: HashFn = async (s) => createHash("sha256").update(s, "utf8").digest("hex");

const USAGE = `mcpgate - lock what you approved, block what changed.

  mcpgate lock   <tools.json|-> [--server name@version] [--out mcp.lock.json] [--force]
  mcpgate verify <tools.json|-> [--lock mcp.lock.json] [--format text|json|md|sarif] [--fail-on error|warn|never]
  mcpgate scan   <tools.json|-> [--format text|json|md|sarif] [--fail-on error|warn|never]
  mcpgate diff   <before.json> <after.json> [--format text|json|md|sarif]
  mcpgate --version

Exit codes: 0 pass · 1 gate fail · 2 usage/input · 3 lockfile error`;

const VALID_FORMATS = new Set(["text", "json", "md", "sarif"]);
const VALID_FAIL_ON = new Set(["error", "warn", "never"]);
const BOOL_FLAGS = new Set(["--force", "--help", "-h", "--version", "-v"]);

function parseServerSpec(raw: string | undefined): { name: string; version: string } {
  if (!raw || !raw.trim()) return { name: "unknown", version: "0.0.0" };
  const s = raw.trim();
  const at = s.lastIndexOf("@");
  if (at > 0) {
    return {
      name: s.slice(0, at) || "unknown",
      version: s.slice(at + 1) || "0.0.0",
    };
  }
  return { name: s, version: "0.0.0" };
}

function parseFlagsAndArgs(args: string[]): { positional: string[]; flags: Map<string, string | true> } {
  const positional: string[] = [];
  const flags = new Map<string, string | true>();
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--") {
      positional.push(...args.slice(i + 1));
      break;
    }
    if (a.startsWith("--") && a.includes("=")) {
      const eq = a.indexOf("=");
      flags.set(a.slice(0, eq), a.slice(eq + 1));
      continue;
    }
    if (BOOL_FLAGS.has(a)) {
      flags.set(a, true);
      continue;
    }
    if (a.startsWith("--")) {
      const next = args[i + 1];
      if (next === undefined || next.startsWith("--")) {
        fail(2, `mcpgate: flag ${a} requires a value`);
      }
      flags.set(a, next);
      i++;
      continue;
    }
    positional.push(a);
  }
  return { positional, flags };
}

function fail(code: number, msg: string): never {
  console.error(msg);
  process.exit(code);
}

function readInput(path: string): unknown {
  try {
    const raw = path === "-" ? readFileSync(0, "utf8") : readFileSync(path, "utf8");
    return JSON.parse(raw);
  } catch (e) {
    fail(2, `mcpgate: cannot read ${path}: ${(e as Error).message}`);
  }
}

function getStrFlag(flags: Map<string, string | true>, name: string, fallback: string): string {
  const v = flags.get(name);
  return typeof v === "string" ? v : fallback;
}

function readLockfile(lockPath: string): Lockfile {
  let raw: string;
  try {
    raw = readFileSync(lockPath, "utf8");
  } catch (e) {
    fail(3, `mcpgate: cannot read lockfile ${lockPath}: ${(e as Error).message}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    fail(3, `mcpgate: invalid JSON in lockfile ${lockPath}: ${(e as Error).message}`);
  }
  if (!parsed || typeof parsed !== "object") {
    fail(3, `mcpgate: invalid lockfile ${lockPath}: expected JSON object`);
  }
  const lock = parsed as Partial<Lockfile>;
  if (lock.version !== 1) {
    fail(3, `mcpgate: unsupported lockfile version ${String(lock.version)}`);
  }
  if (!Array.isArray(lock.tools) || typeof lock.rootHash !== "string") {
    fail(3, `mcpgate: malformed lockfile ${lockPath}: missing tools array or rootHash`);
  }
  return lock as Lockfile;
}

function emit(report: Report, format: string) {
  if (format === "json") console.log(JSON.stringify(report, null, 2));
  else if (format === "md") console.log(reportMarkdown(report));
  else if (format === "sarif") console.log(reportSarif(report));
  else console.log(reportText(report));
}

function gateExit(report: Report, failOn: string): number {
  if (report.diff.length) return 1;
  if (failOn === "never") return 0;
  const rank: Record<Severity, number> = { error: 0, warn: 1, info: 2 };
  const threshold = failOn === "warn" ? 1 : 0;
  return report.findings.some((f) => rank[f.severity] <= threshold) ? 1 : 0;
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === "--help" || cmd === "-h") { console.log(USAGE); return; }
  if (cmd === "--version" || cmd === "-v") { console.log("mcpgate/0.1.0"); return; }

  const { positional, flags } = parseFlagsAndArgs(rest);
  if (flags.has("--help") || flags.has("-h")) { console.log(USAGE); return; }
  const format = getStrFlag(flags, "--format", "text");
  const failOn = getStrFlag(flags, "--fail-on", "error");
  if (!VALID_FORMATS.has(format)) fail(2, `mcpgate: invalid --format "${format}". Expected text, json, md, or sarif.`);
  if (!VALID_FAIL_ON.has(failOn)) fail(2, `mcpgate: invalid --fail-on "${failOn}". Expected error, warn, or never.`);

  try {
    if (cmd === "lock") {
      const [file] = positional;
      if (!file) fail(2, USAGE);
      const tools = parseTools(readInput(file));
      const serverFlag = flags.get("--server");
      const server = parseServerSpec(typeof serverFlag === "string" ? serverFlag : undefined);
      if (serverFlag === undefined) console.error("mcpgate: warning: no --server name@version given; lock binds to unknown@0.0.0");
      const lock = await buildLockfile(tools, hash, server);
      const out = getStrFlag(flags, "--out", "mcp.lock.json");
      if (existsSync(out) && !flags.has("--force")) {
        const existing = readLockfile(out);
        if (existing.rootHash !== lock.rootHash)
          fail(3, `mcpgate: ${out} exists with a different rootHash. Re-locking is re-approval: review the diff, then pass --force.`);
      }
      writeFileSync(out, JSON.stringify(lock, null, 2) + "\n");
      console.log(`locked ${tools.length} tools -> ${out}`);
      console.log(`root ${lock.rootHash}`);
      const findings = scanTools(tools);
      if (findings.length) console.log(reportText({ ok: false, tools: tools.length, findings, diff: [] }));
      return;
    }

    if (cmd === "verify") {
      const [file] = positional;
      if (!file) fail(2, USAGE);
      const tools = parseTools(readInput(file));
      const lockPath = getStrFlag(flags, "--lock", "mcp.lock.json");
      const lock = readLockfile(lockPath);
      const diff = await diffAgainstLock(lock, tools, hash);
      const findings = scanTools(tools);
      const report: Report = { ok: diff.length === 0, tools: tools.length, findings, diff, rootHash: lock.rootHash };
      emit(report, format);
      process.exit(gateExit(report, failOn));
    }

    if (cmd === "scan") {
      const [file] = positional;
      if (!file) fail(2, USAGE);
      const tools = parseTools(readInput(file));
      const findings = scanTools(tools);
      const report: Report = { ok: !findings.some((f) => f.severity === "error"), tools: tools.length, findings, diff: [] };
      emit(report, format);
      process.exit(gateExit(report, failOn));
    }

    if (cmd === "diff") {
      const [before, after] = positional;
      if (!before || !after) fail(2, USAGE);
      const a = parseTools(readInput(before));
      const b = parseTools(readInput(after));
      const diff = await diffCaptures(a, b, hash);
      const report: Report = { ok: diff.length === 0, tools: b.length, findings: scanTools(b), diff };
      emit(report, format);
      process.exit(gateExit(report, failOn));
    }

    fail(2, USAGE);
  } catch (e) {
    fail(2, `mcpgate: ${(e as Error).message}`);
  }
}

main();
