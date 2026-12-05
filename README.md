<p align="center">
  <a href="https://zerowp.com/code-formatter/" target="_blank"><img src="https://github.com/awps/code-formatter-extension/blob/a4e5eb52d72251100c8ebebbde56f0d8310e90b1/src/icons/128.png" width="128" alt="Code Formatter Logo" /></a>
</p>

# Code Formatter - JSON, CSS & JavaScript

## [Add to Chrome](https://chromewebstore.google.com/detail/bhimnoepicmcjfkbmhckamllnibadfal?hl=en)

[![Watch the 1-minute demo on YouTube](store/images/readme-video.jpg)](https://www.youtube.com/watch?v=n6z5o0HBGKQ)

<p align="center"><a href="https://www.youtube.com/watch?v=n6z5o0HBGKQ">▶ Watch the 1-minute demo on YouTube</a></p>

A Chrome extension that makes CSS, JSON, and JavaScript more readable in the browser with syntax highlighting, line numbers, and collapsible sections.

You know how frustrating it is to read code that's not formatted correctly or is minified.

Works directly in your browser when viewing source code. Beyond basic highlighting, it automatically detects and enhances the following code types:

Formatted and highlighted (minified code is re-indented):

- JSON (json)
- CSS (css), LESS (less), SCSS (scss)
- JavaScript (js, mjs, cjs, jsx)

Shown as a table:

- CSV / TSV (csv, tsv, tab, or a `text/csv` / `text/tab-separated-values` response): sticky header row, row numbers, numbers right-aligned, comma / semicolon / tab / pipe detected automatically. "Original" shows the raw text. Files over 10 MB, or whose rows don't line up, are shown as plain text

Highlighted only (the text is shown exactly as served):

- TypeScript (ts, tsx), Sass (sass), PHP, Markdown, XML, YAML, Python, SQL, Go, Rust, Java, C / C++, C#
- Shell (sh, bash, zsh, ksh, or a `#!/bin/bash`-style first line), PowerShell, Perl, Ruby (incl. Gemfile, Rakefile, Podfile), Lua, R
- Swift, Kotlin (kt, kts), Scala, Dart, Groovy / Gradle, Protobuf
- Dockerfile / Containerfile, nginx.conf, CMake (CMakeLists.txt), Makefile
- INI / properties / `.env` / `.editorconfig` / `.npmrc`, TOML (incl. Cargo.lock, Pipfile)
- Diff / patch, PEM certificates and keys
- hosts files, robots.txt, `.gitignore` / `.dockerignore` / `.npmignore`, pip `requirements.txt`
- Adblock filter lists (AdGuard, Adblock Plus, uBlock Origin `.txt` lists)
- Any other text file (licenses, notes, logs, ...): light "Plain text" colouring for comments, links, e-mail addresses, quoted strings, numbers and `Key:` labels

A treasure for developers and not only.

**Notable Features:**

- Syntax highlighting for easy code understanding
- Auto-beautifies code for better readability
- One-click download or copy formatted code
- Collapsible sections for focused viewing
- Line numbers for easy reference
- JSON path bar: click any key or value to see and copy its path (e.g. `$.users[2].email`)
- Collapse all / Expand all
- Clickable links in JSON (Ctrl/⌘ + click)
- Auto-detects code in raw files and API responses (never touches normal websites)
- Lightweight design that won't slow your browser
- Is open-source and free to use
- Fast - no waiting for code to format and instant results
- Works offline and online
- Support for local files (needs "Allow access to file URLs", see below)
- Supports multiple code types


**Private and secure** - collects no user data.

## How to use

There is nothing to click. Code Formatter works on its own when a tab shows a **raw code file**:

1. **Open a code file in a tab.** A link ending in `.json`, `.css`, `.js`, `.ts`, `.xml`, `.yaml`…, an API URL that returns JSON, or a file from your computer dragged into Chrome.
2. **It is formatted right away.** Minified JSON, CSS and JavaScript are re-indented; every file gets syntax highlighting, line numbers and collapsible blocks.
3. **Use the toolbar at the top** to change the theme, toggle line numbers or word wrap, collapse/expand everything, show the original text, copy or download.

It does **not** change code snippets shown inside normal websites, forums or online editors.

### Files from your computer (file://)

Chrome blocks extensions from local files until you allow it (one time):

1. Open `chrome://extensions` and click **Details** on Code Formatter (or click the extension icon → **Open extension settings**).
2. Turn on **Allow access to file URLs**.
3. Reload the tab with your file.

The extension icon shows a **!** badge when a local code file could not be formatted because this switch is off.

### Working with JSON

- Click any key or value: its path appears in the bar at the bottom. **Copy path** copies it.
- Click the arrows next to the line numbers to collapse an object or array. **Collapse all** keeps the top level open so you can drill down level by level.
- Use the buttons at the bottom right (or the shortcuts) to fold whole sections:

  | Action | Windows / Linux | Mac |
  |---|---|---|
  | Expand selected block (and everything inside) | `Ctrl+Alt+=` | `⌃⌥=` |
  | Collapse selected block | `Ctrl+Alt+-` | `⌃⌥-` |
  | Expand all | `Ctrl+Alt+]` | `⌃⌥]` |
  | Collapse all | `Ctrl+Alt+[` | `⌃⌥[` |
- Hold Ctrl (⌘ on Mac) and click an underlined link to open it.
- Press Ctrl+F (⌘+F) to search.

## [Get it on Chrome Web Store](https://chromewebstore.google.com/detail/bhimnoepicmcjfkbmhckamllnibadfal?hl=en)

## Screenshots

![Fold any object and copy its path](store/images/en/2-fold-and-path.jpg)

![Light by day, dark by night](store/images/en/3-light-dark.jpg)

![One extension for every code file](store/images/en/4-languages.jpg)

![Runs in your browser, nothing leaves it](store/images/en/5-private.jpg)

## License

[GPL-3.0](LICENSE), with one extra term (see [NOTICE](NOTICE)): if you publish a fork or modified version, keep the credit "Based on Code Formatter by Andrei Surdu" with a link to this repository, visible to users.
