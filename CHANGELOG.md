# Changelog

All notable changes to MCPGate are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-26

### Added

- Pure TypeScript engine (`src/lib/core.ts`) shared between Node 22+ CLI and browser playground.
- Canonical SHA-256 lockfile format (`mcp.lock.json` v1) covering `name`, `title`, `description`, `inputSchema`, `outputSchema`, and `annotations`.
- Zero-dependency CLI (`cli/mcpgate.ts`) supporting `lock`, `verify`, `scan`, and `diff`, `--flag=value` syntax, scoped `--server` names, `--force` re-lock guard, and exit codes `0`, `1`, `2`, `3`.
- 14 deterministic metadata poisoning rules mapped to OWASP MCP Top 10 plus lockfile drift rules (`tool-added`, `tool-removed`, `definition-changed`, `description-mutation`, `schema-widening`).
- Valid SARIF 2.1.0, JSON, Markdown, and text reporters.
- Interactive web playground with live hero checkpoint, scroll-synced pipeline inspector, drag-and-drop JSON input, local `mcp.lock.json` / SARIF downloads, rule filter tabs, CLI/GitHub Actions workflow builder, and Three.js checkpoint visualizer with SVG fallback.
- Fixtures (`clean.tools.json`, `rugpull.tools.json`, `poisoned.tools.json`) and 13 automated tests (`node:test`).
- Full SEO/GEO/AEO metadata, JSON-LD `@graph`, `robots.txt`, `sitemap.xml`, `llms.txt`, `site.webmanifest`, and Open Graph image (`public/og.png`).
- MIT License, contributor docs, security policy, issue/PR templates, Dependabot config, and GitHub Actions CI workflow.

