import { Extension } from '@codemirror/state';
import { lineLanguage, push, safeTokenize, Segment } from './lineLanguage';

/**
 * Makefiles: targets, variable assignments, $(VAR) references, directives,
 * comments, and (lightly) tab-indented recipe lines.
 */
const STYLE = {
    comment: 'comment',
    directive: 'keyword',   // ifeq, include, define, export, ...
    special: 'keyword',     // .PHONY, .SUFFIXES, ...
    target: 'def',          // all: in "all: build"
    variable: 'variable',   // CC in "CC := gcc"
    reference: 'variable-2', // $(CC) ${CC} $@ $<
    operator: 'operator',   // = := ?= += !=  : ::  and @ - + before a recipe
};

const DIRECTIVE = /^(\s*)(-?include|sinclude|ifeq|ifneq|ifdef|ifndef|else|endif|define|endef|export|unexport|override|undefine|private|vpath)(?=\s|$)/;
const ASSIGNMENT = /^(\s*)((?:(?:export|override|private)\s+)*)([^\s:#=!?+$]*(?:\$[({][^)}\s]*[)}][^\s:#=!?+$]*)*)(\s*)(::?=|:::=|\?=|\+=|!=|=)/;
const TARGET = /^([^\s:#=][^:#=]*?)(::?)(?!=)/;
// Single-character automatic variables: $@ $< $^ $? $* $+ $% $|
const AUTOMATIC = /[@<^?*+%|]/;
// Longest $(...) looked at; deeper or longer references are left as text
const MAX_REFERENCE = 200;

/** Index of the "#" that starts a comment ("\#" is an escaped hash), or -1. */
function commentStart(text: string): number {
    for (let i = text.indexOf('#'); i >= 0; i = text.indexOf('#', i + 1)) {
        if (text[i - 1] !== '\\') return i;
    }
    return -1;
}

/** Text with $(VAR), ${VAR}, $@ ... styled as references. */
function pushWithReferences(out: Segment[], text: string, style: string | null): void {
    let run = '';
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch !== '$' || i + 1 >= text.length) {
            run += ch;
            continue;
        }
        const next = text[i + 1];
        let end = -1;
        if (next === '(' || next === '{') {
            const close = next === '(' ? ')' : '}';
            let depth = 0;
            for (let j = i + 1; j < text.length && j - i <= MAX_REFERENCE; j++) {
                if (text[j] === next) depth++;
                else if (text[j] === close && --depth === 0) {
                    end = j + 1;
                    break;
                }
            }
        } else if (next === '$') {
            run += '$$'; // escaped dollar for the shell
            i++;
            continue;
        } else if (AUTOMATIC.test(next) || /\w/.test(next)) {
            end = i + 2;
        }
        if (end < 0) {
            run += ch;
            continue;
        }
        push(out, run, style);
        run = '';
        push(out, text.slice(i, end), STYLE.reference);
        i = end - 1;
    }
    push(out, run, style);
}

function pushWithComment(out: Segment[], text: string): void {
    const hash = commentStart(text);
    if (hash < 0) {
        pushWithReferences(out, text, null);
        return;
    }
    pushWithReferences(out, text.slice(0, hash), null);
    push(out, text.slice(hash), STYLE.comment);
}

function tokenize(out: Segment[], line: string): void {
    // Recipe line: handed to the shell as is; only prefixes and references stand out
    if (line[0] === '\t') {
        const match = /^(\t+)(\s*)([@+-]*)/.exec(line) as RegExpExecArray;
        push(out, match[1] + match[2], null);
        push(out, match[3], STYLE.operator);
        pushWithReferences(out, line.slice(match[0].length), null);
        return;
    }

    if (/^\s*#/.test(line)) {
        push(out, line, STYLE.comment);
        return;
    }

    // Before directives: "export PATH = x" is an assignment
    let match = ASSIGNMENT.exec(line);
    if (match && match[3]) {
        push(out, match[1], null);
        push(out, match[2], STYLE.directive);
        pushWithReferences(out, match[3], STYLE.variable);
        push(out, match[4], null);
        push(out, match[5], STYLE.operator);
        pushWithComment(out, line.slice(match[0].length));
        return;
    }

    match = DIRECTIVE.exec(line);
    if (match) {
        push(out, match[1], null);
        push(out, match[2], STYLE.directive);
        pushWithComment(out, line.slice(match[0].length));
        return;
    }

    match = TARGET.exec(line);
    if (match) {
        const names = match[1];
        const style = /^\s*\.[A-Z_]+\s*$/.test(names) ? STYLE.special : STYLE.target;
        pushWithReferences(out, names, style);
        push(out, match[2], STYLE.operator);
        pushWithComment(out, line.slice(match[0].length));
        return;
    }

    pushWithComment(out, line);
}

/** Splits one Makefile line into styled segments. Pure; never throws. */
export function tokenizeMakefileLine(line: string): Segment[] {
    return safeTokenize(line, tokenize);
}

/** CodeMirror extension: Makefile highlighting. */
export const makefile: () => Extension = lineLanguage('makefile', tokenizeMakefileLine, '#');
