# lunarpack

**किसी रिपॉज़िटरी को एक साफ़, सीक्रेट-मुक्त कॉन्टेक्स्ट फ़ाइल में पैक करें — आपके टोकन बजट के अनुसार और आपके सवाल के हिसाब से क्रमबद्ध। शून्य निर्भरता, ऑफ़लाइन, CLI + वेब प्लेग्राउंड + MCP सर्वर।**

[![CI](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml/badge.svg)](https://github.com/lunarjjo/lunarpack/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-e7c98b?style=flat-square&labelColor=050510)](LICENSE)

[English](README.md) · [Indonesia](README.id.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [한국어](README.ko.md) · **हिन्दी**

## lunarpack क्यों

- **टोकन बजट का पालन** — `--budget 32k` सबसे प्रासंगिक फ़ाइलों से जगह भरता है, बड़ी फ़ाइलें छोड़ देता है और ज़रूरत पर आख़िरी फ़ाइल काट देता है।
- **फ़ोकस रैंकिंग** — `--focus "payment retry"` फ़ाइलों को सामग्री और पथ की प्रासंगिकता से क्रमबद्ध करता है।
- **सीक्रेट डिफ़ॉल्ट रूप से छिपे** — GitHub, AWS, Slack, Stripe और Google कुंजियाँ, प्राइवेट की, JWT, बियरर टोकन, URL में क्रेडेंशियल, `password = "…"` असाइनमेंट और `.env` मान `[REDACTED:<नियम>]` बन जाते हैं। `.env` फ़ाइलें स्पष्ट रूप से शामिल किए बिना नहीं पढ़ी जातीं।
- **स्मार्ट स्कैन** — `.gitignore` का पालन, `node_modules`, बिल्ड आउटपुट, लॉकफ़ाइल, बाइनरी और बड़ी फ़ाइलें छोड़ता है।
- **लोकल प्लेग्राउंड** — `lunarpack serve` ब्राउज़र में UI खोलता है: फ़ाइल-वार चेकबॉक्स, टोकन मीटर, कॉपी और डाउनलोड। केवल `127.0.0.1` पर सुनता है।
- **अंतर्निहित MCP सर्वर** — `lunarpack mcp` टूल `pack_repository`, `list_files`, `pack_tree` देता है।
- **शून्य निर्भरता** — केवल Node 18+ मानक लाइब्रेरी।
- **चार फ़ॉर्मैट** — markdown, XML, प्लेन टेक्स्ट, JSON।

## जल्दी शुरू करें

```bash
# सीधे GitHub से
npx github:lunarjjo/lunarpack . --focus "payment retry" --budget 32k --out context.md

# या क्लोन करके चलाएँ
git clone https://github.com/lunarjjo/lunarpack.git
cd lunarpack
node bin/lunarpack.js . --budget 32k > context.md

# प्लेग्राउंड
node bin/lunarpack.js serve . --port 4173
```

## मुख्य विकल्प

| विकल्प | अर्थ |
| --- | --- |
| `-f, --focus <टेक्स्ट>` | विषय की प्रासंगिकता से क्रमबद्ध करें |
| `-b, --budget <n>` | टोकन बजट (`32k`, `64000`, `0` = असीमित) |
| `-F, --format <नाम>` | `markdown`, `xml`, `plain`, `json` |
| `-i, --include <glob>` | केवल मेल खाती फ़ाइलें |
| `-x, --exclude <glob>` | अतिरिक्त बहिष्करण पैटर्न |
| `-o, --out <फ़ाइल>` | फ़ाइल में लिखें |
| `--list` | क्रमबद्ध सूची और बजट में फ़िट होने वाली फ़ाइलें |
| `--tree` | केवल फ़ाइल ट्री |
| `--no-redact` | सीक्रेट छिपाना बंद करें |
| `--max-file <KB>` | इससे बड़ी फ़ाइलें छोड़ें (डिफ़ॉल्ट 256) |

कमांड: `lunarpack [पथ]`, `lunarpack serve [पथ] [--port N]`, `lunarpack mcp [पथ]`, `lunarpack init [पथ]`।

## सुरक्षा नोट

- छिपाना एक मज़बूत सुरक्षा जाल है, गारंटी नहीं। साझा करने से पहले आउटपुट जाँचें।
- कुछ भी आपकी मशीन नहीं छोड़ता: कोई टेलीमेट्री, नेटवर्क या खाता नहीं।

पूरा दस्तावेज़ (अंग्रेज़ी): [README.md](README.md)। लाइसेंस [MIT](LICENSE)।
