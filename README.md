# lunarpack

**Pack a repository into one clean, secret-free context file — fitted to your token budget and ranked by what you ask. Zero dependencies, offline, CLI + web playground + MCP server.**

[![CI](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml/badge.svg)](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-e7c98b?style=flat-square&labelColor=050510)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D18-5fd0a0?style=flat-square&labelColor=050510)](package.json)
[![dependencies](https://img.shields.io/badge/dependencies-0-a78bfa?style=flat-square&labelColor=050510)](package.json)
[![MCP](https://img.shields.io/badge/MCP-ready-7c5cff?style=flat-square&labelColor=050510)](#mcp-server)

**English** · [Indonesia](README.id.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md)

![lunarpack playground](docs/screenshot.png)

Your AI assistant does not need your whole repository. It needs **the right files**, with **the secrets removed**, fitting **the tokens you have**.

lunarpack does exactly that. Point it at a repository, optionally say what you are working on and how many tokens you can spend, and get back one context document that is safe to paste or pipe. No accounts, no network calls, no dependencies.

## Why lunarpack

- **Token budget, enforced** — `--budget 32k` fills the space with the most relevant files, skips big ones that do not fit, and trims the last one if needed. The output stays inside the budget.
- **Focus ranking** — `--focus "payment retry"` ranks files by how well they match your question (content + path relevance), with a sensible role order (README, manifests, entry points first; tests last) as tie-breaker.
- **Secrets redacted by default** — GitHub, AWS, Slack, Stripe and Google keys, private keys, JWTs, bearer tokens, credentials in URLs, `password = "…"` assignments and `.env` values become `[REDACTED:<rule>]`. Key names survive so the code still reads normally. `.env` files are never scanned unless you include them explicitly.
- **Smart scanning** — honors `.gitignore`, skips `node_modules`, build output, lockfiles, minified bundles, binaries and huge files. Sorted, deterministic, byte-identical output for the same input.
- **Local playground** — `lunarpack serve` opens a little studio in your browser: focus box, budget selector, per-file checkboxes, live token meter, format switch, copy and download. Binds `127.0.0.1` only.
- **MCP server built in** — `lunarpack mcp` gives MCP-capable agents three tools (`pack_repository`, `list_files`, `pack_tree`) over stdio, confined to one root directory.
- **Zero dependencies** — Node 18+ standard library only. No install step, no lockfile, works offline.
- **Four output formats** — markdown (default), XML, plain text, JSON.

## Quick start

```bash
# straight from GitHub — no clone, no install
npx github:lunarjjo/lunarpack . --focus "payment retry" --budget 32k --out context.md

# or clone and run
git clone https://github.com/lunarjjo/lunarpack.git
cd lunarpack
node bin/lunarpack.js . --budget 32k > context.md

# put `lunarpack` on your PATH
npm link        # or: npm install -g .
```

Requirements: Node.js 18 or newer. Nothing else.

## Examples

```bash
# what fits? preview the ranked list before packing
lunarpack . --focus "secret redaction" --budget 8k --list

# pack only the most relevant files into a markdown context
lunarpack . --focus "secret redaction" --budget 8k --out context.md

# XML for pipelines that prefer tags
lunarpack . --budget 64k --format xml --out context.xml

# only TypeScript sources, tests excluded
lunarpack . --include "src/**/*.ts" --exclude "src/**/*.test.ts" --budget 32k

# just the map
lunarpack . --tree

# the live playground
lunarpack serve . --port 4173
# → http://127.0.0.1:4173
```

The `--list` view marks every file as packed or omitted and shows its rank score (run on this repository, output shortened):

```text
[x] packed  ~3.3k  README.md                 readme  score 259.14
[x] packed  ~1.7k  .github/workflows/ci.yml  config  score 244.39
[x] packed  ~2.8k  src/redact.js             source  score 203.33
[ ] budget  ~2.7k  README.id.md              readme  score 192.89
4/41 files packed · ~7,988 tokens · budget 8k · focus "secret redaction"
```

## Pack options

| option | meaning |
| --- | --- |
| `-f, --focus <text>` | rank files by relevance to a question or topic; repeatable |
| `-b, --budget <n>` | token budget — `32k`, `64000`, `1.5M`; `0` = unlimited (default) |
| `-F, --format <name>` | `markdown` (default), `xml`, `plain`, `json` |
| `-i, --include <glob>` | only consider files matching this glob; repeatable |
| `-x, --exclude <glob>` | extra ignore pattern; repeatable |
| `-o, --out <file>` | write to a file instead of stdout, with a one-line summary |
| `--list` | show the ranked file list and what fits in the budget |
| `--tree` | print only the file tree |
| `--no-redact` | turn secret redaction off (not recommended) |
| `--no-gitignore` | ignore `.gitignore` rules |
| `--max-file <kb>` | skip files larger than this many kilobytes (default 256) |
| `--config <file>` | read config from a specific file |
| `--no-config` | do not read `.lunarpack.json` |
| `-h, --help` / `-v, --version` | help / version |

Commands: `lunarpack [path]` (pack), `lunarpack serve [path] [--port N]`, `lunarpack mcp [path]`, `lunarpack init [path]`.

## Configuration

Drop a `.lunarpack.json` in the repository root (or generate one with `lunarpack init`). Command-line options override it.

```json
{
  "budget": 32000,
  "format": "markdown",
  "redact": true,
  "focus": "",
  "include": [],
  "exclude": ["*.snap", "fixtures/**"],
  "maxFileBytes": 262144
}
```

## Output formats

- **markdown** — a header summary, a fenced file tree, then every packed file in its own fenced block with a language hint. Great for pasting into a chat or saving as `CONTEXT.md`.
- **xml** — `<lunarpack root="…" files="…" tokens="…">` with `<tree>` and escaped `<file path="…" language="…">` elements.
- **plain** — `===== FILE: path (language, ~tokens tokens) =====` blocks. Easy to grep.
- **json** — a manifest with per-file content, language, token count and redaction report.

The summary line always shows: packed file count, estimated tokens, budget, focus, how many secrets were redacted and how many files were omitted.

## MCP server

`lunarpack mcp [path]` starts a stdio MCP server (newline-delimited JSON-RPC 2.0) that serves the given directory. Register it in any MCP-capable client:

```json
{
  "mcpServers": {
    "lunarpack": {
      "command": "npx",
      "args": ["github:lunarjjo/lunarpack", "mcp", "/path/to/repo"]
    }
  }
}
```

| tool | what it returns |
| --- | --- |
| `pack_repository` | a packed context document — arguments: `path` (subdirectory), `focus`, `budget`, `format`, `redact` |
| `list_files` | the ranked file list with token counts — arguments: `path`, `focus` |
| `pack_tree` | the compact file tree — argument: `path` |

Path arguments are resolved inside the served root and rejected if they point outside it. Tool failures come back as tool results with `isError: true`, never as protocol crashes.

## How it works

1. **Scan** — walks the tree deterministically, honoring `.gitignore`, skipping noise and binaries, reading at most 256 KB per file.
2. **Redact** — runs rule-based secret detection on every file before anything else happens. Only the value is replaced; keys, quotes and structure stay.
3. **Rank** — scores files by focus relevance (saturated term frequency × inverse document frequency over content and path) plus a role prior.
4. **Fit** — fills the budget greedily in ranked order; leftover space goes to smaller lower-ranked files; if nothing fits, the top file is truncated and marked.
5. **Render** — writes markdown, XML, plain text or JSON and re-checks the rendered estimate against the budget.

Everything is pure Node.js standard library. Same files + same options = same bytes.

## Security notes

- Redaction is a strong safety net, not a guarantee. Review the output before you share it.
- `.env` files, lockfiles, minified bundles and binaries are skipped by default. `--include` can override that for a specific file.
- Nothing leaves your machine: no telemetry, no network calls, no accounts.
- The playground server listens on `127.0.0.1` and only serves its three static assets plus `/api/pack` for the directory it was started in.
- Token counts are estimates (roughly ±15% on source code), used for budgeting — not exact tokenizer output.

## Limitations

- Reads the root `.gitignore` only (nested `.gitignore` files are not merged).
- Token estimation is heuristic, deliberately dependency-free.
- Binary and non-UTF-8 files are skipped, not converted.

## Development

```bash
node --test        # 119 tests, no dependencies
node bin/lunarpack.js . --list
```

## License

[MIT](LICENSE) © 2026 lunarjjo
