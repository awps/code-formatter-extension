# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Code Formatter Extension is a Chrome extension (Manifest v3) that formats and beautifies code with syntax highlighting when viewing source files in the browser. Formats JSON, CSS (+ LESS/SCSS) and JavaScript; highlights 40+ more (TypeScript, PHP, Python, Go, Rust, Java, C/C++, C#, Shell, Ruby, Dockerfile, nginx, INI, TOML, Diff, Makefile, hosts, robots.txt, Adblock filter lists, ...). CSV / TSV files open as a table. Any other raw text file gets a light "Plain text" highlighter.

## Commands

```bash
# Development
npm run watch           # Watch mode for development
npm run development     # Single development build

# Production
npm run production      # Production build (minified)
./build.sh              # Production build + zip for Chrome Web Store

# Testing
npm run test            # Run Jest tests
```

## Architecture

### Extension Flow

```
Tab loads → background/index.ts runs a tiny probe in the page (probePage)
         → stops unless the page is a raw file (single <pre> / bare text, non-HTML contentType)
         → languageFromUrl (background/utils/languageFromUrl.ts) builds the hint from the
           language table (src/shared/languages.ts): file name → extension → contentType
           = language id | raw unknown extension ("txt", "log") | auto-detect
         → injects content.min.css, sets window.__codeFormatterLanguage, injects content.min.js
         → file:// without permission → "!" badge on the action icon (files the table knows)

content/index.ts → reads the language hint (guards against double injection)
                 → extracts code from <pre> or plain text
                 → resolveLanguage(hint, code) → { language, format }; "text" when nothing
                   is detected; null only for HTML pages (left alone)
                 → beautifies only when format is true (JSON via formatJson, JS/CSS/LESS/SCSS via js-beautify)
                 → csv whose rows line up (utils/csv.ts csvTableRows, ≤ 10 MB) → table (components/csvTable.ts),
                   the view switch reads "Table | Original"; settings changes only restyle it
                 → otherwise renders with CodeMirror 6 (+ JSON path bar, links, collapse/expand all)
```

### Key Files

- `src/shared/languages.ts` - **The language table**: id, label, extensions, file names, content types, format flag, aliases. Pure data, no CodeMirror (the service worker imports it)
- `src/background/index.ts` - Service worker: page probe, language hint, injection, file-access badge, opens guide on install
- `src/background/utils/languageFromUrl.ts` - URL + contentType → language hint (pure, testable)
- `src/background/utils/mimeTypeDetection.ts` - Thin wrapper over the table for content types; `mightBeJsonFromUrl` (API-looking URLs)
- `src/content/index.ts` - Content script entry: code extraction, formatting, editor setup
- `src/content/utils/languagePlugin.ts` - `HIGHLIGHTERS`: language id → CodeMirror extension (lang-* packages, `@codemirror/legacy-modes` via `StreamLanguage`, our own line highlighters)
- `src/content/utils/resolveLanguage.ts` - Trust levels: hint + content → language and whether to format
- `src/content/utils/languageDetection.ts` - Content-based detection: certain sniffers + line-based scoring
- `src/content/utils/lineLanguage.ts` - Shared wrapper for line tokenizers → StreamLanguage
- `src/content/utils/{adblock,hosts,robots,makefile,gitignore,requirements,plainText}Language.ts` - Own highlighters: pure `tokenizeXLine(line)` + CodeMirror wrapper
- `src/content/utils/formatJson.ts` - Token-based JSON pretty printer (keeps numbers exact, one bracket per line)
- `src/content/components/codeTools.ts` - JSON path bar, collapse/expand all, clickable URLs
- `src/content/components/statusBar.ts` - Bottom status bar shell + sponsor link, shared by the editor panel and the CSV table footer
- `src/content/utils/csv.ts` - Pure CSV/TSV parser (RFC 4180, tolerant), delimiter detection (`,` `;` tab `|`), `looksTabular`, numeric columns
- `src/content/components/csvTable.ts` - CSV table view: sticky header + row numbers, chunks of 500 rows loaded on scroll (IntersectionObserver), Line Numbers / Word Wrap applied live, footer
- `src/popup/` - Settings popup (+ file-access notice); `src/guide/` - How-to page (has a hand-written language list)
- `src/css/content.css` - Extension UI styling (PostCSS nesting)
- `webpack.config.js` - Webpack build configuration

### Adding a Language

1. One entry in `LANGUAGES` (`src/shared/languages.ts`): `id`, `label`, `extensions`, and if needed `filenames`, `mimeTypes`, `aliases`. Leave `format` off (only JS/CSS/JSON families are rewritten).
2. One line in `HIGHLIGHTERS` (`src/content/utils/languagePlugin.ts`). For a legacy mode: `legacy(mode)`, importing it from its own path (`@codemirror/legacy-modes/mode/<name>`) so only used modes are bundled.
3. Add a sample to `SAMPLES` in `tests/languages.test.ts` (that test fails until both lists and the samples match).

### Language Detection (Three Trust Levels)

Decided by `src/content/utils/resolveLanguage.ts`:

1. **Trusted**: the hint is a language in the table (file name like `Dockerfile` / `robots.txt` / `.env.*`, else URL extension, else the page's real `document.contentType`; a content type naming a language beats a bare file name). Highlighted; formatted only when the entry has `format` (JS, CSS, LESS, SCSS, JSON). A `.js` file holding valid JSON becomes `json`. `c`/`h`/`hpp` use the C++ highlighter.
2. **Strict**: URL has an extension the table doesn't know (`.txt`, `.log`, ...). Only certain detections: adblock filter list, valid JSON, `<?xml` start, `<?php` start, shebang (sh/bash/zsh → shell, python, node, ruby, perl), PEM (`-----BEGIN `), unified diff, hosts file, robots.txt, INI (`[section]` + `key = value`/`;` comments, not TOML). Otherwise `text`.
3. **Guess**: hint is `auto-detect` (no extension) or `text` (`data:text/plain`). Certain detections first, then line-based scoring in `languageDetection.ts`: a language needs enough matching lines (min 3, or half of a tiny snippet) and at least 10% of sampled lines; code-shaped text (most lines end in `;`/`{`/`}`) needs one. Otherwise `text`.

Detected (strict/guess) languages are highlighted but never reformatted, except JSON that parses. Only HTML content returns null (page left alone). Dynamic-page extensions (`.php`, `.aspx`, `.jsp`, ...) go by contentType, else `auto-detect`. Corpus of real files: `tests/fixtures/detection/`, checked by `tests/detectionCorpus.test.ts`.

Built bundles must not contain literal Unicode noncharacters (U+FDD0–U+FDEF, U+FFFE, U+FFFF): Chrome then refuses to inject the script. `tests/sourceEncoding.test.ts` checks `src/`; dependencies (CodeMirror, legacy modes) only use `\uffff` escapes, which is fine while webpack's `minimize` stays off.

### Technology Stack

- TypeScript (ES2016 target)
- Webpack 5 (ts-loader, PostCSS)
- CodeMirror 6 with language-specific packages + `@codemirror/legacy-modes`
- js-beautify for JS/CSS formatting
- Jest for testing

## Testing Chrome Extension Locally

1. Run `npm run watch` or `npm run production`
2. Open `chrome://extensions`
3. Enable "Developer mode"
4. Click "Load unpacked" and select the `src/` directory

## Constraints

- 100MB file size limit (prevents browser crashes)
- Editor is read-only (display only)
- Works offline (no external API calls)
- Supports HTTP, HTTPS, file://, and data: URLs only

## Internationalization

12 locales in `src/_locales/`. English (`en`) is the source; every key must exist in all locales. Use `$$` for a literal `$` in messages. Popup and guide pages translate `[data-i18n]` elements via `src/shared/utils/i18n.ts`.