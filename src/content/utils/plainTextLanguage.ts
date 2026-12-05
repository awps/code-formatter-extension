import { Extension } from '@codemirror/state';
import { lineLanguage, push, safeTokenize, Segment } from './lineLanguage';

/**
 * "Plain text": the fallback for any text file we have no better highlighter
 * for (licenses, RFCs, notes, logs, CSV, ...). Restrained on purpose so prose
 * stays readable: whole-line comments, URLs, e-mail addresses, "double-quoted"
 * strings, numbers, and a leading "Key:" / "key =" are coloured; nothing else.
 * Single quotes are left alone: in prose they are apostrophes.
 */
const STYLE = {
    comment: 'comment',
    key: 'property',
    separator: 'operator',
    url: 'link',
    email: 'link',
    string: 'string',
    number: 'number',
};

// Only the start of a very long line is looked at; the rest stays unstyled
const MAX_SCAN = 5000;
// A quoted string longer than this is probably not one
const MAX_STRING = 300;

// "Key:" / "Key-Name:" / "key =" / "some.key=" at the start, with a value after it
const LEADING_KEY = /^(\s*)([A-Za-z_][\w.-]{0,29})(\s*[:=]\s*)(?=\S)/;
const COMMENT = /^\s*(#|\/\/|;)/;
const SCHEME = /^(?:https?|ftp|file|wss?):\/\/|^mailto:/i;
const NUMBER = /0[xX][0-9a-fA-F]+|\d+(?:\.\d+)*/y;
// Local part capped so a long run of word characters stays cheap
const EMAIL = /[\w.+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){1,8}/y;
const WORD = /[\w]/;

function isWordChar(ch: string | undefined): boolean {
    return ch !== undefined && WORD.test(ch);
}

/** End of a URL starting at `start`: stops at whitespace or quotes, drops trailing punctuation. */
function urlEnd(text: string, start: number): number {
    let end = start;
    while (end < text.length && !/[\s<>"'`]/.test(text[end])) end++;
    while (end > start && /[.,;:!?)\]}]/.test(text[end - 1])) {
        // Keep a closing bracket that has its opening one inside the URL
        const ch = text[end - 1];
        const open = ch === ')' ? '(' : ch === ']' ? '[' : ch === '}' ? '{' : '';
        if (open && text.slice(start, end - 1).includes(open)) break;
        end--;
    }
    return end;
}

/** URLs, e-mail addresses, "strings" and numbers in `text`. */
function pushInline(out: Segment[], text: string, hasAt: boolean): void {
    let run = '';
    let i = 0;
    while (i < text.length) {
        const ch = text[i];
        const prev = text[i - 1];
        let end = -1;
        let style: string | null = null;

        if (ch === '"') {
            const close = text.indexOf('"', i + 1);
            if (close > i + 1 && close - i <= MAX_STRING) {
                end = close + 1;
                style = STYLE.string;
            }
        } else if (!isWordChar(prev) && /[A-Za-z]/.test(ch) && SCHEME.test(text.slice(i, i + 9))) {
            end = urlEnd(text, i);
            style = STYLE.url;
        } else if (hasAt && isWordChar(ch) && !isWordChar(prev) && prev !== '.' && prev !== '+' && prev !== '-') {
            EMAIL.lastIndex = i;
            const match = EMAIL.exec(text);
            if (match && !isWordChar(text[i + match[0].length])) {
                end = i + match[0].length;
                style = STYLE.email;
            }
        }
        if (end < 0 && /\d/.test(ch) && !isWordChar(prev) && prev !== '.') {
            NUMBER.lastIndex = i;
            const match = NUMBER.exec(text);
            if (match && !isWordChar(text[i + match[0].length])) {
                end = i + match[0].length;
                style = STYLE.number;
            }
        }

        if (end > i) {
            push(out, run, null);
            run = '';
            push(out, text.slice(i, end), style);
            i = end;
        } else {
            run += ch;
            i++;
        }
    }
    push(out, run, null);
}

function tokenize(out: Segment[], line: string): void {
    if (COMMENT.test(line)) {
        push(out, line, STYLE.comment);
        return;
    }
    const scanned = line.length > MAX_SCAN ? line.slice(0, MAX_SCAN) : line;
    const rest = line.slice(scanned.length);
    let text = scanned;

    const key = LEADING_KEY.exec(text);
    // "https://..." at the start of a line is a URL, not a key
    if (key && !/^\s*:\/\//.test(text.slice(key[1].length + key[2].length))) {
        push(out, key[1], null);
        push(out, key[2], STYLE.key);
        push(out, key[3], STYLE.separator);
        text = text.slice(key[0].length);
    }

    pushInline(out, text, text.includes('@'));
    push(out, rest, null);
}

/** Splits one line of plain text into styled segments. Pure; never throws. */
export function tokenizePlainTextLine(line: string): Segment[] {
    return safeTokenize(line, tokenize);
}

/** CodeMirror extension: restrained highlighting for any text file. */
export const plainText: () => Extension = lineLanguage('text', tokenizePlainTextLine);
