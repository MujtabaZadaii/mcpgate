# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| `0.1.x` | Yes |

## Reporting a vulnerability

Please **do not** open a public GitHub issue for suspected security vulnerabilities.

Use **GitHub Private Vulnerability Reporting** (`Security` tab -> `Report a vulnerability`) once enabled on the repository. Include:

- Affected file or CLI command
- Minimal reproduction payload (synthetic only, no real secrets)
- Expected versus actual behavior

## Scope notes (honest boundary)

These known limitations are documented design boundaries rather than vulnerabilities:

- MCPGate is a static auditor for captured `tools/list` JSON payloads; it does not connect to live MCP servers, proxy runtime traffic, or inspect tool outputs.
- Pattern-based scan rules are heuristic and can miss novel prompt-injection wording.
- If a server changes backend code while keeping tool definitions identical, `mcp.lock.json` still matches.

Issues that **are** in scope include canonicalization bypasses (changed tool definitions producing the same hash), CLI exit-code bugs, lockfile validation bypasses, and HTML/XSS escaping bugs in the browser playground.

