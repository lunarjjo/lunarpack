# lunarpack

**Kemas repositori menjadi satu file konteks yang bersih dan bebas rahasia — pas dengan anggaran token dan diurutkan sesuai pertanyaanmu. Tanpa dependensi, offline, CLI + playground web + server MCP.**

[![CI](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml/badge.svg)](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-e7c98b?style=flat-square&labelColor=050510)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D18-5fd0a0?style=flat-square&labelColor=050510)](package.json)
[![dependencies](https://img.shields.io/badge/dependencies-0-a78bfa?style=flat-square&labelColor=050510)](package.json)
[![MCP](https://img.shields.io/badge/MCP-ready-7c5cff?style=flat-square&labelColor=050510)](#server-mcp)

[English](README.md) · **Indonesia** · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [한국어](README.ko.md) · [हिन्दी](README.hi.md)

![playground lunarpack](docs/screenshot.png)

Asisten AI tidak butuh seluruh repositorimu. Dia butuh **file yang tepat**, dengan **rahasia yang sudah dihapus**, dan muat di **token yang kamu punya**.

lunarpack melakukan tepat itu. Arahkan ke satu repositori, sebutkan apa yang sedang kamu kerjakan dan berapa token yang bisa dipakai, lalu dapatkan satu dokumen konteks yang aman ditempel atau dialirkan ke pipa. Tanpa akun, tanpa panggilan jaringan, tanpa dependensi.

## Kenapa lunarpack

- **Anggaran token yang dipatuhi** — `--budget 32k` mengisi ruang dengan file paling relevan, melewati file besar yang tidak muat, dan memotong file terakhir bila perlu. Keluarannya tidak melebihi anggaran.
- **Peringkat berdasarkan fokus** — `--focus "payment retry"` mengurutkan file berdasarkan kecocokan dengan pertanyaanmu (isi + jalur), dengan urutan peran yang wajar (README, manifest, entry point dulu; test terakhir) sebagai pemecah seri.
- **Rahasia diredaksi secara default** — kunci GitHub, AWS, Slack, Stripe, Google, private key, JWT, bearer token, kredensial di URL, assignment `password = "…"`, dan nilai `.env` menjadi `[REDACTED:<aturan>]`. Nama kuncinya tetap ada sehingga kode masih terbaca wajar. File `.env` tidak pernah dipindai kecuali kamu memasukkannya secara eksplisit.
- **Pemindaian cerdas** — mematuhi `.gitignore`, melewati `node_modules`, hasil build, lockfile, bundel terminifikasi, file biner, dan file raksasa. Terurut, deterministik, byte-identik untuk masukan yang sama.
- **Playground lokal** — `lunarpack serve` membuka studio kecil di browser: kotak fokus, pilihan anggaran, centang per file, meter token langsung, ganti format, salin dan unduh. Hanya mendengarkan di `127.0.0.1`.
- **Server MCP bawaan** — `lunarpack mcp` memberi agen yang mendukung MCP tiga alat (`pack_repository`, `list_files`, `pack_tree`) lewat stdio, terbatas pada satu direktori akar.
- **Tanpa dependensi** — hanya pustaka standar Node 18+. Tanpa langkah pasang, tanpa lockfile, jalan offline.
- **Empat format keluaran** — markdown (default), XML, teks polos, JSON.

## Mulai cepat

```bash
# langsung dari GitHub — tanpa clone, tanpa pasang
npx github:lunarjjo/lunarpack . --focus "payment retry" --budget 32k --out context.md

# atau clone lalu jalankan
git clone https://github.com/lunarjjo/lunarpack.git
cd lunarpack
node bin/lunarpack.js . --budget 32k > context.md

# pasang perintah `lunarpack` di PATH
npm link        # atau: npm install -g .
```

Kebutuhan: Node.js 18 atau lebih baru. Tidak ada yang lain.

## Contoh

```bash
# lihat dulu apa yang muat, sebelum mengemas
lunarpack . --focus "secret redaction" --budget 8k --list

# kemas file paling relevan menjadi konteks markdown
lunarpack . --focus "secret redaction" --budget 8k --out context.md

# XML untuk pipeline yang suka tag
lunarpack . --budget 64k --format xml --out context.xml

# hanya sumber TypeScript, test dikecualikan
lunarpack . --include "src/**/*.ts" --exclude "src/**/*.test.ts" --budget 32k

# hanya peta file
lunarpack . --tree

# playground langsung
lunarpack serve . --port 4173
# → http://127.0.0.1:4173
```

## Opsi

| opsi | arti |
| --- | --- |
| `-f, --focus <teks>` | urutkan file berdasarkan relevansi ke topik; bisa diulang |
| `-b, --budget <n>` | anggaran token — `32k`, `64000`, `1.5M`; `0` = tanpa batas (default) |
| `-F, --format <nama>` | `markdown` (default), `xml`, `plain`, `json` |
| `-i, --include <glob>` | hanya file yang cocok glob ini; bisa diulang |
| `-x, --exclude <glob>` | pola abaikan tambahan; bisa diulang |
| `-o, --out <file>` | tulis ke file dengan ringkasan satu baris |
| `--list` | tampilkan daftar file berperingkat dan yang muat di anggaran |
| `--tree` | hanya cetak pohon file |
| `--no-redact` | matikan redaksi rahasia (tidak disarankan) |
| `--no-gitignore` | abaikan aturan `.gitignore` |
| `--max-file <kb>` | lewati file lebih besar dari ini (default 256) |
| `--config <file>` | baca konfigurasi dari file tertentu |
| `--no-config` | jangan baca `.lunarpack.json` |
| `-h, --help` / `-v, --version` | bantuan / versi |

Perintah: `lunarpack [path]` (kemas), `lunarpack serve [path] [--port N]`, `lunarpack mcp [path]`, `lunarpack init [path]`.

## Konfigurasi

Taruh `.lunarpack.json` di akar repositori (atau buat dengan `lunarpack init`). Opsi baris perintah mengalahkannya.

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

## Format keluaran

- **markdown** — ringkasan kepala, pohon file berpagar, lalu tiap file dalam blok berpagar dengan petunjuk bahasa.
- **xml** — `<lunarpack root="…" files="…" tokens="…">` dengan `<tree>` dan `<file path="…" language="…">` yang di-escape.
- **plain** — blok `===== FILE: path (bahasa, ~token token) =====`. Mudah di-grep.
- **json** — manifest berisi konten per file, bahasa, jumlah token, dan laporan redaksi.

## Server MCP

`lunarpack mcp [path]` menjalankan server MCP stdio (JSON-RPC 2.0 per baris) untuk direktori yang diberikan:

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

| alat | isi |
| --- | --- |
| `pack_repository` | dokumen konteks terkemas — argumen: `path`, `focus`, `budget`, `format`, `redact` |
| `list_files` | daftar file berperingkat dengan jumlah token — argumen: `path`, `focus` |
| `pack_tree` | pohon file ringkas — argumen: `path` |

Argumen `path` diselesaikan di dalam akar dan ditolak bila keluar dari akar.

## Catatan keamanan

- Redaksi adalah jaring pengaman yang kuat, bukan jaminan. Periksa keluarannya sebelum dibagikan.
- File `.env`, lockfile, bundel terminifikasi, dan biner dilewati secara default; `--include` bisa menimpanya untuk file tertentu.
- Tidak ada yang meninggalkan mesinmu: tanpa telemetri, tanpa jaringan, tanpa akun.
- Penghitung token adalah perkiraan (sekitar ±15% pada kode sumber), dipakai untuk anggaran.

## Batasan

- Hanya membaca `.gitignore` di akar (`.gitignore` bersarang tidak digabung).
- Estimasi token memakai heuristik tanpa dependensi.
- File biner dan non-UTF-8 dilewati, bukan dikonversi.

## Lisensi

[MIT](LICENSE) © 2026 lunarjjo · [English](README.md)
