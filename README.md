# MCPGate

**Lock MCP tools before they drift.**

**Live site & browser playground:** https://mcpgate.mujtabahyder.cv/ · **GitHub:** https://github.com/MujtabaZadaii/mcpgate

Open-source static security auditor and SHA-256 lockfile for Model Context Protocol (MCP) servers, built by **Mujtaba Hyder**. Sibling of [TokenLock](https://tokenlock-mujtaba.vercel.app): lockfiles for the contracts AI agents read.

MCPGate snapshots every tool an MCP server exposes (names, titles, descriptions, input/output schemas, and annotations) into `mcp.lock.json`. When a server changes a description or widens a schema after approval, `verify` fails CI and shows the diff before your agent reads it.

## Install via GitHub Packages

Published as `@mujtabazadaii/mcpgate` on GitHub Packages:

```bash
echo "@mujtabazadaii:registry=https://npm.pkg.github.com" >> .npmrc
npm install -D @mujtabazadaii/mcpgate
```

## Quick start

```bash
# Capture a tools/list response to tools.json with your MCP client or inspector, then:
node cli/mcpgate.ts lock tools.json --server weather@1.0.0 --out mcp.lock.json
node cli/mcpgate.ts verify tools.json --lock mcp.lock.json --format sarif
node cli/mcpgate.ts scan tools.json
node cli/mcpgate.ts diff before.json after.json
```

Supported flags: `--format text|json|md|sarif`, `--fail-on error|warn|never`, `--server name@version` (supports scoped names such as `@org/mcp@2.1.0`), `--force` (required to overwrite a lockfile with a different `rootHash`), and `--flag=value` syntax.

Exit codes: `0` pass, `1` gate fail (drift or blocking finding), `2` usage/input error, `3` lockfile error.

## Site and browser playground

Astro + TypeScript + Three.js. The hero checkpoint and playground run the exact same engine as the CLI in your browser using WebCrypto SHA-256. Paste or drop a `tools/list` JSON file, lock it, scan it, simulate a rug pull, and download `mcp.lock.json` or SARIF 2.1.0 directly. Nothing is uploaded.

```bash
npm install
npm run dev      # local site
npm run check    # Astro + TypeScript diagnostics
npm run build    # static dist/
npm test         # unit & CLI tests (node:test)
```

## Honest scope (v1)

- Static auditor for a captured `tools/list` payload. No live MCP client, no runtime proxy, no token-passthrough blocking, no fuzzing.
- A clean scan means no known pattern matched, not that a server is safe.
- If a server keeps definitions identical and changes the code behind a tool, the lock still matches. Pin server versions too.

## Repository layout

- `src/lib/core.ts` — pure TypeScript engine (canonicalize, hash, lock, verify, scan, diff, text/JSON/MD/SARIF)
- `cli/mcpgate.ts` — Node 22+ CLI entry with zero runtime dependencies
- `src/pages/index.astro` — landing page, interactive fragments, Schema.org JSON-LD, SEO/GEO/AEO metadata
- `src/scripts/playground.ts` — hero checkpoint, scroll-synced pipeline, playground, rule explorer, CLI builder
- `src/scripts/gate.ts` — Three.js checkpoint visualizer with WebGL disposal and SVG fallback
- `fixtures/` — `clean.tools.json`, `rugpull.tools.json`, `poisoned.tools.json`
- `tests/core.test.ts` — core + SARIF + CLI tests (`node:test`)
- `public/` — self-hosted fonts, `robots.txt`, `sitemap.xml`, `llms.txt`, `site.webmanifest`, `og.png`
- `.github/` — CI workflow, Dependabot config, issue and pull request templates

## Contributing, security, and license

- Contributions: see [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- Source repository: [github.com/MujtabaZadaii/mcpgate](https://github.com/MujtabaZadaii/mcpgate).
- Vulnerability reports: see [SECURITY.md](SECURITY.md).
- Release history: see [CHANGELOG.md](CHANGELOG.md).
- License: [MIT License](LICENSE) (Copyright 2026 Mujtaba Hyder).

Runs locally. Zero telemetry.
