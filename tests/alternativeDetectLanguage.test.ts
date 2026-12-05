import { alternativeDetectLanguage } from '../src/content/utils/languageDetection';

describe('alternativeDetectLanguage', () => {
    test('should detect PHP', () => {
        const code = '<?php echo "Hello"; function test() {}';
        expect(alternativeDetectLanguage(code)).toBe('php');
    });

    test('should detect JSON', () => {
        const code = '{"key": "value", "number": 123}';
        expect(alternativeDetectLanguage(code)).toBe('json');
    });

    test('should detect JavaScript (function keyword)', () => {
        const code = 'function calculate() { let x = 5; }';
        expect(alternativeDetectLanguage(code)).toBe('js');
    });

    test('should detect JavaScript (arrow function)', () => {
        const code = 'const add = (a, b) => { return a + b; };';
        expect(alternativeDetectLanguage(code)).toBe('js');
    });

    test('should detect JavaScript (console.log)', () => {
        const code = 'console.log("Debugging");';
        expect(alternativeDetectLanguage(code)).toBe('js');
    });

    test('should detect CSS', () => {
        const code = 'body { color: red; } .class { margin: 0; }';
        expect(alternativeDetectLanguage(code)).toBe('css');
    });

    test('should return unknown for plain text', () => {
        const code = 'This is just some plain text.';
        expect(alternativeDetectLanguage(code)).toBe('unknown');
    });

    test('should detect HTML (so it is left alone)', () => {
        const code = '<div><h1>Title</h1><p>Paragraph</p></div>';
        expect(alternativeDetectLanguage(code)).toBe('html');
    });

    test('should detect Markdown', () => {
        const code = '# Heading\n* List item';
        expect(alternativeDetectLanguage(code)).toBe('md');
    });

    test('should detect XML', () => {
        const code = '<note><to>Tove</to></note>';
        expect(alternativeDetectLanguage(code)).toBe('xml');
    });

    test('should detect LESS', () => {
        const code = '@width: 10px; .class { width: @width; }';
        expect(alternativeDetectLanguage(code)).toBe('less');
    });

    test('should return unknown for SASS/SCSS', () => {
        const code = '$font-stack: Helvetica; body { font: 100% $font-stack; }'; // SCSS syntax
        expect(alternativeDetectLanguage(code)).toBe('unknown');
    });

    test('should detect Python', () => {
        const code = 'def greet(name):\n  print(f"Hello, {name}!")';
        expect(alternativeDetectLanguage(code)).toBe('py');
    });

    test('should detect SQL', () => {
        const code = 'SELECT * FROM users WHERE id = 1;';
        expect(alternativeDetectLanguage(code)).toBe('sql');
    });

    test('should detect YAML', () => {
        const code = 'key:\n  subkey: value';
        expect(alternativeDetectLanguage(code)).toBe('yaml');
    });

    test('should detect Go', () => {
        const code = 'package main\nimport "fmt"\nfunc main() { fmt.Println("hello") }';
        expect(alternativeDetectLanguage(code)).toBe('go');
    });

    test('should detect Rust', () => {
        const code = 'fn main() { println!("Hello, world!"); }';
        expect(alternativeDetectLanguage(code)).toBe('rs');
    });

    test('should detect Java', () => {
        const code = 'public class HelloWorld { public static void main(String[] args) { System.out.println("Hello"); } }';
        expect(alternativeDetectLanguage(code)).toBe('java');
    });

    test('should detect C++', () => {
        const code = '#include <iostream>\nint main() { std::cout << "Hello"; return 0; }';
        expect(alternativeDetectLanguage(code)).toBe('cpp');
    });

    test('should detect C#', () => {
        const code = 'using System; class P { static void Main() { Console.WriteLine("Hello"); } }';
        expect(alternativeDetectLanguage(code)).toBe('cs');
    });

    test('should not mistake JavaScript with decorators/emails for Java', () => {
        const code = '// contact: dev@example.com\n@Component()\nexport class A { run() { return 1; } }';
        expect(alternativeDetectLanguage(code)).toBe('js');
    });
}); 
// Issue #17: ad blocker filter lists get their own "adblock" language
describe('adblock filter lists', () => {
    test('AdGuard list with scriptlets is detected as adblock, not JS', () => {
        const code = [
            '! Checksum: REbzeE+Ds4uJm7Mr1444CQ',
            '! Diff-Path: ../patches/21_optimized/21_optimized-s-1796436734-3600.patch',
            '! Title: AdGuard Other Annoyances filter (Optimized)',
            '! Version: 2.0.51.0',
            '! Expires: 10 days (update frequency)',
            'instagram.com##._aagw:empty',
            "tg24.sky.it#%#//scriptlet('prevent-addEventListener', 'scroll', 'handlePageScroll')",
            'example.com#%#!function(){window.foo=function(){};}();',
            'example.org#%#document.cookie = "a=b"; var x = 1;',
        ].join('\n');
        expect(alternativeDetectLanguage(code)).toBe('adblock');
    });

    test('AdGuard list is detected as adblock, not SQL', () => {
        const code = [
            '! Checksum: qOLsx9bLul+5X1anNkc8xA',
            '! Title: AdGuard Experimental filter (Optimized)',
            '! Description: Filter designed to test certain hazardous filtering rules.',
            '! TimeUpdated: 2026-10-12T16:06:29+00:00',
            '! Expires: 10 days (update frequency)',
            'developer.android.com,adssettings.google.com##sc-survey-survey-manager',
            '||chromewebstore.google.com/*/ChromeWebStoreConsumerFeUi/web-reports?',
        ].join('\n');
        expect(alternativeDetectLanguage(code)).toBe('adblock');
    });

    test('list starting with an [Adblock Plus 2.0] header', () => {
        const code = '﻿[Adblock Plus 2.0]\n! Title: EasyList\n! Last modified: 05 Dec 2026\n||ads.example.com^\n##.ad-banner { }\n';
        expect(alternativeDetectLanguage(code)).toBe('adblock');
    });

    test('list with only a title after plain comments', () => {
        const code = '!\n! My own rules\n! Title: Custom list\n||tracker.example^$third-party\nexample.com##div:has(> .var)\n';
        expect(alternativeDetectLanguage(code)).toBe('adblock');
    });

    test('real code that mentions "! Title:" deep inside is still detected', () => {
        const code = 'function render() {\n' + '  step();\n'.repeat(60) + '  // ! Title: not a header\n  return 1;\n}\n';
        expect(alternativeDetectLanguage(code)).toBe('js');
    });

    test('JSON array is still JSON', () => {
        expect(alternativeDetectLanguage('["Adblock Plus 2.0"]')).toBe('json');
    });
});
