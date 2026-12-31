# Changelog

## 0.1.0 — 2026-12-31

First release.

- `lunarpack [path]` packs a repository into one deterministic, secret-free context file.
- Token budget with greedy ranked selection, leftover-space reuse and truncation of the last-resort top file.
- Focus ranking: saturated term frequency × inverse document frequency over content and path, plus a role prior.
- Secret redaction on by default: GitHub, AWS, Slack, Stripe and Google keys, private key blocks, JWTs, bearer tokens, URL credentials, secret assignments, `.env` values.
- Deterministic scanner: root `.gitignore`, default skips (dependencies, build output, lockfiles, minified bundles, binaries, `.env`), include/exclude globs, size limit.
- Output formats: markdown, XML, plain text, JSON.
- Local web playground (`lunarpack serve`) with focus box, budget selector, per-file checkboxes, live token meter, copy/download.
- MCP server over stdio (`lunarpack mcp`) with `pack_repository`, `list_files` and `pack_tree`, confined to the served root.
- `lunarpack init` starter config, `.lunarpack.json` support, `--list` and `--tree` views.
- Zero runtime dependencies; Node.js 18+; 119 tests.
