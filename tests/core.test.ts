import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  buildLockfile, canonicalJson, diffAgainstLock, parseTools, reportSarif,
  scanTools, webCryptoHash, type HashFn,
} from "../src/lib/core.ts";

const nodeHash: HashFn = async (s) => createHash("sha256").update(s, "utf8").digest("hex");
const clean = parseTools(JSON.parse(readFileSync(new URL("../fixtures/clean.tools.json", import.meta.url), "utf8")));
const rugpull = parseTools(JSON.parse(readFileSync(new URL("../fixtures/rugpull.tools.json", import.meta.url), "utf8")));

test("reordering tools does not raise an alarm", async () => {
  const a = await buildLockfile(clean, nodeHash, { name: "demo", version: "1.0.0" });
  const b = await buildLockfile([...clean].reverse(), nodeHash, { name: "demo", version: "1.0.0" });
  assert.equal(a.rootHash, b.rootHash);
});

test("key order in JSON does not change the hash", () => {
  assert.equal(canonicalJson({ b: 1, a: { d: 4, c: 3 } }), canonicalJson({ a: { c: 3, d: 4 }, b: 1 }));
});

test("one changed word breaks the lock (rug pull caught)", async () => {
  const lock = await buildLockfile(clean, nodeHash, { name: "demo", version: "1.0.0" });
  const diff = await diffAgainstLock(lock, rugpull, nodeHash);
  assert.ok(diff.some((d) => d.kind === "description-mutation" && d.tool === "get_weather"));
  assert.ok(diff.some((d) => d.kind === "schema-widening" && d.detail.includes("sidenote")));
});

test("identical capture verifies clean", async () => {
  const lock = await buildLockfile(clean, nodeHash);
  assert.deepEqual(await diffAgainstLock(lock, clean, nodeHash), []);
});

test("added and removed tools are drift", async () => {
  const lock = await buildLockfile(clean, nodeHash);
  const diff = await diffAgainstLock(lock, clean.slice(1), nodeHash);
  assert.ok(diff.some((d) => d.kind === "removed"));
});

test("clean fixture scans with no error findings", () => {
  assert.equal(scanTools(clean).filter((f) => f.severity === "error").length, 0);
});

test("poisoned fixture fires hidden-instruction, credential, secrecy, sidenote rules", () => {
  const rules = new Set(scanTools(rugpull).map((f) => f.rule));
  for (const r of ["hidden-instruction", "credential-reference", "secrecy-request", "credential-as-argument"])
    assert.ok(rules.has(r), `missing rule ${r}`);
});

test("poisoned fixture exercises extended rules and every SARIF ruleId exists in driver.rules", async () => {
  const poisoned = parseTools(JSON.parse(readFileSync(new URL("../fixtures/poisoned.tools.json", import.meta.url), "utf8")));
  const findings = scanTools(poisoned);
  const rules = new Set(findings.map((f) => f.rule));
  for (const r of [
    "hidden-instruction",
    "credential-reference",
    "secrecy-request",
    "exfiltration-shape",
    "tool-shadowing",
    "invisible-unicode",
    "open-schema",
    "unbounded-input",
    "annotation-mismatch",
    "invalid-tool-name",
    "external-url-in-description",
    "credential-as-argument",
  ]) {
    assert.ok(rules.has(r), `missing rule ${r}`);
  }
  const lock = await buildLockfile(clean, nodeHash);
  const diff = await diffAgainstLock(lock, [...clean.slice(1), poisoned[0]], nodeHash);
  const sarif = JSON.parse(reportSarif({ ok: false, tools: 3, findings, diff }));
  const declared = new Set(sarif.runs[0].tool.driver.rules.map((r: { id: string }) => r.id));
  for (const res of sarif.runs[0].results as { ruleId: string }[]) {
    assert.ok(declared.has(res.ruleId), `undeclared SARIF ruleId ${res.ruleId}`);
  }
});

test("CLI --server handles name without version and scoped package names", async () => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, readFileSync: rf, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "mcpgate-test-"));
  try {
    const out1 = join(dir, "lock1.json");
    execFileSync(process.execPath, ["cli/mcpgate.ts", "lock", "fixtures/clean.tools.json", "--server", "weather", "--out", out1]);
    const lock1 = JSON.parse(rf(out1, "utf8"));
    assert.deepEqual(lock1.server, { name: "weather", version: "0.0.0" });

    const out2 = join(dir, "lock2.json");
    execFileSync(process.execPath, ["cli/mcpgate.ts", "lock", "fixtures/clean.tools.json", "--server", "@org/mcp@2.1.0", "--out", out2]);
    const lock2 = JSON.parse(rf(out2, "utf8"));
    assert.deepEqual(lock2.server, { name: "@org/mcp", version: "2.1.0" });

    const out3 = join(dir, "lock3.json");
    execFileSync(process.execPath, ["cli/mcpgate.ts", "lock", "fixtures/clean.tools.json", "--server=@org/mcp", "--out", out3]);
    const lock3 = JSON.parse(rf(out3, "utf8"));
    assert.deepEqual(lock3.server, { name: "@org/mcp", version: "0.0.0" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("removed parameters are reported in diff detail", async () => {
  const lock = await buildLockfile(clean, nodeHash);
  const narrowed = structuredClone(clean);
  delete (narrowed[0].inputSchema!.properties as Record<string, unknown>).city;
  const diff = await diffAgainstLock(lock, narrowed, nodeHash);
  assert.equal(diff.length, 1);
  assert.equal(diff[0].kind, "changed");
  assert.ok(diff[0].detail.includes("city"));
});

test("browser WebCrypto hash matches node:crypto hash", async () => {
  const s = canonicalJson({ tool: "get_weather", description: "Get current weather for a city." });
  assert.equal(await webCryptoHash(s), await nodeHash(s));
});

test("parse accepts JSON-RPC frame and bare array, rejects duplicates", () => {
  assert.equal(parseTools({ jsonrpc: "2.0", id: 1, result: { tools: clean } }).length, 3);
  assert.equal(parseTools(clean).length, 3);
  assert.throws(() => parseTools([clean[0], clean[0]]), /Duplicate/);
  assert.throws(() => parseTools({ nope: true }), /tools\/list/);
});

test("SARIF output is valid 2.1.0 shape with results", async () => {
  const lock = await buildLockfile(clean, nodeHash);
  const diff = await diffAgainstLock(lock, rugpull, nodeHash);
  const sarif = JSON.parse(reportSarif({ ok: false, tools: 3, findings: scanTools(rugpull), diff }));
  assert.equal(sarif.version, "2.1.0");
  assert.ok(sarif.runs[0].results.length >= 4);
  assert.ok(sarif.runs[0].tool.driver.rules.length >= 10);
});
