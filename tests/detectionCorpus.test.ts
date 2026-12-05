import { readFileSync } from 'fs';
import { join } from 'path';
import { languageFromUrl } from '../src/background/utils/languageFromUrl';
import { resolveLanguage, ResolvedLanguage } from '../src/content/utils/resolveLanguage';
import { detectLanguage } from '../src/content/utils/languageDetection';

// Real files (trimmed to their first ~120 lines) and synthetic look-alikes of
// site-owned files. The whole path a page takes: URL + content type -> hint ->
// language and whether the text gets reformatted.
const FIXTURES = join(__dirname, 'fixtures', 'detection');
const fixture = (name: string) => readFileSync(join(FIXTURES, name), 'utf8');

const TEXT = 'text/plain; charset=utf-8';
const GH = 'https://raw.githubusercontent.com';

function run(url: string, contentType: string, code: string): ResolvedLanguage | null {
    return resolveLanguage(languageFromUrl(url, contentType), code);
}

type Row = [url: string, contentType: string, file: string, expected: string | null, format?: boolean];

describe('text and config files: highlighted by name, extension or content, never formatted', () => {
    const rows: Row[] = [
        ['https://www.gnu.org/licenses/gpl-3.0.txt', TEXT, 'gpl3.txt', 'text'],
        ['https://www.rfc-editor.org/rfc/rfc2616.txt', TEXT, 'rfc2616.txt', 'text'],
        [`${GH}/StevenBlack/hosts/master/hosts`, TEXT, 'hosts_stevenblack.txt', 'hosts'],
        [`${GH}/datasets/country-codes/main/data/country-codes.csv`, TEXT, 'csv.csv', 'csv'],
        ['https://example.com/exports/country-codes.tsv', 'text/tab-separated-values', 'csv.csv', 'csv'],
        ['https://example.com/api/export?format=csv', 'text/csv; charset=utf-8', 'csv.csv', 'csv'],
        [`${GH}/nodejs/docker-node/main/22/bookworm/Dockerfile`, TEXT, 'dockerfile.txt', 'dockerfile'],
        [`${GH}/git/git/master/Makefile`, TEXT, 'makefile.txt', 'makefile'],
        [`${GH}/nvm-sh/nvm/master/install.sh`, TEXT, 'shell.sh', 'shell'],
        [`${GH}/php/php-src/master/php.ini-development`, TEXT, 'ini.ini', 'ini'],
        [`${GH}/rails/rails/main/Gemfile`, TEXT, 'ruby.rb', 'ruby'],
        [`${GH}/apple/swift-argument-parser/main/Package.swift`, TEXT, 'swift.swift', 'swift'],
        [`${GH}/git/git/master/hex.c`, TEXT, 'c.c', 'cpp'],
        [`${GH}/nginx/nginx/master/conf/nginx.conf`, TEXT, 'nginx.conf', 'nginx'],
        [`${GH}/square/okhttp/master/build.gradle.kts`, TEXT, 'kotlin.kt', 'kotlin'],
        ['https://example.com/robots.txt', TEXT, 'robots.txt', 'robots'],
        ['https://example.com/.well-known/security.txt', TEXT, 'security.txt', 'text'],
        ['https://github.com/git/git/commit/0123abc.patch', TEXT, 'diff.patch', 'diff'],
        ['https://plugins.svn.wordpress.org/akismet/trunk/readme.txt', TEXT, 'wp_readme.txt', 'text'],
        ['https://example.com/llms.txt', TEXT, 'llms.txt', 'text'],
        [`${GH}/AdguardTeam/AdguardFilters/master/README.md`, TEXT, 'adguard_readme.md', 'md'],
        [`${GH}/laravel/laravel/master/.env.example`, TEXT, 'env.txt', 'ini'],
        [`${GH}/github/gitignore/main/Node.gitignore`, TEXT, 'gitignore.txt', 'gitignore'],
        ['https://example.com/certs/cacert.pem', 'application/x-pem-file', 'cacert.pem', 'pem'],
        [`${GH}/rust-lang/cargo/master/Cargo.toml`, TEXT, 'toml.toml', 'toml'],
        [`${GH}/facebook/react/main/LICENSE`, TEXT, 'license_mit.txt', 'text'],
        [`${GH}/psf/black/main/requirements-dev.txt`, TEXT, 'requirements.txt', 'requirements'],
        ['https://example.com/ads.txt', TEXT, 'ads.txt', 'text'],
        ['https://example.com/live/x.m3u8', 'application/vnd.apple.mpegurl', 'playlist.m3u8', 'text'],
    ];

    // Rest parameters: a fifth named parameter would make Jest wait for a done() callback
    test.each(rows)('%s', (...row: Row) => {
        const [url, contentType, file, expected] = row;
        expect(run(url, contentType, fixture(file))).toEqual({ language: expected, format: false });
    });
});

describe('certain content sniffers (any URL without a known name or extension)', () => {
    const rows: [url: string, file: string, expected: string][] = [
        ['https://x.com/blocklist.txt', 'hosts_stevenblack.txt', 'hosts'],
        ['https://x.com/raw/abc123', 'hosts_stevenblack.txt', 'hosts'],
        ['https://x.com/raw/install', 'shell.sh', 'shell'],
        ['https://x.com/scripts/setup.txt', 'shell.sh', 'shell'],
        ['https://x.com/changes.txt', 'diff.patch', 'diff'],
        ['https://x.com/raw/0123abc', 'diff.patch', 'diff'],
        ['https://x.com/crawl-rules.txt', 'robots.txt', 'robots'],
        ['https://x.com/php.ini-production', 'ini.ini', 'ini'],
        ['https://x.com/raw/php-settings', 'ini.ini', 'ini'],
    ];

    test.each(rows)('%s (%s) -> %s', (url, file, expected) => {
        expect(run(url, TEXT, fixture(file))).toEqual({ language: expected, format: false });
    });

    test.each([
        ['#!/bin/sh\necho hi\n', 'shell'],
        ['#!/usr/bin/env bash\nset -e\n', 'shell'],
        ['#!/bin/zsh\nprint hi\n', 'shell'],
        ['#!/usr/bin/env python3\nprint("hi")\n', 'py'],
        ['#!/usr/bin/python2.7\nprint "hi"\n', 'py'],
        ['#!/usr/bin/env node\nconsole.log(1)\n', 'js'],
        ['#!/usr/bin/env ruby\nputs 1\n', 'ruby'],
        ['#!/usr/bin/perl -w\nprint 1;\n', 'perl'],
        ['#!/usr/bin/env -S deno run\nhello there\n', 'text'],
    ])('shebang %j -> %s (highlighted, not formatted)', (code, expected) => {
        expect(run('https://x.com/raw/script', TEXT, code)).toEqual({ language: expected, format: false });
        expect(run('https://x.com/script.txt', TEXT, code)).toEqual({ language: expected, format: false });
    });

    test('a file starting with -----BEGIN is PEM', () => {
        const pem = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n';
        expect(run('https://x.com/raw/cert', TEXT, pem)).toEqual({ language: 'pem', format: false });
    });

    test('a few IP lines in prose are not a hosts file', () => {
        const code = 'Servers:\n10.0.0.1 web\n10.0.0.2 db\nThe database lives on the second box.\nAsk ops for access.\n';
        expect(run('https://x.com/notes.txt', TEXT, code)).toEqual({ language: 'text', format: false });
    });

    test('TOML without an extension is not taken for INI', () => {
        expect(detectLanguage(fixture('toml.toml'), 'guess')).not.toBe('ini');
        expect(detectLanguage(fixture('toml.toml'), 'strict')).toBe('unknown');
    });

    test('a diff discussed in prose is not a diff', () => {
        const code = 'To see changes, run diff --git between two commits.\n--- this is a rule\n+++ not a header\n';
        expect(run('https://x.com/notes.txt', TEXT, code)).toEqual({ language: 'text', format: false });
    });
});

describe('ad blocker filter lists', () => {
    const rows: Row[] = [
        ['https://easylist.to/easylist/easylist.txt', TEXT, 'easylist.txt', 'adblock', false],
        [`${GH}/uBlockOrigin/uAssets/master/filters/filters.txt`, TEXT, 'ublock.txt', 'adblock', false],
        ['https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=1&mimetype=plaintext', TEXT, 'peterlowe.txt', 'adblock', false],
    ];

    test.each(rows)('%s', (url, contentType, file, expected, format) => {
        expect(run(url, contentType, fixture(file))).toEqual({ language: expected, format });
    });
});

// Guessing (no extension) must not see code in prose or config either
describe('guess mode stays quiet on non-code text', () => {
    const files = [
        'gpl3.txt', 'rfc2616.txt', 'csv.csv', 'dockerfile.txt', 'makefile.txt',
        'ruby.rb', 'nginx.conf', 'kotlin.kt', 'env.txt', 'gitignore.txt',
        'toml.toml', 'license_mit.txt', 'requirements.txt', 'security.txt', 'ads.txt',
        'playlist.m3u8', 'cacert.pem', 'swift.swift',
    ];

    test.each(files)('%s', (file) => {
        expect(detectLanguage(fixture(file), 'guess')).toBe('unknown');
    });

    // These files prove their own type: the certain sniffers name them
    test.each([
        ['hosts_stevenblack.txt', 'hosts'],
        ['shell.sh', 'shell'],
        ['ini.ini', 'ini'],
        ['diff.patch', 'diff'],
        ['robots.txt', 'robots'],
    ])('%s -> %s', (file, expected) => {
        expect(detectLanguage(fixture(file), 'guess')).toBe(expected);
    });
});

describe('guess mode: code without an extension is highlighted, not rewritten', () => {
    const url = 'https://example.com/raw/snippet';
    const rows: [file: string, expected: string, format: boolean][] = [
        ['app.js', 'js', false],
        ['app.min.js', 'js', false],
        ['style.css', 'css', false],
        ['style.min.css', 'css', false],
        ['script.py', 'py', false],
        ['config.yaml', 'yaml', false],
        ['dump.sql', 'sql', false],
        ['doc.md', 'md', false],
        ['main.go', 'go', false],
        ['main.rs', 'rs', false],
        ['Main.java', 'java', false],
        ['Program.cs', 'cs', false],
        ['main.cpp', 'cpp', false],
        ['index.php', 'php', false],
        ['data.json', 'json', true],
        ['data.min.json', 'json', true],
        ['feed.xml', 'xml', false],
    ];

    test.each(rows)('%s -> %s', (file, expected, format) => {
        expect(languageFromUrl(url, TEXT)).toBe('auto-detect');
        expect(run(url, TEXT, fixture(`code/${file}`))).toEqual({ language: expected, format });
    });

    test('unparseable JSON-like text is highlighted as JSON but not formatted', () => {
        const code = '{\n  "a": 1,\n  "b": [1, 2,],\n}';
        expect(run(url, TEXT, code)).toEqual({ language: 'json', format: false });
    });
});

describe('trusted hints', () => {
    const js = fixture('code/app.js');

    test('.js is JavaScript and formatted, whatever the content type', () => {
        expect(run('https://x.com/app.js', TEXT, js)).toEqual({ language: 'js', format: true });
        expect(run('https://x.com/app.js', 'application/octet-stream', js)).toEqual({ language: 'js', format: true });
    });

    test('.css is CSS and formatted', () => {
        expect(run('https://x.com/style.css', 'text/css', fixture('code/style.css'))).toEqual({ language: 'css', format: true });
    });

    test('content type application/json without an extension', () => {
        expect(run('https://x.com/feed', 'application/json', fixture('code/data.json'))).toEqual({ language: 'json', format: true });
    });

    test('content type text/javascript without an extension', () => {
        expect(run('https://x.com/bundle', 'text/javascript', js)).toEqual({ language: 'js', format: true });
    });

    test('a .js file holding valid JSON is JSON', () => {
        expect(run('https://x.com/data.js', 'text/javascript', fixture('code/data.json'))).toEqual({ language: 'json', format: true });
    });

    test('.c, .h and .hpp use the C++ highlighter, unformatted', () => {
        for (const url of ['https://x.com/a.c', 'https://x.com/a.h', 'https://x.com/a.hpp']) {
            expect(run(url, TEXT, fixture('c.c'))).toEqual({ language: 'cpp', format: false });
        }
    });
});

describe('strict mode: unsupported extensions accept only certain detections', () => {
    test('.txt with valid JSON is JSON, formatted', () => {
        expect(run('https://x.com/data.txt', TEXT, fixture('code/data.json'))).toEqual({ language: 'json', format: true });
    });

    test('.txt with JavaScript is plain text (accepted trade-off)', () => {
        expect(run('https://x.com/notes.txt', TEXT, fixture('code/app.js'))).toEqual({ language: 'text', format: false });
    });

    test('.txt starting with <?xml is XML', () => {
        expect(run('https://x.com/feed.txt', TEXT, fixture('code/feed.xml'))).toEqual({ language: 'xml', format: false });
    });

    test('.txt starting with <?php is PHP', () => {
        expect(run('https://x.com/source.txt', TEXT, fixture('code/index.php'))).toEqual({ language: 'php', format: false });
    });
});

describe('dynamic pages (.php, .aspx, ...) go by content type', () => {
    test('index.php sending JSON', () => {
        expect(languageFromUrl('https://x.com/api/index.php', 'application/json')).toBe('json');
        expect(run('https://x.com/api/index.php', 'application/json', fixture('code/data.json'))).toEqual({ language: 'json', format: true });
    });

    test('plain text from a script falls back to guessing', () => {
        for (const ext of ['php', 'phtml', 'asp', 'aspx', 'jsp', 'cgi', 'do', 'action']) {
            expect(languageFromUrl(`https://x.com/list.${ext}?a=1`, TEXT)).toBe('auto-detect');
        }
    });

    test('raw PHP source served as text is still found by its <?php start', () => {
        expect(run('https://x.com/view.php', TEXT, fixture('code/index.php'))).toEqual({ language: 'php', format: false });
    });

    test('an XML content type from a script is trusted', () => {
        expect(languageFromUrl('https://x.com/feed.aspx', 'application/rss+xml')).toBe('xml');
    });
});

describe('languageFromUrl keeps its other behaviour', () => {
    test.each([
        ['https://x.com/app.js', TEXT, 'js'],
        ['https://x.com/notes.txt', TEXT, 'txt'],
        ['https://x.com/data.csv', TEXT, 'csv'],
        ['https://x.com/data.tsv', TEXT, 'csv'],
        ['https://x.com/export', 'text/csv', 'csv'],
        ['https://x.com/a.c', TEXT, 'cpp'],
        ['https://x.com/raw', TEXT, 'auto-detect'],
        ['https://x.com/api/items', TEXT, 'json'],
        ['https://x.com/page', 'text/html', 'auto-detect'],
        ['data:application/json;base64,eyJhIjoxfQ==', '', 'json:base64'],
        ['data:text/plain,hello', '', 'text'],
    ])('%s (%s) -> %s', (url, contentType, expected) => {
        expect(languageFromUrl(url, contentType)).toBe(expected);
    });
});

describe('languageFromUrl: file names and extensions from the language table', () => {
    test.each([
        ['https://x.com/Dockerfile', 'dockerfile'],
        ['https://x.com/Dockerfile.dev', 'dockerfile'],
        ['https://x.com/app.dockerfile', 'dockerfile'],
        ['https://x.com/Containerfile', 'dockerfile'],
        ['https://x.com/etc/nginx.conf', 'nginx'],
        ['https://x.com/site.nginx', 'nginx'],
        ['https://x.com/.env', 'ini'],
        ['https://x.com/.env.local', 'ini'],
        ['https://x.com/.editorconfig', 'ini'],
        ['https://x.com/.npmrc', 'ini'],
        ['https://x.com/app.properties', 'ini'],
        ['https://x.com/setup.cfg', 'ini'],
        ['https://x.com/Cargo.lock', 'toml'],
        ['https://x.com/Pipfile', 'toml'],
        ['https://x.com/fix.diff', 'diff'],
        ['https://x.com/Rakefile', 'ruby'],
        ['https://x.com/Podfile', 'ruby'],
        ['https://x.com/Vagrantfile', 'ruby'],
        ['https://x.com/x.gemspec', 'ruby'],
        ['https://x.com/build.gradle', 'groovy'],
        ['https://x.com/Main.scala', 'scala'],
        ['https://x.com/main.dart', 'dart'],
        ['https://x.com/init.lua', 'lua'],
        ['https://x.com/x.pl', 'perl'],
        ['https://x.com/x.ps1', 'powershell'],
        ['https://x.com/x.R', 'r'],
        ['https://x.com/x.proto', 'protobuf'],
        ['https://x.com/CMakeLists.txt', 'cmake'],
        ['https://x.com/x.cmake', 'cmake'],
        ['https://x.com/x.crt', 'pem'],
        ['https://x.com/etc/hosts', 'hosts'],
        ['https://x.com/makefile', 'makefile'],
        ['https://x.com/GNUmakefile', 'makefile'],
        ['https://x.com/rules.mk', 'makefile'],
        ['https://x.com/.dockerignore', 'gitignore'],
        ['https://x.com/requirements.txt', 'requirements'],
        ['https://x.com/constraints.txt', 'requirements'],
        ['https://x.com/run.zsh', 'shell'],
        ['https://x.com/styles.less', 'less'],
        ['https://x.com/styles.scss', 'scss'],
        ['https://x.com/styles.sass', 'sass'],
        ['https://x.com/raw', 'auto-detect'],
        ['https://x.com/notes.txt', 'txt'],
    ])('%s -> %s', (url, expected) => {
        expect(languageFromUrl(url, TEXT)).toBe(expected);
    });

    test('content types from the table', () => {
        expect(languageFromUrl('https://x.com/raw', 'application/x-sh')).toBe('shell');
        expect(languageFromUrl('https://x.com/raw', 'text/x-diff')).toBe('diff');
        expect(languageFromUrl('data:text/x-shellscript,echo%20hi', '')).toBe('shell');
    });

    test('a server-named language beats a known file name (an API called /hosts sending JSON)', () => {
        expect(languageFromUrl('https://x.com/api/hosts', 'application/json')).toBe('json');
    });
});

describe('only HTML pages are left alone', () => {
    test('HTML source without an extension', () => {
        expect(run('https://x.com/raw', TEXT, '<!DOCTYPE html>\n<html><body>Hi</body></html>')).toBeNull();
    });

    test('data:text/plain falls back to plain text', () => {
        expect(run('data:text/plain,hello', '', 'hello world')).toEqual({ language: 'text', format: false });
    });

    test('a trusted hint for a formatted language still formats', () => {
        expect(run('https://x.com/styles.less', TEXT, '.a{color:red}')).toEqual({ language: 'less', format: true });
        expect(run('https://x.com/styles.scss', TEXT, '.a{color:red}')).toEqual({ language: 'scss', format: true });
        expect(run('https://x.com/styles.sass', TEXT, '.a\n  color: red')).toEqual({ language: 'sass', format: false });
    });
});

describe('a long document with a few stray keywords is not code', () => {
    test('10,000 lines of prose with SQL/JS/YAML-looking lines sprinkled in', () => {
        const prose = 'The quick brown fox jumps over the lazy dog and keeps running across the field.';
        const lines: string[] = [];
        for (let i = 0; i < 10000; i++) {
            if (i % 97 === 0) lines.push('const x = 1;');
            else if (i % 89 === 0) lines.push('SELECT name FROM people;');
            else if (i % 83 === 0) lines.push('key: value');
            else lines.push(prose);
        }
        expect(detectLanguage(lines.join('\n'), 'guess')).toBe('unknown');
    });
});
