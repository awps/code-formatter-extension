import { readFileSync } from 'fs';
import { join } from 'path';
import { Segment } from '../src/content/utils/lineLanguage';
import { tokenizeHostsLine } from '../src/content/utils/hostsLanguage';
import { tokenizeRobotsLine } from '../src/content/utils/robotsLanguage';
import { tokenizeMakefileLine } from '../src/content/utils/makefileLanguage';
import { tokenizeGitignoreLine } from '../src/content/utils/gitignoreLanguage';
import { tokenizeRequirementsLine } from '../src/content/utils/requirementsLanguage';
import { tokenizePlainTextLine } from '../src/content/utils/plainTextLanguage';

const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', 'detection', name), 'utf8');

/** Segments as [text, style] pairs, unstyled whitespace-only segments dropped. */
function pairs(segments: Segment[]): [string, string | null][] {
    return segments
        .filter(s => !(s.style === null && !s.text.trim()))
        .map(s => [s.text, s.style]);
}

/** The styled text of a line, by style. */
function styled(segments: Segment[], style: string): string[] {
    return segments.filter(s => s.style === style).map(s => s.text);
}

const TOKENIZERS: [string, (line: string) => Segment[], string][] = [
    ['hosts', tokenizeHostsLine, 'hosts_stevenblack.txt'],
    ['robots', tokenizeRobotsLine, 'robots.txt'],
    ['makefile', tokenizeMakefileLine, 'makefile.txt'],
    ['gitignore', tokenizeGitignoreLine, 'gitignore.txt'],
    ['requirements', tokenizeRequirementsLine, 'requirements.txt'],
    ['text', tokenizePlainTextLine, 'gpl3.txt'],
];

describe.each(TOKENIZERS)('%s tokenizer: always covers the line exactly', (_name, tokenize, file) => {
    test('every line of the fixture joins back', () => {
        for (const line of fixture(file).split('\n')) {
            expect(tokenize(line).map(s => s.text).join('')).toBe(line);
        }
    });

    test('empty line gives no segments', () => {
        expect(tokenize('')).toEqual([]);
    });

    test('random lines join back and never throw', () => {
        const alphabet = ['#', ' ', '\t', ':', '=', '$', '(', ')', '{', '}', '[', ']', '!', '*', '/', '\\', '"', "'",
            '@', ';', ',', '.', '<', '>', '~', 'a', 'Z', '1', '0', 'http://', 'x@y.z', '-', '_', '%', 'é'];
        let seed = 7;
        const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
        for (let n = 0; n < 2000; n++) {
            let line = '';
            const length = Math.floor(random() * 40);
            for (let i = 0; i < length; i++) line += alphabet[Math.floor(random() * alphabet.length)];
            const segments = tokenize(line);
            expect(segments.map(s => s.text).join('')).toBe(line);
            expect(segments.every(s => s.text.length > 0)).toBe(true);
        }
    });

    test('very long lines stay fast', () => {
        const long = [
            'a'.repeat(200000),
            '1.'.repeat(100000),
            'a@'.repeat(100000),
            'x.y'.repeat(60000) + '@',
            '"'.repeat(100000),
            '$('.repeat(100000),
            '['.repeat(100000),
            'http://'.repeat(30000),
            'key: ' + 'v '.repeat(100000),
            '0.0.0.0 ' + 'host '.repeat(40000),
        ];
        const start = Date.now();
        for (const line of long) {
            expect(tokenize(line).map(s => s.text).join('')).toBe(line);
        }
        expect(Date.now() - start).toBeLessThan(3000);
    });
});

describe('hosts', () => {
    test('address, host names, trailing comment', () => {
        expect(pairs(tokenizeHostsLine('0.0.0.0 ads.example.com tracker.example.com # bad'))).toEqual([
            ['0.0.0.0', 'number'], ['ads.example.com', 'def'], ['tracker.example.com', 'def'], ['# bad', 'comment'],
        ]);
    });

    test('IPv6 with a zone', () => {
        expect(pairs(tokenizeHostsLine('fe80::1%lo0 localhost'))).toEqual([['fe80::1%lo0', 'number'], ['localhost', 'def']]);
    });

    test('comment line', () => {
        expect(tokenizeHostsLine('# Title: StevenBlack/hosts')).toEqual([{ text: '# Title: StevenBlack/hosts', style: 'comment' }]);
    });

    test('a "#" inside a word is not a comment', () => {
        expect(styled(tokenizeHostsLine('127.0.0.1 a#b'), 'comment')).toEqual([]);
    });
});

describe('robots.txt', () => {
    test('known directive, path with wildcards', () => {
        expect(pairs(tokenizeRobotsLine('Disallow: /*?sessionid=$'))).toEqual([
            ['Disallow', 'keyword'], [':', 'operator'], ['/', 'string'], ['*', 'operator'], ['?sessionid=', 'string'], ['$', 'operator'],
        ]);
    });

    test('user agent, sitemap URL, crawl delay, other directives, comments', () => {
        expect(pairs(tokenizeRobotsLine('User-agent: Googlebot # main'))).toEqual([
            ['User-agent', 'keyword'], [':', 'operator'], ['Googlebot', 'def'], ['# main', 'comment'],
        ]);
        expect(styled(tokenizeRobotsLine('Sitemap: https://x.com/s.xml'), 'link')).toEqual(['https://x.com/s.xml']);
        expect(styled(tokenizeRobotsLine('Crawl-delay: 10'), 'number')).toEqual(['10']);
        expect(styled(tokenizeRobotsLine('Host: x.com'), 'property')).toEqual(['Host']);
        expect(tokenizeRobotsLine('# robots')).toEqual([{ text: '# robots', style: 'comment' }]);
    });
});

describe('Makefile', () => {
    test('assignments', () => {
        expect(pairs(tokenizeMakefileLine('CC := gcc'))).toEqual([['CC', 'variable'], [':=', 'operator'], [' gcc', null]]);
        expect(pairs(tokenizeMakefileLine('CFLAGS += -O2 $(EXTRA) # opt'))).toEqual([
            ['CFLAGS', 'variable'], ['+=', 'operator'], [' -O2 ', null], ['$(EXTRA)', 'variable-2'], ['# opt', 'comment'],
        ]);
        expect(styled(tokenizeMakefileLine('PREFIX ?= /usr'), 'operator')).toEqual(['?=']);
        expect(pairs(tokenizeMakefileLine('export PATH = x'))).toEqual([['export ', 'keyword'], ['PATH', 'variable'], ['=', 'operator'], [' x', null]]);
    });

    test('targets and special targets', () => {
        expect(pairs(tokenizeMakefileLine('all: main.o $(OBJS)'))).toEqual([
            ['all', 'def'], [':', 'operator'], [' main.o ', null], ['$(OBJS)', 'variable-2'],
        ]);
        expect(pairs(tokenizeMakefileLine('.PHONY: all clean'))).toEqual([['.PHONY', 'keyword'], [':', 'operator'], [' all clean', null]]);
        expect(styled(tokenizeMakefileLine('%.o:: %.c'), 'operator')).toEqual(['::']);
    });

    test('directives', () => {
        expect(styled(tokenizeMakefileLine('ifeq ($(OS),Windows_NT)'), 'keyword')).toEqual(['ifeq']);
        expect(styled(tokenizeMakefileLine('ifeq ($(OS),Windows_NT)'), 'variable-2')).toEqual(['$(OS)']);
        expect(styled(tokenizeMakefileLine('endif'), 'keyword')).toEqual(['endif']);
        expect(styled(tokenizeMakefileLine('-include config.mk'), 'keyword')).toEqual(['-include']);
        expect(styled(tokenizeMakefileLine('define BODY'), 'keyword')).toEqual(['define']);
    });

    test('recipe lines: prefixes and references only', () => {
        expect(pairs(tokenizeMakefileLine('\t@$(CC) -o $@ $^ ${LDFLAGS} $$HOME'))).toEqual([
            ['@', 'operator'], ['$(CC)', 'variable-2'], [' -o ', null], ['$@', 'variable-2'],
            ['$^', 'variable-2'], ['${LDFLAGS}', 'variable-2'], [' $$HOME', null],
        ]);
        // In a recipe "#" goes to the shell
        expect(styled(tokenizeMakefileLine('\techo "#x"'), 'comment')).toEqual([]);
    });

    test('nested references and comments', () => {
        expect(styled(tokenizeMakefileLine('X = $(patsubst %.c,%.o,$(SRC))'), 'variable-2')).toEqual(['$(patsubst %.c,%.o,$(SRC))']);
        expect(tokenizeMakefileLine('# just a comment')).toEqual([{ text: '# just a comment', style: 'comment' }]);
        expect(styled(tokenizeMakefileLine('A = x\\#y'), 'comment')).toEqual([]);
    });
});

describe('.gitignore', () => {
    test('negation, wildcards, slashes, comments', () => {
        expect(pairs(tokenizeGitignoreLine('!/logs/*.log'))).toEqual([
            ['!', 'keyword'], ['/', 'operator'], ['logs/', 'string'], ['*', 'operator'], ['.log', 'string'],
        ]);
        expect(pairs(tokenizeGitignoreLine('node_modules/'))).toEqual([['node_modules', 'string'], ['/', 'operator']]);
        expect(pairs(tokenizeGitignoreLine('**/build-[0-9]?'))).toEqual([
            ['*', 'operator'], ['*', 'operator'], ['/build-', 'string'], ['[0-9]', 'operator'], ['?', 'operator'],
        ]);
        expect(tokenizeGitignoreLine('# deps')).toEqual([{ text: '# deps', style: 'comment' }]);
        expect(pairs(tokenizeGitignoreLine('\\#notacomment'))).toEqual([['\\#', 'string-2'], ['notacomment', 'string']]);
    });
});

describe('requirements.txt', () => {
    test('name, extras, version spec, marker, comment', () => {
        expect(pairs(tokenizeRequirementsLine('requests[socks,security]>=2.8.1,<3 ; python_version < "3.8"  # http'))).toEqual([
            ['requests', 'def'], ['[', 'operator'], ['socks', 'attribute'], [',', 'operator'], ['security', 'attribute'], [']', 'operator'],
            ['>=', 'operator'], ['2.8.1', 'number'], [',', 'operator'], ['<', 'operator'], ['3', 'number'],
            [';', 'operator'], ['python_version', 'variable-2'], ['<', 'operator'], ['"3.8"', 'string'], ['# http', 'comment'],
        ]);
    });

    test('option lines', () => {
        expect(pairs(tokenizeRequirementsLine('-r base.txt'))).toEqual([['-r', 'keyword'], ['base.txt', 'string']]);
        expect(pairs(tokenizeRequirementsLine('-e .[socks]'))).toEqual([['-e', 'keyword'], ['.[socks]', 'string']]);
        expect(pairs(tokenizeRequirementsLine('--index-url=https://pypi.org/simple'))).toEqual([
            ['--index-url', 'keyword'], ['=', 'operator'], ['https://pypi.org/simple', 'link'],
        ]);
    });

    test('direct references, bare names, hashes', () => {
        expect(pairs(tokenizeRequirementsLine('pkg @ https://x.com/pkg.whl'))).toEqual([['pkg', 'def'], ['@', 'operator'], ['https://x.com/pkg.whl', 'link']]);
        expect(pairs(tokenizeRequirementsLine('trustme'))).toEqual([['trustme', 'def']]);
        expect(styled(tokenizeRequirementsLine('a==1.0 --hash=sha256:abc'), 'keyword')).toEqual(['--hash=sha256:abc']);
        expect(styled(tokenizeRequirementsLine('httpbin~=0.10.0'), 'number')).toEqual(['0.10.0']);
    });
});

describe('plain text', () => {
    test('whole-line comments: #, // and ; but not !', () => {
        for (const line of ['# note', '  // note', '; note']) {
            expect(tokenizePlainTextLine(line)).toEqual([{ text: line, style: 'comment' }]);
        }
        expect(styled(tokenizePlainTextLine('! not a comment'), 'comment')).toEqual([]);
    });

    test('URLs and e-mail addresses, without trailing punctuation', () => {
        const line = 'See https://example.com/a_(b). Or write to someone.else+x@mail.example.org, thanks.';
        expect(styled(tokenizePlainTextLine(line), 'link')).toEqual(['https://example.com/a_(b)', 'someone.else+x@mail.example.org']);
        expect(styled(tokenizePlainTextLine('(see <https://gnu.org/licenses/>)'), 'link')).toEqual(['https://gnu.org/licenses/']);
    });

    test('double-quoted strings, not apostrophes', () => {
        const line = 'The "Program" doesn\'t mean the user\'s "work".';
        expect(styled(tokenizePlainTextLine(line), 'string')).toEqual(['"Program"', '"work"']);
    });

    test('numbers: ints, decimals, versions, hex; not inside words', () => {
        const line = 'Version 1.2.3 costs 4.50 at 0x1F, not abc123 or v2';
        expect(styled(tokenizePlainTextLine(line), 'number')).toEqual(['1.2.3', '4.50', '0x1F']);
    });

    test('a short leading key with a value', () => {
        expect(pairs(tokenizePlainTextLine('Contact: mailto:security@example.com')).slice(0, 2)).toEqual([['Contact', 'property'], [': ', 'operator']]);
        expect(pairs(tokenizePlainTextLine('Preferred-Languages: en, de')).slice(0, 2)).toEqual([['Preferred-Languages', 'property'], [': ', 'operator']]);
        expect(pairs(tokenizePlainTextLine('OWNERDOMAIN=example.com')).slice(0, 2)).toEqual([['OWNERDOMAIN', 'property'], ['=', 'operator']]);
        // No value, a long key, prose before the colon, or a URL: no key
        expect(styled(tokenizePlainTextLine('Important notes:'), 'property')).toEqual([]);
        expect(styled(tokenizePlainTextLine('This is a sentence: with a colon'), 'property')).toEqual([]);
        expect(styled(tokenizePlainTextLine('a'.repeat(31) + ': x'), 'property')).toEqual([]);
        expect(styled(tokenizePlainTextLine('https://example.com/x'), 'property')).toEqual([]);
        expect(styled(tokenizePlainTextLine('https://example.com/x'), 'link')).toEqual(['https://example.com/x']);
    });

    test('prose stays mostly unstyled', () => {
        const segments = tokenizePlainTextLine('  Everyone is permitted to copy and distribute verbatim copies');
        expect(segments).toEqual([{ text: '  Everyone is permitted to copy and distribute verbatim copies', style: null }]);
    });

    test('only the start of a huge line is scanned', () => {
        const line = '1 '.repeat(10000);
        const segments = tokenizePlainTextLine(line);
        expect(segments[segments.length - 1].style).toBeNull();
        expect(segments[segments.length - 1].text.length).toBe(line.length - 5000);
    });
});
