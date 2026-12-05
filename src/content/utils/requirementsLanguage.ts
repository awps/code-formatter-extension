import { Extension } from '@codemirror/state';
import { lineLanguage, push, safeTokenize, Segment } from './lineLanguage';

/**
 * pip requirements files (requirements.txt, constraints.txt):
 *   name[extra1,extra2] >=1.0, <2 ; python_version < "3.12"  # comment
 *   -r other.txt   -e .[socks]   --index-url https://...
 */
const STYLE = {
    comment: 'comment',
    option: 'keyword',     // -r -e --hash=...
    value: 'string',       // the path or URL after an option
    url: 'link',
    name: 'def',           // the package name
    extra: 'attribute',    // socks in [socks]
    operator: 'operator',  // == >= ~= < , [ ] @ ;
    version: 'number',
    markerName: 'variable-2', // python_version, sys_platform, ...
    markerWord: 'keyword', // and, or, in, not
    string: 'string',
};

const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?/;
const OPERATOR = /^(===|==|~=|!=|<=|>=|<|>)/;
const VERSION = /^[\w.*+!-]+/;

/** Index of a "#" comment: at the start or after whitespace; -1 if none. */
function commentStart(line: string): number {
    const match = /(^|\s)#/.exec(line);
    if (!match) return -1;
    return match.index + match[1].length;
}

function pushOptionLine(out: Segment[], text: string): void {
    // -r file.txt | --index-url=https://... | -e git+https://...#egg=name
    const match = /^(-{1,2}[A-Za-z][\w-]*)(=|\s+)?(.*)$/.exec(text) as RegExpExecArray;
    push(out, match[1], STYLE.option);
    push(out, match[2] ?? '', match[2] === '=' ? STYLE.operator : null);
    const value = match[3];
    push(out, value, /^[a-z][\w+.-]*:\/\//i.test(value) ? STYLE.url : STYLE.value);
}

function pushMarker(out: Segment[], text: string): void {
    const parts = text.split(/("[^"]*"|'[^']*'|[<>=!~]=?=?|\s+|\(|\))/);
    for (const part of parts) {
        if (!part) continue;
        if (/^["']/.test(part)) push(out, part, STYLE.string);
        else if (/^[<>=!~]/.test(part) || part === '(' || part === ')') push(out, part, STYLE.operator);
        else if (/^(and|or|in|not)$/.test(part)) push(out, part, STYLE.markerWord);
        else if (/^\w+$/.test(part)) push(out, part, STYLE.markerName);
        else push(out, part, null);
    }
}

function pushRequirement(out: Segment[], text: string): void {
    const name = NAME.exec(text);
    if (!name) {
        push(out, text, null);
        return;
    }
    push(out, name[0], STYLE.name);
    let rest = text.slice(name[0].length);

    // Extras: [socks,security]
    const extras = /^(\s*)\[([^\]]*)\]/.exec(rest);
    if (extras) {
        push(out, extras[1], null);
        push(out, '[', STYLE.operator);
        for (const part of extras[2].split(/(,)/)) {
            push(out, part, part === ',' ? STYLE.operator : STYLE.extra);
        }
        push(out, ']', STYLE.operator);
        rest = rest.slice(extras[0].length);
    }

    // Environment marker after ";"
    const semicolon = rest.indexOf(';');
    const spec = semicolon < 0 ? rest : rest.slice(0, semicolon);
    const marker = semicolon < 0 ? '' : rest.slice(semicolon + 1);

    // Direct reference: name @ https://...
    const direct = /^(\s*)(@)(\s*)(.*)$/.exec(spec);
    if (direct) {
        push(out, direct[1], null);
        push(out, direct[2], STYLE.operator);
        push(out, direct[3], null);
        push(out, direct[4], STYLE.url);
    } else {
        let i = 0;
        while (i < spec.length) {
            const tail = spec.slice(i);
            const space = /^\s+/.exec(tail);
            const op = OPERATOR.exec(tail);
            const option = /^--?[A-Za-z][\w-]*(=\S*)?/.exec(tail);
            const version = VERSION.exec(tail);
            let match: string;
            let style: string | null;
            if (space) [match, style] = [space[0], null];
            else if (op) [match, style] = [op[0], STYLE.operator];
            else if (tail[0] === ',') [match, style] = [',', STYLE.operator];
            else if (option && /^\s/.test(spec[i - 1] ?? ' ')) [match, style] = [option[0], STYLE.option];
            else if (version) [match, style] = [version[0], STYLE.version];
            else [match, style] = [tail[0], null];
            push(out, match, style);
            i += match.length;
        }
    }

    if (semicolon >= 0) {
        push(out, ';', STYLE.operator);
        pushMarker(out, marker);
    }
}

// Real requirement lines are short; anything longer is shown as is
const MAX_LINE = 2000;

function tokenize(out: Segment[], line: string): void {
    if (line.length > MAX_LINE) {
        push(out, line, null);
        return;
    }
    const hash = commentStart(line);
    const body = hash < 0 ? line : line.slice(0, hash);
    const comment = hash < 0 ? '' : line.slice(hash);

    const indent = /^\s*/.exec(body)![0];
    push(out, indent, null);
    const text = body.slice(indent.length);
    if (text.startsWith('-')) pushOptionLine(out, text);
    else pushRequirement(out, text);
    push(out, comment, STYLE.comment);
}

/** Splits one requirements.txt line into styled segments. Pure; never throws. */
export function tokenizeRequirementsLine(line: string): Segment[] {
    return safeTokenize(line, tokenize);
}

/** CodeMirror extension: pip requirements highlighting. */
export const requirements: () => Extension = lineLanguage('requirements', tokenizeRequirementsLine, '#');
