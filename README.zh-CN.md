# lunarpack

**把一个仓库打包成一份干净、去除敏感信息的上下文文件 — 适配你的 token 预算，并按你的问题排序。零依赖、离线、CLI + 网页演示台 + MCP 服务器。**

[![CI](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml/badge.svg)](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-e7c98b?style=flat-square&labelColor=050510)](LICENSE)

[English](README.md) · [Indonesia](README.id.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · **简体中文** · [한국어](README.ko.md) · [हिन्दी](README.hi.md)

## 为什么选择 lunarpack

- **严格遵守 token 预算** — `--budget 32k` 会用最相关的文件填满空间，跳过放不下的大文件，必要时截断最后一个。
- **按重点排序** — `--focus "payment retry"` 根据内容与路径的相关性排列文件。
- **默认遮盖敏感信息** — GitHub、AWS、Slack、Stripe、Google 密钥、私钥、JWT、Bearer 令牌、URL 中的凭据、`password = "…"` 赋值以及 `.env` 的值都会变成 `[REDACTED:<规则>]`。除非显式包含，否则不会扫描 `.env` 文件。
- **智能扫描** — 遵循 `.gitignore`，跳过 `node_modules`、构建产物、锁文件、二进制文件和超大文件。
- **本地演示台** — `lunarpack serve` 在浏览器中打开界面：按文件勾选、实时 token 计量条、复制与下载。只监听 `127.0.0.1`。
- **内置 MCP 服务器** — `lunarpack mcp` 提供 `pack_repository`、`list_files` 和 `pack_tree`。
- **零依赖** — 仅使用 Node 18+ 标准库。
- **四种输出格式** — markdown、XML、纯文本和 JSON。

## 快速开始

```bash
# 直接从 GitHub 运行
npx github:lunarjjo/lunarpack . --focus "payment retry" --budget 32k --out context.md

# 或克隆后运行
git clone https://github.com/lunarjjo/lunarpack.git
cd lunarpack
node bin/lunarpack.js . --budget 32k > context.md

# 演示台
node bin/lunarpack.js serve . --port 4173
```

## 主要选项

| 选项 | 含义 |
| --- | --- |
| `-f, --focus <文本>` | 按主题相关性排序 |
| `-b, --budget <n>` | token 预算（`32k`、`64000`、`0` = 不限） |
| `-F, --format <名称>` | `markdown`、`xml`、`plain`、`json` |
| `-i, --include <glob>` | 只包含匹配文件 |
| `-x, --exclude <glob>` | 额外的排除模式 |
| `-o, --out <文件>` | 写入文件 |
| `--list` | 显示排序后的文件列表及可容纳项 |
| `--tree` | 只显示目录树 |
| `--no-redact` | 关闭敏感信息遮盖 |
| `--max-file <KB>` | 跳过更大的文件（默认 256） |

命令：`lunarpack [路径]`、`lunarpack serve [路径] [--port N]`、`lunarpack mcp [路径]`、`lunarpack init [路径]`。

## 安全说明

- 遮盖是强大的安全网，但不是保证。分享前请检查输出。
- 没有任何数据离开你的电脑：无遥测、无网络、无账户。

完整文档（英文）：[README.md](README.md)。许可证 [MIT](LICENSE)。
