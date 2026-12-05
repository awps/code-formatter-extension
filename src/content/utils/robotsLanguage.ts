import { Extension } from '@codemirror/state';
import { lineLanguage, push, safeTokenize, Segment } from './lineLanguage';

/**
 * robots.txt: "Directive: value" lines and "#" comments.
 */
const STYLE = {
    comment: 'comment',
    directive: 'keyword',      // User-agent, Disallow, Allow, Sitemap, Crawl-delay
    otherDirective: 'property', // anything else ("Host:", "Clean-param:", ...)
    colon: 'operator',
    agent: 'def',
    path: 'string',
    wildcard: 'operator',      // * and a trailing $ in paths
    url: 'link',
    number: 'number',
};

const KNOWN = /^(user-agent|disallow|allow|sitemap|crawl-delay)$/i;
const DIRECTIVE = /^(\s*)([A-Za-z][\w-]*)(\s*:)(\s*)/;

function pushPath(out: Segment[], text: string): void {
    let run = '';
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === '*' || (ch === '$' && i === text.length - 1)) {
            push(out, run, STYLE.path);
            run = '';
            push(out, ch, STYLE.wildcard);
        } else {
            run += ch;
        }
    }
    push(out, run, STYLE.path);
}

function pushValue(out: Segment[], key: string, value: string): void {
    const trimmed = value.replace(/\s+$/, '');
    const trailing = value.slice(trimmed.length);
    if (/^[a-z][\w+.-]*:\/\//i.test(trimmed)) {
        push(out, trimmed, STYLE.url);
    } else if (/^user-agent$/i.test(key)) {
        push(out, trimmed, STYLE.agent);
    } else if (/^\d+(\.\d+)?$/.test(trimmed)) {
        push(out, trimmed, STYLE.number);
    } else {
        pushPath(out, trimmed);
    }
    push(out, trailing, null);
}

function tokenize(out: Segment[], line: string): void {
    const hash = line.indexOf('#');
    const body = hash < 0 ? line : line.slice(0, hash);
    const comment = hash < 0 ? '' : line.slice(hash);

    const match = DIRECTIVE.exec(body);
    if (match) {
        push(out, match[1], null);
        push(out, match[2], KNOWN.test(match[2]) ? STYLE.directive : STYLE.otherDirective);
        push(out, match[3], STYLE.colon);
        push(out, match[4], null);
        pushValue(out, match[2], body.slice(match[0].length));
    } else {
        push(out, body, null);
    }
    push(out, comment, STYLE.comment);
}

/** Splits one robots.txt line into styled segments. Pure; never throws. */
export function tokenizeRobotsLine(line: string): Segment[] {
    return safeTokenize(line, tokenize);
}

/** CodeMirror extension: robots.txt highlighting. */
export const robots: () => Extension = lineLanguage('robots', tokenizeRobotsLine, '#');
