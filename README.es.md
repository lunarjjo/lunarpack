# lunarpack

**Empaqueta un repositorio en un único archivo de contexto limpio y sin secretos, ajustado a tu presupuesto de tokens y ordenado según lo que preguntas. Sin dependencias, sin conexión, CLI + playground web + servidor MCP.**

[![CI](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml/badge.svg)](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-e7c98b?style=flat-square&labelColor=050510)](LICENSE)

[English](README.md) · [Indonesia](README.id.md) · **Español** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md)

## Por qué lunarpack

- **Presupuesto de tokens respetado** — `--budget 32k` rellena el espacio con los archivos más relevantes, omite los grandes que no caben y recorta el último si hace falta.
- **Orden por foco** — `--focus "payment retry"` ordena los archivos según su relevancia (contenido y ruta).
- **Secretos redactados por defecto** — claves de GitHub, AWS, Slack, Stripe y Google, claves privadas, JWT, tokens bearer, credenciales en URL, asignaciones `password = "…"` y valores `.env` se convierten en `[REDACTED:<regla>]`. Los archivos `.env` nunca se escanean salvo que los incluyas.
- **Escaneo inteligente** — respeta `.gitignore`, omite `node_modules`, salidas de compilación, lockfiles, binarios y archivos enormes.
- **Playground local** — `lunarpack serve` abre una interfaz en el navegador con casillas por archivo, medidor de tokens y descarga. Solo escucha en `127.0.0.1`.
- **Servidor MCP incluido** — `lunarpack mcp` expone `pack_repository`, `list_files` y `pack_tree`.
- **Cero dependencias** — solo la biblioteca estándar de Node 18+.
- **Cuatro formatos** — markdown, XML, texto plano y JSON.

## Inicio rápido

```bash
# directamente desde GitHub
npx github:lunarjjo/lunarpack . --focus "payment retry" --budget 32k --out context.md

# o clona y ejecuta
git clone https://github.com/lunarjjo/lunarpack.git
cd lunarpack
node bin/lunarpack.js . --budget 32k > context.md

# playground
node bin/lunarpack.js serve . --port 4173
```

## Opciones principales

| opción | significado |
| --- | --- |
| `-f, --focus <texto>` | ordena por relevancia al tema |
| `-b, --budget <n>` | presupuesto de tokens (`32k`, `64000`, `0` = ilimitado) |
| `-F, --format <nombre>` | `markdown`, `xml`, `plain`, `json` |
| `-i, --include <glob>` | incluir solo las coincidencias |
| `-x, --exclude <glob>` | patrón de exclusión adicional |
| `-o, --out <archivo>` | escribir a un archivo |
| `--list` | ver la lista ordenada y qué cabe |
| `--tree` | mostrar solo el árbol |
| `--no-redact` | desactivar la redacción |
| `--max-file <kb>` | omitir archivos mayores (por defecto 256) |

Comandos: `lunarpack [ruta]`, `lunarpack serve [ruta] [--port N]`, `lunarpack mcp [ruta]`, `lunarpack init [ruta]`.

## Notas de seguridad

- La redacción es una red de seguridad, no una garantía. Revisa la salida antes de compartirla.
- Nada sale de tu máquina: sin telemetría, sin red, sin cuentas.

Documentación completa en inglés: [README.md](README.md). Licencia [MIT](LICENSE).
