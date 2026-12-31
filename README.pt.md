# lunarpack

**Empacota um repositório em um único arquivo de contexto limpo e sem segredos — ajustado ao seu orçamento de tokens e ordenado pela sua pergunta. Sem dependências, offline, CLI + playground web + servidor MCP.**

[![CI](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml/badge.svg)](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-e7c98b?style=flat-square&labelColor=050510)](LICENSE)

[English](README.md) · [Indonesia](README.id.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Português** · [Русский](README.ru.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md)

## Por que lunarpack

- **Orçamento de tokens respeitado** — `--budget 32k` preenche o espaço com os arquivos mais relevantes, pula os grandes que não cabem e corta o último se preciso.
- **Ordenação por foco** — `--focus "payment retry"` ordena os arquivos pela relevância (conteúdo e caminho).
- **Segredos redigidos por padrão** — chaves GitHub, AWS, Slack, Stripe e Google, chaves privadas, JWTs, tokens bearer, credenciais em URLs, atribuições `password = "…"` e valores `.env` viram `[REDACTED:<regra>]`. Arquivos `.env` nunca são lidos, a menos que você os inclua explicitamente.
- **Varredura inteligente** — respeita `.gitignore`, ignora `node_modules`, saídas de build, lockfiles, binários e arquivos enormes.
- **Playground local** — `lunarpack serve` abre uma interface no navegador com caixas por arquivo, medidor de tokens e download. Escuta apenas em `127.0.0.1`.
- **Servidor MCP incluído** — `lunarpack mcp` expõe `pack_repository`, `list_files` e `pack_tree`.
- **Zero dependências** — apenas a biblioteca padrão do Node 18+.
- **Quatro formatos** — markdown, XML, texto simples e JSON.

## Início rápido

```bash
# direto do GitHub
npx github:lunarjjo/lunarpack . --focus "payment retry" --budget 32k --out context.md

# ou clone e execute
git clone https://github.com/lunarjjo/lunarpack.git
cd lunarpack
node bin/lunarpack.js . --budget 32k > context.md

# playground
node bin/lunarpack.js serve . --port 4173
```

## Opções principais

| opção | significado |
| --- | --- |
| `-f, --focus <texto>` | ordenar por relevância ao tema |
| `-b, --budget <n>` | orçamento de tokens (`32k`, `64000`, `0` = ilimitado) |
| `-F, --format <nome>` | `markdown`, `xml`, `plain`, `json` |
| `-i, --include <glob>` | incluir apenas correspondências |
| `-x, --exclude <glob>` | padrão de exclusão extra |
| `-o, --out <arquivo>` | gravar em arquivo |
| `--list` | ver a lista ordenada e o que cabe |
| `--tree` | mostrar apenas a árvore |
| `--no-redact` | desligar a redação |
| `--max-file <kb>` | ignorar arquivos maiores (padrão 256) |

Comandos: `lunarpack [caminho]`, `lunarpack serve [caminho] [--port N]`, `lunarpack mcp [caminho]`, `lunarpack init [caminho]`.

## Notas de segurança

- A redação é uma rede de proteção forte, não uma garantia. Revise a saída antes de compartilhar.
- Nada sai da sua máquina: sem telemetria, sem rede, sem contas.

Documentação completa em inglês: [README.md](README.md). Licença [MIT](LICENSE).
