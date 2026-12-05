import { StreamLanguage, StringStream } from '@codemirror/language';
import { Extension } from '@codemirror/state';

/**
 * Shared plumbing for the small line-based highlighters (adblock, hosts,
 * robots.txt, Makefile, ...). Each one is a pure function that splits a line
 * into styled segments; this wrapper replays them as a CodeMirror
 * StreamLanguage.
 *
 * Styles are legacy stream token names ("comment", "string", "def", ...) that
 * StreamLanguage maps to highlight tags, so every bundled theme colours them.
 */
export interface Segment {
    text: string;
    style: string | null;
}

export type LineTokenizer = (line: string) => Segment[];

/** Appends a segment, skipping empty text. */
export function push(out: Segment[], text: string, style: string | null): void {
    if (text) out.push({ text, style });
}

/**
 * Runs a tokenizer so that it never throws and always covers the line exactly:
 * on any failure the whole line comes back as one unstyled segment.
 */
export function safeTokenize(line: string, tokenize: (out: Segment[], line: string) => void): Segment[] {
    const out: Segment[] = [];
    if (!line) return out;
    try {
        tokenize(out, line);
    } catch {
        return [{ text: line, style: null }];
    }
    let length = 0;
    for (const segment of out) length += segment.text.length;
    if (length !== line.length || out.map(segment => segment.text).join('') !== line) {
        return [{ text: line, style: null }];
    }
    return out;
}

interface LineState {
    line: string | null;
    segments: Segment[];
    index: number;   // next segment to consume
    offset: number;  // where that segment starts in the line
}

/** A CodeMirror extension that highlights each line with `tokenize`. */
export function lineLanguage(name: string, tokenize: LineTokenizer, lineComment?: string): () => Extension {
    let language: StreamLanguage<LineState> | null = null;
    return () => {
        // Lines are independent: the state only caches the current line's segments
        language ??= StreamLanguage.define<LineState>({
            name,
            startState: () => ({ line: null, segments: [], index: 0, offset: 0 }),
            copyState: state => ({ ...state }),
            token(stream: StringStream, state: LineState): string | null {
                if (stream.sol() || state.line !== stream.string || stream.pos < state.offset) {
                    state.line = stream.string;
                    state.segments = tokenize(stream.string);
                    state.index = 0;
                    state.offset = 0;
                }
                // Consume the segment under the cursor
                while (state.index < state.segments.length) {
                    const segment = state.segments[state.index];
                    const end = state.offset + segment.text.length;
                    state.index++;
                    state.offset = end;
                    if (stream.pos < end) {
                        stream.pos = end;
                        return segment.style;
                    }
                }
                stream.skipToEnd();
                return null;
            },
            languageData: lineComment ? { commentTokens: { line: lineComment } } : {},
        });
        return language;
    };
}
