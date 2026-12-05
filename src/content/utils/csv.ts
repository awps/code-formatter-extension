/**
 * CSV / TSV parsing for the table view. Pure, no DOM.
 *
 * Every loop moves forward by at least one character, so malformed input
 * (stray or unterminated quotes) can't throw or loop. Fields are cut out with
 * slice(), never built a character at a time.
 */

export type Delimiter = ',' | ';' | '\t' | '|';

/** Above this many characters the file is shown as text, not as a table. */
export const MAX_TABLE_LENGTH = 10 * 1024 * 1024;

const CANDIDATES: Delimiter[] = [',', ';', '\t', '|'];
const SAMPLE_RECORDS = 50;
/** Delimiter detection never reads further than this, even inside a quote. */
const SAMPLE_LENGTH = 256 * 1024;

const QUOTE = 34; // "
const LF = 10;
const CR = 13;
const BOM = 0xfeff;

export interface DelimiterHint {
    /** Page URL: a .tsv / .tab file is always tab-separated. */
    url?: string;
    /** document.contentType: text/tab-separated-values is always tab-separated. */
    contentType?: string;
}

function hintSaysTab(hint?: DelimiterHint): boolean {
    if (!hint) return false;
    if (hint.contentType && /^text\/tab-separated-values\b/i.test(hint.contentType.trim())) return true;
    if (hint.url) {
        let path = hint.url;
        try { path = new URL(hint.url).pathname; } catch { /* not a URL: use as is */ }
        if (/\.(tsv|tab)$/i.test(path)) return true;
    }
    return false;
}

/**
 * Field counts of the first records (blank lines skipped), quotes respected.
 */
function fieldCounts(text: string, delimiter: string, maxRecords: number): number[] {
    const d = delimiter.charCodeAt(0);
    const end = Math.min(text.length, SAMPLE_LENGTH);
    const counts: number[] = [];
    let i = text.charCodeAt(0) === BOM ? 1 : 0;
    let fields = 1;
    let empty = true;
    let quoted = false;

    while (i < end && counts.length < maxRecords) {
        const c = text.charCodeAt(i);
        if (quoted) {
            if (c === QUOTE) {
                if (text.charCodeAt(i + 1) === QUOTE) i++;
                else quoted = false;
            }
        } else if (c === QUOTE) {
            quoted = true;
            empty = false;
        } else if (c === d) {
            fields++;
            empty = false;
        } else if (c === LF || c === CR) {
            if (!empty) counts.push(fields);
            if (c === CR && text.charCodeAt(i + 1) === LF) i++;
            fields = 1;
            empty = true;
        } else {
            empty = false;
        }
        i++;
    }
    if (!empty && counts.length < maxRecords) counts.push(fields);
    return counts;
}

/** The most common value and how often it occurs. */
function mode(values: number[]): { value: number; count: number } {
    const tally = new Map<number, number>();
    let best = { value: 0, count: 0 };
    for (const v of values) {
        const n = (tally.get(v) ?? 0) + 1;
        tally.set(v, n);
        if (n > best.count || (n === best.count && v > best.value)) best = { value: v, count: n };
    }
    return best;
}

/**
 * Picks the delimiter (`,` `;` tab `|`) that splits the first ~50 records into
 * the most consistent number of columns (more than one). A .tsv / .tab URL or
 * the TSV content type forces tab. Falls back to comma.
 */
export function detectDelimiter(text: string, hint?: DelimiterHint): Delimiter {
    if (hintSaysTab(hint)) return '\t';

    let best: Delimiter = ',';
    let bestScore = 0;
    let bestColumns = 0;
    for (const delimiter of CANDIDATES) {
        const counts = fieldCounts(text, delimiter, SAMPLE_RECORDS);
        if (!counts.length) continue;
        const { value, count } = mode(counts);
        if (value < 2) continue;
        const score = count / counts.length;
        if (score > bestScore || (score === bestScore && value > bestColumns)) {
            best = delimiter;
            bestScore = score;
            bestColumns = value;
        }
    }
    return best;
}

/**
 * RFC 4180 parser: quoted fields, `""` escapes, delimiters and line breaks
 * inside quotes, CRLF / LF / CR, BOM stripped. A trailing line break and blank
 * lines don't make rows. Rows may have different lengths.
 *
 * Tolerant: text after a closing quote is kept (`"a"b` -> `ab`), a quote inside
 * an unquoted field is literal, and an unterminated quote runs to the end.
 */
export function parseCsv(text: string, delimiter: string = ','): string[][] {
    const d = delimiter.charCodeAt(0);
    const n = text.length;
    const rows: string[][] = [];
    let row: string[] = [];
    let i = text.charCodeAt(0) === BOM ? 1 : 0;
    if (i >= n) return rows;

    const endRow = () => {
        // A blank line is a single empty field: skip it
        if (!(row.length === 1 && row[0] === '')) rows.push(row);
        row = [];
    };

    for (;;) {
        // At the start of a field
        let value: string;
        if (text.charCodeAt(i) === QUOTE) {
            i++;
            let start = i;
            value = '';
            for (;;) {
                const q = text.indexOf('"', i);
                if (q === -1) {
                    value += text.slice(start);
                    i = n;
                    break;
                }
                if (text.charCodeAt(q + 1) === QUOTE) {
                    // "" -> " : keep up to and including the first quote
                    value += text.slice(start, q + 1);
                    i = q + 2;
                    start = i;
                    continue;
                }
                value += text.slice(start, q);
                i = q + 1;
                break;
            }
            // Anything between the closing quote and the delimiter stays
            const rest = i;
            while (i < n) {
                const c = text.charCodeAt(i);
                if (c === d || c === LF || c === CR) break;
                i++;
            }
            if (i > rest) value += text.slice(rest, i);
        } else {
            const start = i;
            while (i < n) {
                const c = text.charCodeAt(i);
                if (c === d || c === LF || c === CR) break;
                i++;
            }
            value = text.slice(start, i);
        }
        row.push(value);

        if (i >= n) {
            endRow();
            break;
        }

        const c = text.charCodeAt(i);
        if (c === d) {
            i++;
            if (i >= n) {
                // Delimiter at the very end: one more, empty field
                row.push('');
                endRow();
                break;
            }
            continue;
        }

        // Line break
        i += c === CR && text.charCodeAt(i + 1) === LF ? 2 : 1;
        endRow();
        if (i >= n) break;
    }

    return rows;
}

/** The most common column count across all rows, and the share of rows that have it. */
export function columnStats(rows: string[][]): { columns: number; share: number; max: number } {
    if (!rows.length) return { columns: 0, share: 0, max: 0 };
    const tally = new Map<number, number>();
    let columns = 0;
    let best = 0;
    let max = 0;
    for (const row of rows) {
        const len = row.length;
        if (len > max) max = len;
        const count = (tally.get(len) ?? 0) + 1;
        tally.set(len, count);
        if (count > best) {
            best = count;
            columns = len;
        }
    }
    return { columns, share: best / rows.length, max };
}

/**
 * True when the rows make a table: at least 2 columns, and at least 80% of
 * the rows have the most common column count.
 */
export function looksTabular(rows: string[][]): boolean {
    const { columns, share } = columnStats(rows);
    return columns >= 2 && share >= 0.8;
}

/**
 * Rows for the table view, or null when the text should stay text
 * (too large, or the rows don't line up).
 */
export function csvTableRows(text: string, hint?: DelimiterHint): string[][] | null {
    if (!text || text.length > MAX_TABLE_LENGTH) return null;
    const rows = parseCsv(text, detectDelimiter(text, hint));
    return looksTabular(rows) ? rows : null;
}

// Plain numbers: 42, -3.5, 1e6, .5, 1,234,567.89, 1.234,56, 12%. Each part
// needs a digit before the next separator, so there is no backtracking.
const NUMBER = /^[-+]?(?:\d+(?:[.,]\d+)*|[.,]\d+)(?:[eE][-+]?\d+)?%?$/;

/** True for a cell that reads as a number (surrounding spaces allowed). */
export function isNumericCell(value: string): boolean {
    return NUMBER.test(value.trim());
}

/**
 * For each column: true when every non-empty cell (header row excluded) is a
 * number and there is at least one.
 */
export function numericColumns(rows: string[][], columns: number): boolean[] {
    const numeric = new Array<boolean>(columns).fill(true);
    const seen = new Array<boolean>(columns).fill(false);
    let open = columns;
    for (let r = 1; r < rows.length && open > 0; r++) {
        const row = rows[r];
        const len = Math.min(row.length, columns);
        for (let col = 0; col < len; col++) {
            if (!numeric[col]) continue;
            const value = row[col];
            if (value === '' || value.trim() === '') continue;
            if (isNumericCell(value)) {
                seen[col] = true;
            } else {
                numeric[col] = false;
                open--;
            }
        }
    }
    return numeric.map((yes, col) => yes && seen[col]);
}
