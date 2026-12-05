import { lineLanguage } from './lineLanguage';
import { Extension } from '@codemirror/state';

/**
 * Syntax highlighting for ad blocker filter lists (AdGuard, Adblock Plus,
 * uBlock Origin). Each line is one rule, so the work is done by a pure
 * line tokenizer; the CodeMirror wrapper just replays its segments.
 *
 * Styles are legacy stream token names that StreamLanguage maps to
 * highlight tags, so every bundled theme colours them.
 */
export interface AdblockSegment {
    text: string;
    style: string | null;
}

const STYLE = {
    header: 'meta',          // [Adblock Plus 2.0]
    comment: 'comment',      // ! comment, # comment
    metaKey: 'meta',         // "Title:" in "! Title: ..."
    domain: 'def',           // example.com in example.com##.ad
    operator: 'operator',    // , ~ | || ^ * $ =
    separator: 'keyword',    // ## #@# #?# #$# #%# ...
    exception: 'keyword',    // @@
    selector: 'string',      // .ad-banner after ##
    script: 'string-2',      // //scriptlet(...) after #%#, +js(...)
    pattern: 'variable',     // ads.example.com/path in network rules
    regexp: 'regexp',        // /banner\d+/
    modifier: 'meta',        // [$path=/foo] before a cosmetic rule
    option: 'attribute',     // third-party, domain, ...
    value: 'string',         // a.com in domain=a.com
};

const METADATA = /^(!\s*)(Checksum|Diff-Path|Diff-Expires|Title|Description|Version|TimeUpdated|Expires|Last modified|License|Licence|Homepage|Commit)(\s*:)/i;
// ## #@# #?# #@?# #$# #@$# #$?# #@$?# #%# #@%#
const COSMETIC_SEPARATOR = /#@?(?:\$\?|\$|\?|%)?#/;
// Everything before the separator must be a domain list (may be empty)
const DOMAIN_LIST = /^[\w.\-*~,|\u0080-\uFFFF]*$/;
const OPTION = /^~?[A-Za-z_][\w-]*(=[\s\S]*)?$/;
const SIMPLE_VALUE = /^[\w.\-*~|\u0080-\uFFFF]+$/;
// Regex-only syntax: \d ( ) [ ] { } + ? | .* or ^/$ anchors
const REGEX_ONLY = /[\\()[\]{}+?|]|\.\*|^\^|\$$/;
// Limits the work spent on lines full of "$" or "/" (keeps it linear-ish)
const MAX_CANDIDATES = 8;

function push(out: AdblockSegment[], text: string, style: string | null): void {
    if (text) out.push({ text, style });
}

/** Splits on commas that are not escaped with a backslash. */
function splitOptions(text: string): string[] {
    const parts: string[] = [];
    let start = 0;
    for (let i = 0; i < text.length; i++) {
        if (text[i] === '\\') {
            i++;
        } else if (text[i] === ',') {
            parts.push(text.slice(start, i));
            start = i + 1;
        }
    }
    parts.push(text.slice(start));
    return parts;
}

function looksLikeOptions(text: string): boolean {
    if (!text) return false;
    return splitOptions(text).every(part => OPTION.test(part));
}

/** Domain names as one style, the , ~ | between them as operators. */
function pushDomainList(out: AdblockSegment[], text: string, style: string): void {
    let run = '';
    for (const ch of text) {
        if (ch === ',' || ch === '~' || ch === '|') {
            push(out, run, style);
            run = '';
            push(out, ch, STYLE.operator);
        } else {
            run += ch;
        }
    }
    push(out, run, style);
}

function pushOptions(out: AdblockSegment[], text: string): void {
    const parts = splitOptions(text);
    parts.forEach((part, index) => {
        if (index > 0) push(out, ',', STYLE.operator);
        let rest = part;
        if (rest.startsWith('~')) {
            push(out, '~', STYLE.operator);
            rest = rest.slice(1);
        }
        const eq = rest.indexOf('=');
        if (eq < 0) {
            push(out, rest, STYLE.option);
            return;
        }
        push(out, rest.slice(0, eq), STYLE.option);
        push(out, '=', STYLE.operator);
        const value = rest.slice(eq + 1);
        if (SIMPLE_VALUE.test(value)) {
            pushDomainList(out, value, STYLE.value); // domain=a.com|~b.com
        } else {
            push(out, value, STYLE.value);
        }
    });
}

/** Plain URL pattern: ||, leading/trailing |, ^ and * are operators. */
function pushPattern(out: AdblockSegment[], text: string): void {
    let start = 0;
    let end = text.length;
    if (text.startsWith('||')) {
        push(out, '||', STYLE.operator);
        start = 2;
    } else if (text.startsWith('|')) {
        push(out, '|', STYLE.operator);
        start = 1;
    }
    const trailingPipe = end > start && text[end - 1] === '|';
    if (trailingPipe) end--;

    let run = '';
    for (let i = start; i < end; i++) {
        const ch = text[i];
        if (ch === '^' || ch === '*') {
            push(out, run, STYLE.pattern);
            run = '';
            push(out, ch, STYLE.operator);
        } else {
            run += ch;
        }
    }
    push(out, run, STYLE.pattern);
    if (trailingPipe) push(out, '|', STYLE.operator);
}

/**
 * Finds the closing "/" of a regex rule ("/.../" or "/.../$options").
 * Returns its index in `text`, or -1 when the rule is not a regex.
 *
 * "/ads/banner/" is ambiguous: Adblock Plus and AdGuard read it as a regex,
 * uBlock Origin as a plain path. Text without any regex-only character
 * matches the same either way, so it is coloured as a plain path. Rules like
 * "/videojs8/nuevo.min.js" (no closing "/") are always plain paths.
 */
function findRegexEnd(text: string): number {
    if (text.length < 3 || text[0] !== '/') return -1;
    let tried = 0;
    for (let i = 1; i < text.length && tried < MAX_CANDIDATES; i++) {
        if (text[i] === '\\') {
            i++;
            continue;
        }
        if (text[i] !== '/' || i < 2) continue;
        const atEnd = i === text.length - 1;
        const beforeOptions = text[i + 1] === '$';
        if (!atEnd && !beforeOptions) continue;
        tried++;
        if (atEnd || looksLikeOptions(text.slice(i + 2))) {
            return REGEX_ONLY.test(text.slice(1, i)) ? i : -1;
        }
    }
    return -1;
}

/** Index of the "$" that starts the option list, or -1. */
function findOptionsStart(text: string, from: number): number {
    let index = text.length;
    for (let tried = 0; tried < MAX_CANDIDATES; tried++) {
        index = text.lastIndexOf('$', index - 1);
        if (index < from) return -1;
        if (looksLikeOptions(text.slice(index + 1))) return index;
        if (index === 0) return -1;
    }
    return -1;
}

function tokenizeNetworkRule(out: AdblockSegment[], line: string): void {
    let pos = 0;
    if (line.startsWith('@@')) {
        push(out, '@@', STYLE.exception);
        pos = 2;
    }
    const rest = line.slice(pos);

    const regexEnd = findRegexEnd(rest);
    if (regexEnd >= 0) {
        push(out, rest.slice(0, regexEnd + 1), STYLE.regexp);
        if (regexEnd + 1 < rest.length) {
            push(out, '$', STYLE.operator);
            pushOptions(out, rest.slice(regexEnd + 2));
        }
        return;
    }

    const dollar = findOptionsStart(rest, 0);
    if (dollar < 0) {
        pushPattern(out, rest);
        return;
    }
    pushPattern(out, rest.slice(0, dollar));
    push(out, '$', STYLE.operator);
    pushOptions(out, rest.slice(dollar + 1));
}

/** Returns false when the line is not a cosmetic/scriptlet/HTML rule. */
function tokenizeCosmeticRule(out: AdblockSegment[], line: string): boolean {
    if (line.startsWith('|') || line.startsWith('@@') || line.startsWith('/')) return false;

    const match = COSMETIC_SEPARATOR.exec(line);
    if (!match) return false;

    let prefix = line.slice(0, match.index);
    let modifier = '';
    // AdGuard modifier block: [$path=/foo,domain=a.com]example.com##.ad
    if (prefix.startsWith('[$')) {
        const close = prefix.indexOf(']');
        if (close < 0) return false;
        modifier = prefix.slice(0, close + 1);
        prefix = prefix.slice(close + 1);
    }
    if (!DOMAIN_LIST.test(prefix)) return false;

    const separator = match[0];
    const body = line.slice(match.index + separator.length);
    const isScript = separator.includes('%') || body.startsWith('+js(');

    push(out, modifier, STYLE.modifier);
    pushDomainList(out, prefix, STYLE.domain);
    push(out, separator, STYLE.separator);
    push(out, body, isScript ? STYLE.script : STYLE.selector);
    return true;
}

function tokenizeComment(out: AdblockSegment[], line: string): void {
    const match = METADATA.exec(line);
    if (!match) {
        push(out, line, STYLE.comment);
        return;
    }
    push(out, match[1], STYLE.comment);
    push(out, match[2] + match[3], STYLE.metaKey);
    push(out, line.slice(match[0].length), STYLE.comment);
}

function isHeader(line: string): boolean {
    const text = line.replace(/^\uFEFF/, '').trim();
    // "[$...]" starts an AdGuard modifier block, not a header
    return text.length >= 2 && text[0] === '[' && text[1] !== '$' && text[text.length - 1] === ']';
}

/**
 * Splits one filter list line into styled segments. Pure; never throws;
 * the segment texts always join back into the input line.
 */
export function tokenizeAdblockLine(line: string): AdblockSegment[] {
    const out: AdblockSegment[] = [];
    if (!line) return out;

    try {
        if (isHeader(line)) {
            push(out, line, STYLE.header);
        } else if (line.startsWith('!') || /^#(\s|$)/.test(line)) {
            tokenizeComment(out, line);
        } else if (!tokenizeCosmeticRule(out, line)) {
            out.length = 0;
            tokenizeNetworkRule(out, line);
        }
    } catch {
        out.length = 0;
    }

    // Safety net: whatever happened above, cover the whole line exactly
    if (out.map(segment => segment.text).join('') !== line) {
        return [{ text: line, style: null }];
    }
    return out;
}

/** CodeMirror extension: ad blocker filter list highlighting. */
export const adblock: () => Extension = lineLanguage('adblock', tokenizeAdblockLine, '!');
