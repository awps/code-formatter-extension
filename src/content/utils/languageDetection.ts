/**
 * Content-based language detection.
 *
 * Two modes:
 * - 'strict': the URL has an extension we don't know (.txt, .log, ...).
 *   Only certain detections count: an ad blocker filter list, valid JSON,
 *   an `<?xml` declaration, an `<?php` start, a shebang, a hosts file,
 *   robots.txt, a unified diff, an INI file or a PEM block.
 *   Everything else is 'unknown' (shown as plain text).
 * - 'guess': no extension and no useful content type. The certain detections
 *   first, then a line-based score: a language wins only if enough lines look
 *   like it, so one stray keyword in a plain text document decides nothing.
 */
export type DetectMode = 'guess' | 'strict';

// How many non-empty lines are looked at, and how long each line may be
const SAMPLE_LINES = 300;
const MAX_LINE_LENGTH = 1000;

// A language needs at least this many matching lines (half the lines for tiny snippets)...
const MIN_HITS = 3;
// ...and at least this share of the sampled lines
const MIN_SHARE = 0.1;
// Text whose lines mostly end like statements or blocks (";", "{", "}") is code
// even when few lines carry a language's fingerprint: then one fingerprint will do
const CODE_SHAPE_SHARE = 0.6;
const CODE_SHAPE_LINE = /[;{}]$|^[})\]]/;

const BOM = /^﻿/;

/** True for text that JSON.parse accepts and that is an object or an array. */
export function isValidJson(code: string): boolean {
    const clean = code.replace(BOM, '').trim();
    if (!clean) return false;
    const first = clean[0];
    const last = clean[clean.length - 1];
    if (!((first === '{' && last === '}') || (first === '[' && last === ']'))) return false;
    try {
        JSON.parse(clean);
        return true;
    } catch {
        return false;
    }
}

// Ad blocker filter lists (AdGuard, Adblock Plus, uBlock Origin) open as
// plain .txt files. Their rules contain CSS selectors and JS snippets, so the
// patterns below would mistake them for code. They always start with a
// "[Adblock Plus 2.0]" header and/or "! Title:"-style metadata comments.
// Such lists get their own "adblock" language: highlighted, never reformatted.
const ADBLOCK_HEADER = /^\[(Adblock|AdGuard|uBlock)[^\]\n]*\]\s*$/i;
const ADBLOCK_METADATA = /^!\s*(Checksum|Diff-Path|Diff-Expires|Title|Description|Version|TimeUpdated|Expires|Last modified|License|Licence|Homepage|Commit)\s*:/i;

export function isAdblockFilterList(code: string): boolean {
    // Only the top of the file counts: the first lines that are not empty
    const firstLines = code.slice(0, 4000).replace(BOM, '').split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean)
        .slice(0, 20);

    if (firstLines.length === 0) return false;
    if (ADBLOCK_HEADER.test(firstLines[0])) return true;

    // Metadata lives in the leading block of "!" comments
    for (const line of firstLines) {
        if (!line.startsWith('!')) return false;
        if (ADBLOCK_METADATA.test(line)) return true;
    }
    return false;
}

const XML_DECLARATION = /^\s*<\?xml[\s?]/i;
const HTML_START = /^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE\s+html|<html[\s>])/i;
const HTML_ELEMENT_START = /^\s*<(div|span|p|h[1-6]|body|head|table|ul|ol|section|article|main|header|footer|nav|a|img|form|script|style|link|meta)[\s>]/i;

/** The first non-empty lines of the text, trimmed (BOM removed). */
function topLines(code: string, count: number, maxChars = 20000): string[] {
    const lines: string[] = [];
    for (const raw of code.slice(0, maxChars).replace(BOM, '').split(/\r?\n/)) {
        const line = raw.trim();
        if (!line) continue;
        lines.push(line.slice(0, MAX_LINE_LENGTH));
        if (lines.length >= count) break;
    }
    return lines;
}

// #!/bin/bash, #!/usr/bin/env -S python3 -u, #!/usr/local/bin/node
const SHEBANG = /^#!\s*(?:\S*\/)?(?:env\s+(?:-\S+\s+)*)?([A-Za-z]+)[\d.]*(?:\s|$)/;
const SHEBANG_LANGUAGES: Record<string, string> = {
    sh: 'shell', bash: 'shell', zsh: 'shell', ksh: 'shell', dash: 'shell', ash: 'shell',
    python: 'py', node: 'js', nodejs: 'js', ruby: 'ruby', perl: 'perl',
};

function detectShebang(code: string): string | null {
    if (!code.startsWith('#!')) return null;
    const match = SHEBANG.exec(code.slice(0, 200));
    return match ? SHEBANG_LANGUAGES[match[1].toLowerCase()] ?? null : null;
}

// "127.0.0.1 localhost", "0.0.0.0 ads.example.com # tracker", "::1 ip6-localhost"
const HOSTS_LINE = /^(\d{1,3}(\.\d{1,3}){3}|[0-9A-Fa-f]*:[0-9A-Fa-f:.]*(%\w+)?)\s+[\w.-]+(\s+[\w.-]+)*\s*(#.*)?$/;

/** hosts file: at least 3 lines, and 80% of the rule lines, are "IP hostname". */
function isHostsFile(code: string): boolean {
    const lines = topLines(code, 300).filter(line => !line.startsWith('#'));
    if (lines.length < 3) return false;
    const hits = lines.filter(line => HOSTS_LINE.test(line)).length;
    return hits >= 3 && hits / lines.length >= 0.8;
}

const ROBOTS_DIRECTIVE = /^[A-Za-z][\w-]*\s*:/;

/** robots.txt: a User-agent line, an Allow/Disallow line, and mostly directive lines. */
function isRobotsFile(code: string): boolean {
    const lines = topLines(code, 300).filter(line => !line.startsWith('#'));
    if (!lines.some(line => /^user-agent\s*:/i.test(line))) return false;
    if (!lines.some(line => /^(dis)?allow\s*:/i.test(line))) return false;
    const directives = lines.filter(line => ROBOTS_DIRECTIVE.test(line)).length;
    return directives / lines.length >= 0.9;
}

const HUNK_HEADER = /^@@ -\d+(,\d+)? \+\d+(,\d+)? @@/;

/** Unified diff: "diff --git a/..." or a "--- / +++" pair followed by an "@@ ... @@" hunk. */
function isUnifiedDiff(code: string): boolean {
    const lines = code.slice(0, 50000).split(/\r?\n/, 500);
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.startsWith('diff --git a/')) return true;
        if (line.startsWith('--- ') && lines[i + 1]?.startsWith('+++ ') && HUNK_HEADER.test(lines[i + 2] ?? '')) {
            return true;
        }
    }
    return false;
}

const INI_SECTION = /^\[[A-Za-z0-9_][\w .:\/-]*\]$/;
const INI_ENTRY = /^[A-Za-z0-9_.$][\w.\-$\[\]]*\s*=/;
const INI_COMMENT = /^[;#]/;
// TOML-only syntax: arrays of tables, inline tables/arrays, quoted values, multi-line strings
const TOML_LIKE = /^\[\[|^[\w.\-"]+\s*=\s*(\[|\{|"""|'|"[^"]*"\s*(#.*)?$)|^"[^"]*",?$/;

/**
 * INI file: a [section] header and nearly every other line a "key = value"
 * or a ";" / "#" comment. Needs two entries, or (php.ini opens with a long
 * comment block) three ";" comments, which no other format uses.
 * TOML-looking files are left alone.
 */
function isIniFile(code: string): boolean {
    const lines = topLines(code, 300);
    let sections = 0;
    let entries = 0;
    let other = 0;
    let toml = 0;
    let semicolons = 0;
    for (const line of lines) {
        if (line.startsWith(';')) semicolons++;
        if (INI_COMMENT.test(line)) continue;
        if (INI_SECTION.test(line)) sections++;
        else if (INI_ENTRY.test(line)) entries++;
        else other++;
        if (TOML_LIKE.test(line)) toml++;
    }
    const rules = sections + entries + other;
    return sections >= 1 && (entries >= 2 || semicolons >= 3) && toml <= entries * 0.1
        && (sections + entries) / rules >= 0.95;
}

/**
 * Detections that hold whatever the URL says: the file proves its own type.
 * Returns null when nothing is certain.
 */
function detectCertain(code: string): string | null {
    if (isAdblockFilterList(code)) return 'adblock';
    if (isValidJson(code)) return 'json';

    const start = code.slice(0, 2000).replace(BOM, '');
    if (XML_DECLARATION.test(start)) {
        // XHTML is still a web page: leave it to the browser
        return HTML_START.test(start) ? 'html' : 'xml';
    }
    if (/^\s*<\?php\b/i.test(start)) return 'php';

    const shebang = detectShebang(start);
    if (shebang) return shebang;
    if (/^\s*-----BEGIN [A-Z0-9 ]+-----/.test(start)) return 'pem';
    if (isUnifiedDiff(code)) return 'diff';
    if (isHostsFile(code)) return 'hosts';
    if (isRobotsFile(code)) return 'robots';
    if (isIniFile(code)) return 'ini';
    return null;
}

type Scorer = {
    language: string;
    /** A line counts when any of these match it (trimmed). */
    patterns: RegExp[];
    /** If set, the language only counts when at least one line matches one of these. */
    anchors?: RegExp[];
};

const JS_PATTERNS = [
    /^(export\s+)?(default\s+)?(async\s+)?function\s*\*?\s*[\w$]*\s*\(/,
    /(^|[;{(]\s*)(const|let|var)\s+([\w$]+|\{[^}]*\}|\[[^\]]*\])\s*=/,
    /(\)|[\w$])\s*=>\s*[{(\w$'"`[]/,
    /^import\s+([\w$*{},\s]+\s+from\s+)?['"][^'"]+['"]/,
    /^export\s+(default\b|const\b|let\b|function\b|class\b|async\b|\{|\*)/,
    /module\.exports|\brequire\(\s*['"]/,
    /\b(console|document|window)\.\w+\s*\(/,
    /!function\s*\(|^\(function\s*\(|^['"]use strict['"]/,
    /^class\s+[\w$]+(\s+extends\s+[\w$.]+)?\s*\{/,
];

const SCORERS: Scorer[] = [
    {
        language: 'cs',
        patterns: [
            /^using\s+(static\s+)?[\w.]+\s*;$/,
            /^using\s+System\b/,
            /^namespace\s+[\w.]+\s*[{;]?$/,
            /\bConsole\.Write(Line)?\(/,
            /\{\s*get;\s*(private\s+|init;\s*)?(set;\s*)?\}/,
            /^\[[A-Z]\w*(\(.*\))?\]$/,
            /^((public|private|protected|internal|static|virtual|override|async|sealed|abstract|partial|readonly)\s+)+[\w<>\[\],?]+\s+[A-Z]\w*\s*(<[^>]*>)?\(/,
            /\bstatic\s+void\s+Main\s*\(/,
            /^var\s+\w+\s*=\s*new\s+[A-Z]/,
        ],
    },
    {
        language: 'java',
        patterns: [
            /^package\s+[\w.]+;$/,
            /^import\s+(static\s+)?[\w.]+(\.\*)?;$/,
            /^((public|private|protected|static|final|abstract)\s+)+(class|interface|enum|record)\s+\w+/,
            /^((public|private|protected|static|final|abstract|synchronized)\s+)+[\w<>\[\],?]+\s+[a-z]\w*\s*\(/,
            /^((public|private|protected)\s+)((static|final)\s+)*[\w<>\[\],?]+\s+\w+\s*(=.*)?;$/,
            /\bSystem\.(out|err)\.print/,
            /\bpublic\s+static\s+void\s+main\b/,
            /^@(Override|Deprecated|SuppressWarnings|FunctionalInterface|Test)\b/,
            /\)\s*throws\s+[A-Z]\w*/,
        ],
    },
    {
        language: 'ts',
        patterns: [
            /^(export\s+)?(declare\s+)?(interface|type)\s+[\w$]+(<[^>]*>)?\s*(=|\{|extends\b)/,
            /^(export\s+)?(declare\s+)?(const\s+)?enum\s+[\w$]+\s*\{/,
            /^(export\s+)?declare\s+(module|namespace|global|const|function|class|let|var)\b/,
            /[\w$)\]?]\s*:\s*(string|number|boolean|any|void|never|unknown|object|bigint)(\[\])?\s*[,;=)|&{]/,
            /[\w$)\]]\s*:\s*(string|number|boolean|any|void|never|unknown)(\[\])?$/,
            /\bas\s+(const|string|number|any|unknown|boolean)\b/,
            /^(public|private|protected|readonly)\s+[\w$]+\s*[:(?]/,
        ],
    },
    { language: 'js', patterns: JS_PATTERNS },
    {
        language: 'py',
        patterns: [
            /^#!.*python/,
            /^(async\s+)?def\s+\w+\s*\(.*\)\s*(->\s*.+)?:$/,
            /^class\s+\w+(\(.*\))?:$/,
            /^from\s+[\w.]+\s+import\s+[\w*,\s()]+$/,
            /^import\s+[\w.]+(\s+as\s+\w+)?(\s*,\s*[\w.]+(\s+as\s+\w+)?)*$/,
            /^if\s+__name__\s*==/,
            /^(if|elif|while|for|with|except)\b.*:$/,
            /^(else|try|finally|except):$/,
            /^@[\w.]+(\(.*\))?$/,
            /\bself\.\w+/,
            /^print\(/,
        ],
    },
    {
        language: 'go',
        patterns: [
            /^package\s+\w+$/,
            /^import\s+(\(|"[\w./-]+"$)/,
            /^func\s+(\([^)]*\)\s*)?\w+\s*(\[[^\]]*\])?\(/,
            /^type\s+\w+\s+(struct|interface)\s*\{/,
            /^[\w,\s]+:=\s*(\w+\.)?\w+[({[]|^[\w,\s]+:=\s*(&|\[\]|map\[|make\(|range\b|func\b|"|\d)/,
            /\berr\s*!=\s*nil\b/,
            /\bfmt\.\w+\(/,
            /^(defer|go)\s+\w+/,
        ],
    },
    {
        language: 'rs',
        patterns: [
            /^(pub(\([\w:]+\))?\s+)?(const\s+)?(async\s+)?(unsafe\s+)?fn\s+\w+\s*(<[^>]*>)?\s*\(/,
            /\blet\s+mut\s+\w+/,
            /^(pub(\([\w:]+\))?\s+)?use\s+[\w]+(::[\w*{}, ]+)+;$/,
            /^impl\b(<[^>]*>)?\s+[\w:<>, ]+\{$/,
            /^pub(\([\w:]+\))?\s+(struct|enum|trait|mod|type|const|static)\s+\w+/,
            /^(trait|mod)\s+\w+\s*[{;]$/,
            /^#!?\[[\w:]+(\(.*\))?\]$/,
            /\b(println|print|format|vec|panic|assert|assert_eq|write|writeln)!\s*[(\[]/,
            /\)\s*->\s*[\w&<>()\[\], ']+\s*(where\b.*)?\{$/,
            /^match\s+.+\{$/,
        ],
    },
    {
        language: 'cpp',
        patterns: [
            /^#\s*include\s*[<"]/,
            /\bstd::\w+/,
            /^#\s*(define|ifdef|ifndef|endif|pragma|undef)\b/,
            /^(template\s*<|using\s+namespace\s+\w+;|namespace\s+\w+\s*\{)/,
            /^((static|extern|inline|const|unsigned|signed|struct|virtual)\s+)*(int|char|void|long|short|double|float|bool|size_t|auto|uint\d+_t|int\d+_t)\s*[*&]*\s*\w+\s*(\(|\[|=|;)/,
            /\b(printf|fprintf|sprintf|malloc|free|memcpy|strlen)\s*\(/,
            /\bcout\s*<<|\bcin\s*>>/,
            /^(public|private|protected):$/,
        ],
    },
    {
        language: 'less',
        patterns: [
            /^@[\w-]+\s*:\s*[^;]+;/,
            /^\.[\w-]+\s*\([^)]*\)\s*(;|\{)/,
        ],
    },
    {
        language: 'css',
        patterns: [
            // selector { prop: value; } on one line
            /^(?!(else|try|do|finally|switch|return|if|for|while)\b)[\w\-.#\[\]="'*:>+~, ()]+\{\s*[\w-]+\s*:[^{}]+\}/,
            // selector {
            /^(?!(else|try|do|finally|switch|return|if|for|while|function|class|struct|enum|namespace|impl|fn)\b)(?:[\w\-.#*\s,>+~]|\[[^\]]*\]|::?[\w-]+(?![\w-])(\([^)]*\))?)+\{$/,
            // prop: value;
            /^-?[a-z][\w-]*\s*:\s*[^;{}]+;$/,
            /^@(media|import|font-face|keyframes|charset|supports|layer|page)\b/,
        ],
        anchors: [
            /\{\s*[\w-]+\s*:[^{}]+\}/,
            /^-?[a-z][\w-]*\s*:\s*[^;{}]+;$/,
        ],
    },
    {
        language: 'sql',
        patterns: [
            /^select\s.+\sfrom\s+[\w."`\[(]/i,
            /^insert\s+(ignore\s+)?into\s+[\w."`\[]/i,
            /^update\s+[\w."`\[\]]+\s+set\s/i,
            /^delete\s+from\s+[\w."`\[]/i,
            /^(create|drop|alter)\s+(or\s+replace\s+)?(temporary\s+)?(table|index|unique\s+index|view|database|schema|procedure|function|trigger|sequence)\b/i,
            /^(SELECT|FROM|WHERE|AND|OR|ORDER BY|GROUP BY|HAVING|LIMIT|VALUES|SET|(LEFT |RIGHT |INNER |OUTER |CROSS )?JOIN|UNION|ON)\b/,
            /^(LOCK|UNLOCK)\s+TABLES\b|^USE\s+[`\w]+;$|^(BEGIN|COMMIT|ROLLBACK);$/,
            /^[`"]?\w+[`"]?\s+(int|integer|bigint|smallint|tinyint|varchar|char|text|date|datetime|timestamp|decimal|numeric|boolean|serial|float|double|blob|json|uuid)\b/i,
            /\b(NOT NULL|PRIMARY KEY|FOREIGN KEY|AUTO_INCREMENT|DEFAULT CHARSET|REFERENCES)\b/,
        ],
        anchors: [
            /^select\s.+\sfrom\s+[\w."`\[(]/i,
            /^insert\s+(ignore\s+)?into\s+[\w."`\[]/i,
            /^update\s+[\w."`\[\]]+\s+set\s/i,
            /^delete\s+from\s+[\w."`\[]/i,
            /^(create|drop|alter)\s+(or\s+replace\s+)?(temporary\s+)?(table|index|unique\s+index|view|database|schema|procedure|function|trigger|sequence)\b/i,
        ],
    },
    {
        language: 'yaml',
        patterns: [
            /^---$/,
            // key: value (keys start lower-case or are quoted: not "Note: ..." or HTTP headers)
            /^(- )?([a-z_][\w.-]*|"[^"]+"|'[^']+'):\s+(?![^#]*[,;({]\s*$)\S/,
            // key: (nested block follows)
            /^(- )?([a-z_][\w.-]*|"[^"]+"|'[^']+'):\s*(#.*)?$/,
            /^- \S/,
        ],
    },
];

// Markdown needs a look at neighbouring lines, so it gets its own counter
const MD_LINE = [
    /^[-*+]\s+\S/,
    /^\d{1,3}[.)]\s+\S/,
    /^>\s?\S/,
    /^```/,
    /\[[^\]]+\]\([^)\s]+\)/,
    /\*\*[^*\s][^*]*\*\*/,
    /^\|.*\|$/,
];
const MD_HEADING = /^#{1,6}\s+\S/;

function isMarkdownLine(line: string): boolean {
    return MD_LINE.some(p => p.test(line));
}

function countMarkdown(raw: string[]): number {
    let hits = 0;
    for (let i = 0; i < raw.length; i++) {
        const line = raw[i].trim();
        if (!line) continue;
        if (MD_HEADING.test(line)) {
            // A heading stands alone. "# comment" lines in shell scripts,
            // Dockerfiles or hosts files come in blocks or sit right above code.
            const prev = i > 0 ? raw[i - 1].trim() : '';
            const next = i + 1 < raw.length ? raw[i + 1].trim() : '';
            if (prev.startsWith('#') || next.startsWith('#')) continue;
            if (next && !isMarkdownLine(next)) continue;
            hits++;
        } else if (isMarkdownLine(line)) {
            hits++;
        }
    }
    return hits;
}

// Lines that say nothing about the language: lone brackets and C-style comments
const NEUTRAL_LINE = /^[\s{}()\[\];,]*$/;

function sampleLines(code: string): { raw: string[]; lines: string[] } {
    const raw: string[] = [];
    const lines: string[] = [];
    let inBlockComment = false;
    // Never split a huge file: the sample only needs its top
    const top = code.slice(0, SAMPLE_LINES * MAX_LINE_LENGTH).replace(BOM, '');
    for (const fullLine of top.split(/\r?\n/)) {
        if (lines.length >= SAMPLE_LINES) break;
        const rawLine = fullLine.slice(0, MAX_LINE_LENGTH);
        raw.push(rawLine);
        const line = rawLine.trim();
        if (!line) continue;

        if (inBlockComment) {
            if (line.includes('*/')) inBlockComment = false;
            continue;
        }
        if (line.startsWith('/*')) {
            inBlockComment = !line.includes('*/');
            continue;
        }
        if (line.startsWith('//') || NEUTRAL_LINE.test(line)) continue;
        lines.push(line);
    }
    return { raw, lines };
}

function countHits(lines: string[], patterns: RegExp[]): number {
    let hits = 0;
    for (const line of lines) {
        if (patterns.some(p => p.test(line))) hits++;
    }
    return hits;
}

/** Line-based scoring: the language with the most matching lines wins, if it has enough. */
function guessFromLines(code: string): string {
    const { raw, lines } = sampleLines(code);
    const total = lines.length;
    if (total === 0) return 'unknown';

    // Patch fragments the diff check missed: their +/- lines would pass for Markdown lists
    if (raw.some(line => /^@@ -\d+(,\d+)? \+\d+(,\d+)? @@/.test(line))) return 'unknown';

    const minHits = Math.min(MIN_HITS, Math.ceil(total / 2));
    const codeShaped = total >= 5 && countHits(lines, [CODE_SHAPE_LINE]) / total >= CODE_SHAPE_SHARE;
    const qualifies = (hits: number) => codeShaped
        ? hits >= 1
        : hits >= minHits && hits / total >= MIN_SHARE;

    // YAML never indents with tabs; Makefiles always do
    const hasTabIndent = raw.some(line => line.startsWith('\t'));

    const scores: Record<string, number> = {};
    for (const scorer of SCORERS) {
        if (scorer.language === 'yaml' && hasTabIndent) continue;
        if (scorer.anchors && countHits(lines, scorer.anchors) === 0) continue;
        scores[scorer.language] = countHits(lines, scorer.patterns);
    }
    scores.md = countMarkdown(raw);

    // Highest score wins; on a tie, the earlier language in SCORERS (C#/Java before JS, ...)
    let best = 'unknown';
    let bestHits = 0;
    for (const language of [...SCORERS.map(s => s.language), 'md']) {
        const hits = scores[language] ?? 0;
        if (qualifies(hits) && hits > bestHits) {
            best = language;
            bestHits = hits;
        }
    }

    // TypeScript is JavaScript plus types; LESS is CSS plus variables and mixins
    if (best === 'js' && (scores.ts ?? 0) >= Math.min(2, bestHits)) return 'ts';
    if (best === 'css' && (scores.less ?? 0) > 0) return 'less';
    return best;
}

const JSON_LIKE = /^\s*[\[{][\s\S]*[\]}]\s*$/;
const JSON_KEY = /"[^"\n]+"\s*:/;
const XML_LIKE = /^\s*<[\w-]+[^>]*>[\s\S]*<\/[\w-]+>\s*$/;

export function detectLanguage(code: string, mode: DetectMode = 'guess'): string {
    const certain = detectCertain(code);
    if (certain) return certain;
    if (mode === 'strict') return 'unknown';

    const start = code.slice(0, 2000).replace(BOM, '');
    // Web pages are left to the browser
    if (HTML_START.test(start) || HTML_ELEMENT_START.test(start)) return 'html';

    // JSON that doesn't parse (trailing commas, comments, JSONP-ish): highlight only
    if (JSON_LIKE.test(code) && JSON_KEY.test(code.slice(0, 20000))) return 'json';

    if (/^\s*<\?=/.test(start)) return 'php';
    if (XML_LIKE.test(code)) return 'xml';

    return guessFromLines(code);
}

// Keep the old export name for backward compatibility during refactoring
export const alternativeDetectLanguage = detectLanguage;
