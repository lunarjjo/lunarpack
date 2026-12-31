# lunarpack

**Упакуйте репозиторий в один чистый файл контекста без секретов — точно в ваш бюджет токенов и с сортировкой по вашему вопросу. Без зависимостей, офлайн, CLI + веб-площадка + MCP-сервер.**

[![CI](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml/badge.svg)](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-e7c98b?style=flat-square&labelColor=050510)](LICENSE)

[English](README.md) · [Indonesia](README.id.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt.md) · **Русский** · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md)

## Зачем lunarpack

- **Бюджет токенов соблюдается** — `--budget 32k` заполняет место самыми нужными файлами, пропускает слишком большие и при необходимости обрезает последний.
- **Сортировка по фокусу** — `--focus "payment retry"` упорядочивает файлы по релевантности (содержимое и путь).
- **Секреты скрываются по умолчанию** — ключи GitHub, AWS, Slack, Stripe и Google, приватные ключи, JWT, bearer-токены, учётные данные в URL, присваивания `password = "…"` и значения `.env` заменяются на `[REDACTED:<правило>]`. Файлы `.env` не сканируются без явного включения.
- **Умное сканирование** — учитывает `.gitignore`, пропускает `node_modules`, результаты сборки, lock-файлы, бинарники и огромные файлы.
- **Локальная площадка** — `lunarpack serve` открывает интерфейс в браузере с флажками файлов, счётчиком токенов и скачиванием. Слушает только `127.0.0.1`.
- **Встроенный MCP-сервер** — `lunarpack mcp` даёт инструменты `pack_repository`, `list_files` и `pack_tree`.
- **Ноль зависимостей** — только стандартная библиотека Node 18+.
- **Четыре формата** — markdown, XML, обычный текст и JSON.

## Быстрый старт

```bash
# прямо с GitHub
npx github:lunarjjo/lunarpack . --focus "payment retry" --budget 32k --out context.md

# или клонируйте и запустите
git clone https://github.com/lunarjjo/lunarpack.git
cd lunarpack
node bin/lunarpack.js . --budget 32k > context.md

# площадка
node bin/lunarpack.js serve . --port 4173
```

## Основные параметры

| параметр | значение |
| --- | --- |
| `-f, --focus <текст>` | сортировать по релевантности теме |
| `-b, --budget <n>` | бюджет токенов (`32k`, `64000`, `0` = без ограничения) |
| `-F, --format <имя>` | `markdown`, `xml`, `plain`, `json` |
| `-i, --include <glob>` | включить только совпадения |
| `-x, --exclude <glob>` | дополнительный шаблон исключения |
| `-o, --out <файл>` | записать в файл |
| `--list` | показать отсортированный список и что помещается |
| `--tree` | показать только дерево файлов |
| `--no-redact` | отключить скрытие секретов |
| `--max-file <КБ>` | пропускать файлы больше (по умолчанию 256) |

Команды: `lunarpack [путь]`, `lunarpack serve [путь] [--port N]`, `lunarpack mcp [путь]`, `lunarpack init [путь]`.

## Безопасность

- Скрытие секретов — надёжная страховка, но не гарантия. Проверяйте результат перед отправкой.
- Ничего не покидает ваш компьютер: без телеметрии, сети и аккаунтов.

Полная документация на английском: [README.md](README.md). Лицензия [MIT](LICENSE).
