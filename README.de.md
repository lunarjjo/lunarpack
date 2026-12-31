# lunarpack

**Packt ein Repository in eine saubere, geheimnisfreie Kontextdatei — passend zu deinem Token-Budget und sortiert nach deiner Frage. Keine Abhängigkeiten, offline, CLI + Web-Spielwiese + MCP-Server.**

[![CI](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml/badge.svg)](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-e7c98b?style=flat-square&labelColor=050510)](LICENSE)

[English](README.md) · [Indonesia](README.id.md) · [Español](README.es.md) · [Français](README.fr.md) · **Deutsch** · [Português](README.pt.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md)

## Warum lunarpack

- **Token-Budget wird eingehalten** — `--budget 32k` füllt den Platz mit den relevantesten Dateien, überspringt zu große Dateien und kürzt die letzte bei Bedarf.
- **Fokus-Ranking** — `--focus "payment retry"` sortiert Dateien nach Relevanz (Inhalt und Pfad).
- **Geheimnisse standardmäßig geschwärzt** — GitHub-, AWS-, Slack-, Stripe- und Google-Schlüssel, private Schlüssel, JWTs, Bearer-Token, Zugangsdaten in URLs, `password = "…"`-Zuweisungen und `.env`-Werte werden zu `[REDACTED:<Regel>]`. `.env`-Dateien werden nur gescannt, wenn du sie ausdrücklich einbeziehst.
- **Intelligentes Scannen** — beachtet `.gitignore`, überspringt `node_modules`, Build-Ausgaben, Lockfiles, Binärdateien und riesige Dateien.
- **Lokale Spielwiese** — `lunarpack serve` öffnet eine Oberfläche im Browser mit Datei-Kästchen, Token-Anzeige und Download. Hört nur auf `127.0.0.1`.
- **MCP-Server integriert** — `lunarpack mcp` bietet `pack_repository`, `list_files` und `pack_tree`.
- **Keine Abhängigkeiten** — nur die Node-18+-Standardbibliothek.
- **Vier Formate** — Markdown, XML, Klartext und JSON.

## Schnellstart

```bash
# direkt von GitHub
npx github:lunarjjo/lunarpack . --focus "payment retry" --budget 32k --out context.md

# oder klonen und ausführen
git clone https://github.com/lunarjjo/lunarpack.git
cd lunarpack
node bin/lunarpack.js . --budget 32k > context.md

# Spielwiese
node bin/lunarpack.js serve . --port 4173
```

## Wichtigste Optionen

| Option | Bedeutung |
| --- | --- |
| `-f, --focus <Text>` | nach Relevanz zum Thema sortieren |
| `-b, --budget <n>` | Token-Budget (`32k`, `64000`, `0` = unbegrenzt) |
| `-F, --format <Name>` | `markdown`, `xml`, `plain`, `json` |
| `-i, --include <Glob>` | nur passende Dateien einbeziehen |
| `-x, --exclude <Glob>` | zusätzliches Ausschlussmuster |
| `-o, --out <Datei>` | in eine Datei schreiben |
| `--list` | sortierte Liste und was passt anzeigen |
| `--tree` | nur den Dateibaum zeigen |
| `--no-redact` | Schwärzung ausschalten |
| `--max-file <KB>` | größere Dateien überspringen (Standard 256) |

Befehle: `lunarpack [Pfad]`, `lunarpack serve [Pfad] [--port N]`, `lunarpack mcp [Pfad]`, `lunarpack init [Pfad]`.

## Sicherheitshinweise

- Schwärzung ist ein starkes Sicherheitsnetz, keine Garantie. Prüfe die Ausgabe vor dem Teilen.
- Nichts verlässt deinen Rechner: keine Telemetrie, kein Netzwerk, keine Konten.

Vollständige Dokumentation auf Englisch: [README.md](README.md). Lizenz [MIT](LICENSE).
