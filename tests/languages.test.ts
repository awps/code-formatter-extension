import { EditorState } from '@codemirror/state';
import { ensureSyntaxTree } from '@codemirror/language';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
    LANGUAGES, LANGUAGE_IDS, canonicalLanguage, findLanguage, isFormattable, languageFromExtension,
    languageFromFilename, languageFromMimeType, languageLabel,
} from '../src/shared/languages';
import { HIGHLIGHTERS, getLanguageExtension, getLanguageLabel } from '../src/content/utils/languagePlugin';

const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', 'detection', name), 'utf8');

describe('language table', () => {
    test('every language has a highlighter, and every highlighter a language', () => {
        expect(Object.keys(HIGHLIGHTERS).sort()).toEqual([...LANGUAGE_IDS].sort());
    });

    test('ids are unique and no extension, alias or file name is claimed twice', () => {
        expect(new Set(LANGUAGE_IDS).size).toBe(LANGUAGE_IDS.length);
        const seen = new Map<string, string>();
        for (const language of LANGUAGES) {
            for (const key of [
                ...language.extensions.map(ext => `ext:${ext}`),
                ...(language.aliases ?? []).map(alias => `name:${alias}`),
                ...(language.filenames ?? []).filter((n): n is string => typeof n === 'string').map(n => `file:${n.toLowerCase()}`),
            ]) {
                expect([key, seen.get(key)]).toEqual([key, undefined]);
                seen.set(key, language.id);
            }
            if (language.aliases) {
                for (const alias of language.aliases) expect(LANGUAGE_IDS).not.toContain(alias);
            }
        }
    });

    test('extensions are lower case without a dot', () => {
        for (const language of LANGUAGES) {
            for (const ext of language.extensions) expect(ext).toMatch(/^[a-z0-9+-]+$/);
        }
    });

    test('only the JS, CSS and JSON families are formatted', () => {
        expect(LANGUAGES.filter(l => l.format).map(l => l.id).sort()).toEqual(['css', 'js', 'json', 'less', 'scss']);
        expect(isFormattable('javascript')).toBe(true);
        expect(isFormattable('shell')).toBe(false);
        expect(isFormattable('nope')).toBe(false);
    });

    test('lookups', () => {
        expect(languageFromExtension('JS')).toBe('js');
        expect(languageFromExtension('h')).toBe('cpp');
        expect(languageFromExtension('txt')).toBeNull();
        expect(languageFromExtension('csv')).toBe('csv');
        expect(languageFromExtension('tsv')).toBe('csv');
        expect(languageFromMimeType('text/csv; charset=utf-8')).toBe('csv');
        expect(languageFromMimeType('text/tab-separated-values')).toBe('csv');
        expect(languageFromFilename('Dockerfile')).toBe('dockerfile');
        expect(languageFromFilename('dockerfile')).toBe('dockerfile');
        expect(languageFromFilename('Dockerfile.prod')).toBe('dockerfile');
        expect(languageFromFilename('.env.production')).toBe('ini');
        expect(languageFromFilename('requirements-test.txt')).toBe('requirements');
        expect(languageFromFilename('requirements.in')).toBeNull();
        expect(languageFromFilename('notes.txt')).toBeNull();
        expect(languageFromFilename('')).toBeNull();
        expect(languageFromMimeType('application/json; charset=utf-8')).toBe('json');
        expect(languageFromMimeType('application/ld+json')).toBe('json');
        expect(languageFromMimeType('application/rss+xml')).toBe('xml');
        expect(languageFromMimeType('text/x-shellscript')).toBe('shell');
        expect(languageFromMimeType('text/plain')).toBe('text');
        expect(languageFromMimeType('text/html')).toBeNull();
        expect(languageFromMimeType('')).toBeNull();
        expect(canonicalLanguage('c')).toBe('cpp');
        expect(canonicalLanguage('bash')).toBe('shell');
        expect(canonicalLanguage('whatever')).toBe('whatever');
        expect(findLanguage('rb')?.id).toBe('ruby');
        expect(languageLabel('text')).toBe('Plain text');
        expect(getLanguageLabel('shell')).toBe('Shell');
        expect(getLanguageLabel('csv')).toBe('CSV');
    });
});

// A small sample per language: the highlighter must build and parse it
const SAMPLES: Record<string, string> = {
    json: '{"a": [1, 2, {"b": null}]}',
    js: 'const a = 1;\nfunction f(x) { return x * 2; }',
    css: '.a { color: red; }',
    less: '@c: red;\n.a { color: @c; .m(); }',
    scss: '$c: red;\n.a { color: $c; &:hover { color: blue; } }',
    sass: '$c: red\n.a\n  color: $c',
    ts: 'interface A { b: string }\nconst x: number = 1;',
    php: '<?php\necho "hi";',
    md: '# Title\n\n- item\n',
    xml: '<?xml version="1.0"?>\n<a b="c">d</a>',
    yaml: 'a: 1\nb:\n  - c',
    py: 'def f(x):\n    return x',
    sql: 'SELECT a FROM b WHERE c = 1;',
    go: 'package main\nfunc main() {}',
    cpp: '#include <stdio.h>\nint main() { return 0; }',
    rs: 'fn main() { let x = 1; }',
    java: 'class A { void b() {} }',
    cs: 'class A { void B() {} }',
    shell: '#!/bin/bash\nfor f in *.txt; do echo "$f"; done # loop',
    dockerfile: 'FROM node:22\nRUN npm ci\nCMD ["node", "app.js"]',
    nginx: 'server {\n  listen 80;\n  location / { proxy_pass http://app; }\n}',
    ini: '[section]\nkey = value\n; comment\nother: x',
    toml: '[package]\nname = "x"\nversion = "1.0"\n[[bin]]\npath = "a"',
    diff: 'diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-old\n+new',
    ruby: "source 'https://rubygems.org'\ngem 'rails', '~> 7.0'\ndef a; end",
    swift: 'import Foundation\nlet x: Int = 1\nfunc f() -> Int { return x }',
    kotlin: 'plugins { kotlin("jvm") }\nfun main() { val x = 1 }',
    scala: 'object A { def main(args: Array[String]): Unit = println("hi") }',
    dart: 'void main() { final x = 1; print(x); }',
    groovy: "plugins { id 'java' }\ndependencies { implementation 'a:b:1.0' }",
    lua: 'local x = 1\nfunction f() return x end',
    perl: 'my $x = 1;\nprint "$x\\n";',
    powershell: '$x = Get-ChildItem -Path C:\\\nWrite-Host $x',
    r: 'x <- c(1, 2, 3)\nprint(mean(x))',
    protobuf: 'syntax = "proto3";\nmessage A { string b = 1; }',
    cmake: 'cmake_minimum_required(VERSION 3.10)\nproject(x)\nadd_executable(x main.c)',
    pem: '-----BEGIN CERTIFICATE-----\nMIIBszCCAVmgAwIBAgIU\n-----END CERTIFICATE-----',
    csv: 'name,qty,price\n"Widget, large",3,9.99\nGadget,1,24.50',
    adblock: '[Adblock Plus 2.0]\n! Title: x\n||ads.example.com^$third-party\nexample.com##.ad',
    hosts: '# hosts\n127.0.0.1 localhost\n::1 ip6-localhost # v6',
    robots: 'User-agent: *\nDisallow: /private/\nSitemap: https://x.com/sitemap.xml',
    makefile: 'CC := gcc\n.PHONY: all\nall: main.o\n\t$(CC) -o $@ $^\n# comment',
    gitignore: '# deps\nnode_modules/\n!keep.log\n*.log',
    requirements: '-r base.txt\nrequests[socks]>=2.0,<3 ; python_version >= "3.8"  # http',
    text: 'Title: Example\nSee https://example.com or mail a@b.org.\nVersion 1.2.3 says "hello".',
};

describe('every highlighter builds and parses a sample', () => {
    test('there is a sample for every language', () => {
        expect(Object.keys(SAMPLES).sort()).toEqual([...LANGUAGE_IDS].sort());
    });

    test.each(LANGUAGE_IDS)('%s', (id) => {
        const extension = getLanguageExtension(id);
        expect(extension).not.toBeNull();
        const state = EditorState.create({ doc: SAMPLES[id], extensions: [extension!()] });
        const tree = ensureSyntaxTree(state, state.doc.length, 5000);
        expect(tree).not.toBeNull();
        // Something got a style
        let styled = 0;
        tree!.iterate({ enter: node => { if (!node.type.isTop) styled++; } });
        expect(styled).toBeGreaterThan(0);
    });

    test('building the same legacy highlighter twice reuses it', () => {
        expect(getLanguageExtension('shell')!()).toBe(getLanguageExtension('shell')!());
    });

    function nodeNames(id: string, doc: string): string[] {
        const state = EditorState.create({ doc, extensions: [getLanguageExtension(id)!()] });
        const names: string[] = [];
        ensureSyntaxTree(state, state.doc.length, 5000)!.iterate({ enter: node => { names.push(node.name); } });
        return names;
    }

    test('PEM: the text around the blocks of a CA bundle is a comment, not an error', () => {
        const names = nodeNames('pem', fixture('cacert.pem'));
        expect(names).toContain('comment');
        expect(names).toContain('tagName'); // -----BEGIN / -----END lines
        expect(names).not.toContain('invalid');
    });

    test('diff: blank context lines and trailing spaces are not errors', () => {
        const names = nodeNames('diff', fixture('diff.patch'));
        expect(names).toEqual(expect.arrayContaining(['inserted', 'deleted', 'meta']));
        expect(names).not.toContain('invalid');
    });
});
