# lunarpack

**リポジトリを、秘密情報を除いた 1 つのきれいなコンテキストファイルにまとめます。トークン予算に収まるよう調整し、質問に合わせて順位付け。依存ゼロ、オフライン、CLI + Web プレイグラウンド + MCP サーバー。**

[![CI](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml/badge.svg)](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-e7c98b?style=flat-square&labelColor=050510)](LICENSE)

[English](README.md) · [Indonesia](README.id.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt.md) · [Русский](README.ru.md) · **日本語** · [简体中文](README.zh-CN.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md)

## 特徴

- **トークン予算を厳守** — `--budget 32k` で最も関連するファイルから詰め込み、収まらない大きなファイルは飛ばし、必要なら最後の 1 つを切り詰めます。
- **フォーカス順位付け** — `--focus "payment retry"` で内容とパスの関連度に応じて並べます。
- **秘密情報を既定で伏せ字に** — GitHub / AWS / Slack / Stripe / Google のキー、秘密鍵、JWT、Bearer トークン、URL 内の認証情報、`password = "…"` の代入、`.env` の値が `[REDACTED:<ルール>]` になります。`.env` は明示的に含めない限り読みません。
- **賢いスキャン** — `.gitignore` を尊重し、`node_modules`、ビルド出力、ロックファイル、バイナリ、巨大ファイルを飛ばします。
- **ローカルプレイグラウンド** — `lunarpack serve` でブラウザ UI が開きます。ファイルごとのチェックボックス、トークンメーター、ダウンロード付き。`127.0.0.1` のみで待ち受けます。
- **MCP サーバー内蔵** — `lunarpack mcp` が `pack_repository`、`list_files`、`pack_tree` を提供します。
- **依存ゼロ** — Node 18+ の標準ライブラリだけ。
- **4 つの出力形式** — markdown、XML、プレーンテキスト、JSON。

## クイックスタート

```bash
# GitHub から直接
npx github:lunarjjo/lunarpack . --focus "payment retry" --budget 32k --out context.md

# またはクローンして実行
git clone https://github.com/lunarjjo/lunarpack.git
cd lunarpack
node bin/lunarpack.js . --budget 32k > context.md

# プレイグラウンド
node bin/lunarpack.js serve . --port 4173
```

## 主なオプション

| オプション | 意味 |
| --- | --- |
| `-f, --focus <語句>` | 関連度で並べ替え |
| `-b, --budget <n>` | トークン予算（`32k`、`64000`、`0` = 無制限） |
| `-F, --format <名前>` | `markdown`、`xml`、`plain`、`json` |
| `-i, --include <glob>` | 一致するファイルだけ |
| `-x, --exclude <glob>` | 追加の除外パターン |
| `-o, --out <ファイル>` | ファイルへ出力 |
| `--list` | 順位付き一覧と収まるファイルを表示 |
| `--tree` | ツリーだけ表示 |
| `--no-redact` | 伏せ字を無効化 |
| `--max-file <KB>` | これより大きいファイルを飛ばす（既定 256） |

コマンド: `lunarpack [パス]`、`lunarpack serve [パス] [--port N]`、`lunarpack mcp [パス]`、`lunarpack init [パス]`。

## セキュリティ

- 伏せ字は強力な安全網ですが保証ではありません。共有前に出力を確認してください。
- テレメトリもネットワーク通信もアカウントもありません。

詳しいドキュメント（英語）: [README.md](README.md)。ライセンス [MIT](LICENSE)。
