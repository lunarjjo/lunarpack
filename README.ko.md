# lunarpack

**리포지토리를 비밀 정보가 제거된 하나의 깔끔한 컨텍스트 파일로 묶습니다 — 토큰 예산에 맞추고 질문에 따라 순위를 매깁니다. 의존성 없음, 오프라인, CLI + 웹 플레이그라운드 + MCP 서버.**

[![CI](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml/badge.svg)](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-e7c98b?style=flat-square&labelColor=050510)](LICENSE)

[English](README.md) · [Indonesia](README.id.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · **한국어** · [हिन्दी](README.hi.md)

## 왜 lunarpack인가

- **토큰 예산 준수** — `--budget 32k`는 가장 관련 있는 파일로 공간을 채우고, 들어가지 않는 큰 파일은 건너뛰며, 필요하면 마지막 파일을 잘라냅니다.
- **집중 순위** — `--focus "payment retry"`는 내용과 경로 관련도에 따라 파일을 정렬합니다.
- **기본으로 비밀 정보 가림** — GitHub, AWS, Slack, Stripe, Google 키, 개인 키, JWT, Bearer 토큰, URL 자격 증명, `password = "…"` 할당, `.env` 값이 `[REDACTED:<규칙>]`으로 바뀝니다. `.env` 파일은 명시적으로 포함하지 않으면 읽지 않습니다.
- **스마트 스캔** — `.gitignore`를 따르고 `node_modules`, 빌드 결과물, 잠금 파일, 바이너리, 큰 파일을 건너뜁니다.
- **로컬 플레이그라운드** — `lunarpack serve`는 파일별 체크박스, 실시간 토큰 미터, 복사·다운로드가 있는 브라우저 UI를 엽니다. `127.0.0.1`에서만 대기합니다.
- **내장 MCP 서버** — `lunarpack mcp`가 `pack_repository`, `list_files`, `pack_tree` 도구를 제공합니다.
- **의존성 없음** — Node 18+ 표준 라이브러리만 사용합니다.
- **네 가지 형식** — markdown, XML, 일반 텍스트, JSON.

## 빠른 시작

```bash
# GitHub에서 바로 실행
npx github:lunarjjo/lunarpack . --focus "payment retry" --budget 32k --out context.md

# 또는 클론 후 실행
git clone https://github.com/lunarjjo/lunarpack.git
cd lunarpack
node bin/lunarpack.js . --budget 32k > context.md

# 플레이그라운드
node bin/lunarpack.js serve . --port 4173
```

## 주요 옵션

| 옵션 | 의미 |
| --- | --- |
| `-f, --focus <텍스트>` | 주제 관련도로 정렬 |
| `-b, --budget <n>` | 토큰 예산 (`32k`, `64000`, `0` = 무제한) |
| `-F, --format <이름>` | `markdown`, `xml`, `plain`, `json` |
| `-i, --include <glob>` | 일치하는 파일만 포함 |
| `-x, --exclude <glob>` | 추가 제외 패턴 |
| `-o, --out <파일>` | 파일로 쓰기 |
| `--list` | 정렬된 목록과 예산에 맞는 파일 표시 |
| `--tree` | 트리만 표시 |
| `--no-redact` | 가림 끄기 |
| `--max-file <KB>` | 더 큰 파일 건너뛰기 (기본 256) |

명령: `lunarpack [경로]`, `lunarpack serve [경로] [--port N]`, `lunarpack mcp [경로]`, `lunarpack init [경로]`.

## 보안 참고

- 가림은 강력한 안전망이지만 보장은 아닙니다. 공유 전에 출력을 확인하세요.
- 텔레메트리, 네트워크 호출, 계정이 없습니다. 아무것도 기기를 떠나지 않습니다.

전체 문서(영어): [README.md](README.md). 라이선스 [MIT](LICENSE).
