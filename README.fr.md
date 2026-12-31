# lunarpack

**Empaquetez un dépôt dans un seul fichier de contexte propre et sans secrets — dimensionné à votre budget de tokens et classé selon votre question. Sans dépendances, hors ligne, CLI + terrain de jeu web + serveur MCP.**

[![CI](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml/badge.svg)](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-e7c98b?style=flat-square&labelColor=050510)](LICENSE)

[English](README.md) · [Indonesia](README.id.md) · [Español](README.es.md) · **Français** · [Deutsch](README.de.md) · [Português](README.pt.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md)

## Pourquoi lunarpack

- **Budget de tokens respecté** — `--budget 32k` remplit l'espace avec les fichiers les plus pertinents, ignore les gros fichiers qui ne rentrent pas et tronque le dernier si nécessaire.
- **Classement par focus** — `--focus "payment retry"` classe les fichiers selon leur pertinence (contenu et chemin).
- **Secrets masqués par défaut** — clés GitHub, AWS, Slack, Stripe et Google, clés privées, JWT, jetons bearer, identifiants dans les URL, affectations `password = "…"` et valeurs `.env` deviennent `[REDACTED:<règle>]`. Les fichiers `.env` ne sont jamais analysés sauf inclusion explicite.
- **Analyse intelligente** — respecte `.gitignore`, ignore `node_modules`, sorties de build, lockfiles, binaires et fichiers volumineux.
- **Terrain de jeu local** — `lunarpack serve` ouvre une interface dans le navigateur avec cases par fichier, compteur de tokens et téléchargement. Écoute uniquement sur `127.0.0.1`.
- **Serveur MCP intégré** — `lunarpack mcp` expose `pack_repository`, `list_files` et `pack_tree`.
- **Zéro dépendance** — uniquement la bibliothèque standard de Node 18+.
- **Quatre formats** — markdown, XML, texte brut et JSON.

## Démarrage rapide

```bash
# directement depuis GitHub
npx github:lunarjjo/lunarpack . --focus "payment retry" --budget 32k --out context.md

# ou cloner et exécuter
git clone https://github.com/lunarjjo/lunarpack.git
cd lunarpack
node bin/lunarpack.js . --budget 32k > context.md

# terrain de jeu
node bin/lunarpack.js serve . --port 4173
```

## Options principales

| option | signification |
| --- | --- |
| `-f, --focus <texte>` | classer selon la pertinence au sujet |
| `-b, --budget <n>` | budget de tokens (`32k`, `64000`, `0` = illimité) |
| `-F, --format <nom>` | `markdown`, `xml`, `plain`, `json` |
| `-i, --include <glob>` | n'inclure que les correspondances |
| `-x, --exclude <glob>` | motif d'exclusion supplémentaire |
| `-o, --out <fichier>` | écrire dans un fichier |
| `--list` | voir la liste classée et ce qui rentre |
| `--tree` | afficher seulement l'arborescence |
| `--no-redact` | désactiver le masquage |
| `--max-file <ko>` | ignorer les fichiers plus gros (256 par défaut) |

Commandes : `lunarpack [chemin]`, `lunarpack serve [chemin] [--port N]`, `lunarpack mcp [chemin]`, `lunarpack init [chemin]`.

## Notes de sécurité

- Le masquage est un filet de sécurité solide, pas une garantie. Relisez la sortie avant de la partager.
- Rien ne quitte votre machine : pas de télémétrie, pas de réseau, pas de comptes.

Documentation complète en anglais : [README.md](README.md). Licence [MIT](LICENSE).
