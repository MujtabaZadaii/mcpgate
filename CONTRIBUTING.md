# Contributing to MCPGate

Thanks for helping improve MCPGate.

## Development setup

Requires Node.js 22 or newer (for native TypeScript type-stripping).

```bash
npm install
npm run dev      # run site and playground locally
npm run check    # Astro + TypeScript diagnostics
npm test         # unit and CLI tests (node:test)
npm run build    # static production build in dist/
```

## Architecture rules

1. **Keep `src/lib/core.ts` pure.** No `node:*` imports and no DOM APIs. Platform hashing is injected via `HashFn` so browser WebCrypto hashes and Node `node:crypto` hashes remain byte-identical.
2. **Use erasable TypeScript syntax** in `src/lib/core.ts`, `cli/mcpgate.ts`, and `tests/*.test.ts` (no `enum`, no parameter properties, no namespaces) so Node 22 executes them directly without a build step.
3. **Never change canonicalization silently.** Changing `LOCKED_FIELDS` or key-sorting rules in `src/lib/core.ts` requires a lockfile format version bump and updated tests.
4. **Stay honest about scope.** Every scan rule must cite the exact matched text as evidence. Do not claim a clean scan proves a server is safe.

## Pull request checklist

- Run `npm run check`, `npm test`, and `npm run build` locally.
- Add or update tests in `tests/core.test.ts` for any bug fix, CLI flag, or scan rule.
- Update `CHANGELOG.md` and `README.md` when behavior or flags change.
- Keep synthetic attack strings inside `fixtures/` only; never submit real credentials or client payloads.

