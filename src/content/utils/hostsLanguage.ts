import { Extension } from '@codemirror/state';
import { lineLanguage, push, safeTokenize, Segment } from './lineLanguage';

/**
 * hosts files: "IP hostname [hostname...] [# comment]" per line.
 */
const STYLE = {
    comment: 'comment',
    address: 'number',
    host: 'def',
};

// IPv4, or IPv6 (has a colon), optionally with a zone ("fe80::1%lo0")
const ADDRESS = /^(\d{1,3}(\.\d{1,3}){3}|[0-9A-Fa-f]*:[0-9A-Fa-f:.]*(%\w+)?)$/;

function tokenize(out: Segment[], line: string): void {
    // Comment: "#" at the start or after whitespace runs to the end of the line
    const hash = line.search(/(^|\s)#/);
    const commentStart = hash < 0 ? line.length : (line[hash] === '#' ? hash : hash + 1);
    const body = line.slice(0, commentStart);

    let first = true;
    for (const part of body.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s/.test(part)) {
            push(out, part, null);
        } else if (first) {
            push(out, part, ADDRESS.test(part) ? STYLE.address : null);
            first = false;
        } else {
            push(out, part, STYLE.host);
        }
    }
    push(out, line.slice(commentStart), STYLE.comment);
}

/** Splits one hosts file line into styled segments. Pure; never throws. */
export function tokenizeHostsLine(line: string): Segment[] {
    return safeTokenize(line, tokenize);
}

/** CodeMirror extension: hosts file highlighting. */
export const hosts: () => Extension = lineLanguage('hosts', tokenizeHostsLine, '#');
