import { Extension } from '@codemirror/state';
import { lineLanguage, push, safeTokenize, Segment } from './lineLanguage';

/**
 * .gitignore / .dockerignore / .npmignore: one path pattern per line.
 */
const STYLE = {
    comment: 'comment',
    negation: 'keyword',  // leading "!"
    wildcard: 'operator', // * ** ? [...]
    slash: 'operator',    // leading or trailing "/"
    escape: 'string-2',   // \# \! \*
    path: 'string',
};

function tokenize(out: Segment[], line: string): void {
    if (line.startsWith('#')) {
        push(out, line, STYLE.comment);
        return;
    }
    let start = 0;
    let end = line.length;
    // Trailing spaces are ignored by git unless escaped
    while (end > start && line[end - 1] === ' ' && line[end - 2] !== '\\') end--;

    if (line[0] === '!') {
        push(out, '!', STYLE.negation);
        start = 1;
    }
    if (line[start] === '/') {
        push(out, '/', STYLE.slash);
        start++;
    }
    const trailingSlash = end > start && line[end - 1] === '/';
    const bodyEnd = trailingSlash ? end - 1 : end;

    // Last "]" of the pattern: no "[" after it can open a class (keeps it linear)
    const lastClose = line.lastIndexOf(']', bodyEnd - 1);
    let run = '';
    for (let i = start; i < bodyEnd; i++) {
        const ch = line[i];
        if (ch === '\\' && i + 1 < bodyEnd) {
            push(out, run, STYLE.path);
            run = '';
            push(out, line.slice(i, i + 2), STYLE.escape);
            i++;
        } else if (ch === '*' || ch === '?') {
            push(out, run, STYLE.path);
            run = '';
            push(out, ch, STYLE.wildcard);
        } else if (ch === '[') {
            const close = lastClose > i ? line.indexOf(']', i + 1) : -1;
            if (close < 0) {
                run += ch;
                continue;
            }
            push(out, run, STYLE.path);
            run = '';
            push(out, line.slice(i, close + 1), STYLE.wildcard);
            i = close;
        } else {
            run += ch;
        }
    }
    push(out, run, STYLE.path);
    if (trailingSlash) push(out, '/', STYLE.slash);
    push(out, line.slice(end), null);
}

/** Splits one ignore-file line into styled segments. Pure; never throws. */
export function tokenizeGitignoreLine(line: string): Segment[] {
    return safeTokenize(line, tokenize);
}

/** CodeMirror extension: .gitignore-style highlighting. */
export const gitignore: () => Extension = lineLanguage('gitignore', tokenizeGitignoreLine, '#');
