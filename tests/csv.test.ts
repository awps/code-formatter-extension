import { readFileSync } from 'fs';
import { join } from 'path';
import {
    parseCsv, detectDelimiter, looksTabular, csvTableRows, isNumericCell, numericColumns, MAX_TABLE_LENGTH,
} from '../src/content/utils/csv';

const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', 'detection', name), 'utf8');

describe('parseCsv', () => {
    test('simple rows', () => {
        expect(parseCsv('a,b,c\n1,2,3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
    });

    test('quoted fields, escaped quotes, delimiters and line breaks inside quotes', () => {
        const text = 'name,note\n"Smith, J","said ""hi"""\n"multi\nline",x\n';
        expect(parseCsv(text)).toEqual([
            ['name', 'note'],
            ['Smith, J', 'said "hi"'],
            ['multi\nline', 'x'],
        ]);
    });

    test('an empty quoted field and a field that is only an escaped quote', () => {
        expect(parseCsv('"",""""\n')).toEqual([['', '"']]);
    });

    test('CRLF, LF and CR line breaks', () => {
        expect(parseCsv('a,b\r\n1,2\r\n')).toEqual([['a', 'b'], ['1', '2']]);
        expect(parseCsv('a,b\r1,2\r')).toEqual([['a', 'b'], ['1', '2']]);
        expect(parseCsv('a,b\n1,2\r\n3,4\r5,6')).toEqual([['a', 'b'], ['1', '2'], ['3', '4'], ['5', '6']]);
        expect(parseCsv('"x\r\ny",z')).toEqual([['x\r\ny', 'z']]);
    });

    test('BOM is stripped', () => {
        expect(parseCsv('﻿id,name\n1,a')).toEqual([['id', 'name'], ['1', 'a']]);
        expect(parseCsv('﻿"id",name')).toEqual([['id', 'name']]);
        expect(parseCsv('﻿')).toEqual([]);
    });

    test('empty fields', () => {
        expect(parseCsv('a,,c\n,,\n1,2,')).toEqual([['a', '', 'c'], ['', '', ''], ['1', '2', '']]);
        expect(parseCsv('a,')).toEqual([['a', '']]);
    });

    test('a trailing line break or blank lines make no rows', () => {
        expect(parseCsv('a,b\n1,2\n')).toEqual([['a', 'b'], ['1', '2']]);
        expect(parseCsv('a,b\n\n1,2\n\n\n')).toEqual([['a', 'b'], ['1', '2']]);
        expect(parseCsv('')).toEqual([]);
        expect(parseCsv('\n\n')).toEqual([]);
    });

    test('an unterminated quote runs to the end, without throwing', () => {
        expect(parseCsv('a,b\n"open,1\n2,3')).toEqual([['a', 'b'], ['open,1\n2,3']]);
        // A lone quote is one empty field: a blank row, dropped like blank lines
        expect(parseCsv('"')).toEqual([]);
        expect(parseCsv('a,"b')).toEqual([['a', 'b']]);
    });

    test('malformed quotes are tolerated', () => {
        // Text after a closing quote is kept; a quote inside an unquoted field is literal
        expect(parseCsv('"a"b,c\nx"y,z')).toEqual([['ab', 'c'], ['x"y', 'z']]);
        expect(parseCsv('5" pipe,"ok"\n')).toEqual([['5" pipe', 'ok']]);
    });

    test('ragged rows are kept as they are', () => {
        expect(parseCsv('a,b,c\n1,2\n1,2,3,4')).toEqual([['a', 'b', 'c'], ['1', '2'], ['1', '2', '3', '4']]);
    });

    test('other delimiters', () => {
        expect(parseCsv('a;b\n"1;2";3', ';')).toEqual([['a', 'b'], ['1;2', '3']]);
        expect(parseCsv('a\tb\n1,5\t2', '\t')).toEqual([['a', 'b'], ['1,5', '2']]);
        expect(parseCsv('a|b\n1|2', '|')).toEqual([['a', 'b'], ['1', '2']]);
    });

    test('200k rows parse quickly', () => {
        const line = '12345,"Doe, Jane",jane@example.com,"said ""ok""",3.14159,2024-01-01\n';
        const text = 'id,name,email,note,value,date\n' + line.repeat(200000);
        const start = Date.now();
        const rows = parseCsv(text);
        const elapsed = Date.now() - start;
        expect(rows.length).toBe(200001);
        expect(rows[200000]).toEqual(['12345', 'Doe, Jane', 'jane@example.com', 'said "ok"', '3.14159', '2024-01-01']);
        expect(elapsed).toBeLessThan(5000);
    });
});

describe('detectDelimiter', () => {
    test('comma', () => {
        expect(detectDelimiter('a,b,c\n1,2,3\n4,5,6')).toBe(',');
    });

    test('semicolon, with decimal commas in the values', () => {
        expect(detectDelimiter('name;price;qty\nA;1,50;2\nB;12,75;10\nC;3;1')).toBe(';');
    });

    test('tab', () => {
        expect(detectDelimiter('a\tb\tc\n1\t2\t3\n"x, y"\t2\t3')).toBe('\t');
    });

    test('pipe', () => {
        expect(detectDelimiter('a|b|c\n1|2|3\nhello, world|2|3')).toBe('|');
    });

    test('delimiters inside quotes do not count', () => {
        expect(detectDelimiter('a;b\n"1,2,3";x\n"4,5";y\n"6";z')).toBe(';');
    });

    test('.tsv / .tab URLs and the TSV content type force tab', () => {
        const commas = 'a,b\n1,2';
        expect(detectDelimiter(commas, { url: 'https://x.com/data.tsv' })).toBe('\t');
        expect(detectDelimiter(commas, { url: 'https://x.com/data.TAB?x=1' })).toBe('\t');
        expect(detectDelimiter(commas, { contentType: 'text/tab-separated-values; charset=utf-8' })).toBe('\t');
        expect(detectDelimiter(commas, { url: 'https://x.com/data.csv', contentType: 'text/csv' })).toBe(',');
    });

    test('nothing splits: comma', () => {
        expect(detectDelimiter('just one column\nof words')).toBe(',');
        expect(detectDelimiter('')).toBe(',');
    });

    test('the real fixture', () => {
        expect(detectDelimiter(fixture('csv.csv'))).toBe(',');
    });
});

describe('looksTabular', () => {
    test('consistent rows with 2+ columns', () => {
        expect(looksTabular([['a', 'b'], ['1', '2'], ['3', '4']])).toBe(true);
        expect(looksTabular([['a', 'b']])).toBe(true);
    });

    test('a few ragged rows are fine (80% share the column count)', () => {
        const rows = [['a', 'b', 'c'], ...Array.from({ length: 8 }, () => ['1', '2', '3']), ['1', '2']];
        expect(looksTabular(rows)).toBe(true);
    });

    test('one column, no rows, or mostly ragged rows', () => {
        expect(looksTabular([['a'], ['b']])).toBe(false);
        expect(looksTabular([])).toBe(false);
        expect(looksTabular([['a', 'b'], ['1'], ['1', '2', '3'], ['x', 'y', 'z', 'w'], ['p', 'q']])).toBe(false);
    });

    test('prose is not a table', () => {
        expect(csvTableRows('This is a sentence, with a comma.\nAnother line here.\nAnd one more, with two, commas.')).toBeNull();
    });
});

describe('csvTableRows', () => {
    test('the real fixture is a table', () => {
        const rows = csvTableRows(fixture('csv.csv'));
        expect(rows).not.toBeNull();
        expect(rows![0][0]).toBe('FIFA');
        expect(new Set(rows!.map(r => r.length)).size).toBe(1);
    });

    test('too large: stays text', () => {
        const big = 'a,b\n' + 'x'.repeat(MAX_TABLE_LENGTH);
        expect(csvTableRows(big)).toBeNull();
    });

    test('tab hint', () => {
        expect(csvTableRows('a\tb\n1\t2', { url: 'https://x.com/f.tsv' })).toEqual([['a', 'b'], ['1', '2']]);
    });
});

describe('numeric columns', () => {
    test('isNumericCell', () => {
        for (const v of ['0', '42', '-3.5', '+7', '1e6', '2.5E-3', '.5', '1,234,567.89', '1.234,56', '12%', ' 9 ']) {
            expect([v, isNumericCell(v)]).toEqual([v, true]);
        }
        for (const v of ['', 'abc', '1.2.3a', '--1', '1-2', '$5', '12 34', '0x1F', '2024-01-01']) {
            expect([v, isNumericCell(v)]).toEqual([v, false]);
        }
    });

    test('all non-empty values numeric, header ignored, empty column not numeric', () => {
        const rows = [['id', 'name', 'price', 'empty'], ['1', 'a', '9.99', ''], ['2', 'b', '', ''], ['3', '4', '10', '']];
        expect(numericColumns(rows, 4)).toEqual([true, false, true, false]);
    });
});
