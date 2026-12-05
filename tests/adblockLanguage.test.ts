import { EditorState } from '@codemirror/state';
import { ensureSyntaxTree } from '@codemirror/language';
import { adblock, tokenizeAdblockLine } from '../src/content/utils/adblockLanguage';

type Seg = [string, string | null];

function segs(line: string): Seg[] {
    return tokenizeAdblockLine(line).map(s => [s.text, s.style] as Seg);
}

function expectLine(line: string, expected: Seg[]): void {
    const result = tokenizeAdblockLine(line);
    expect(result.map(s => s.text).join('')).toBe(line);
    expect(segs(line)).toEqual(expected);
}

describe('tokenizeAdblockLine', () => {
    test('empty line has no segments', () => {
        expect(tokenizeAdblockLine('')).toEqual([]);
    });

    test('metadata comment', () => {
        expectLine('! Title: AdGuard Base filter', [
            ['! ', 'comment'], ['Title:', 'meta'], [' AdGuard Base filter', 'comment'],
        ]);
    });

    test('plain comments', () => {
        expectLine('! just a comment', [['! just a comment', 'comment']]);
        expectLine('# hosts style comment', [['# hosts style comment', 'comment']]);
        expectLine('#', [['#', 'comment']]);
        expectLine('!+ NOT_OPTIMIZED', [['!+ NOT_OPTIMIZED', 'comment']]);
    });

    test('header', () => {
        expectLine('[Adblock Plus 2.0]', [['[Adblock Plus 2.0]', 'meta']]);
        expectLine('﻿[Adblock Plus 2.0]', [['﻿[Adblock Plus 2.0]', 'meta']]);
    });

    test('exception network rule', () => {
        expectLine('@@||example.com^$document', [
            ['@@', 'keyword'], ['||', 'operator'], ['example.com', 'variable'], ['^', 'operator'],
            ['$', 'operator'], ['document', 'attribute'],
        ]);
    });

    test('network rule with several options', () => {
        expectLine('||ads.example.com^$third-party,script,domain=a.com|~b.com', [
            ['||', 'operator'], ['ads.example.com', 'variable'], ['^', 'operator'],
            ['$', 'operator'], ['third-party', 'attribute'], [',', 'operator'], ['script', 'attribute'],
            [',', 'operator'], ['domain', 'attribute'], ['=', 'operator'],
            ['a.com', 'string'], ['|', 'operator'], ['~', 'operator'], ['b.com', 'string'],
        ]);
    });

    test('element hiding with a domain list', () => {
        expectLine('example.com,~sub.example.com##.ad-banner', [
            ['example.com', 'def'], [',', 'operator'], ['~', 'operator'], ['sub.example.com', 'def'],
            ['##', 'keyword'], ['.ad-banner', 'string'],
        ]);
    });

    test('generic element hiding', () => {
        expectLine('##.generic-ad', [['##', 'keyword'], ['.generic-ad', 'string']]);
        expectLine('#@#.ad', [['#@#', 'keyword'], ['.ad', 'string']]);
    });

    test('element hiding exception', () => {
        expectLine('example.com#@#.ad', [['example.com', 'def'], ['#@#', 'keyword'], ['.ad', 'string']]);
    });

    test('extended CSS injection', () => {
        expectLine('example.com#$?#div:has(> a) { display: none !important; }', [
            ['example.com', 'def'], ['#$?#', 'keyword'], ['div:has(> a) { display: none !important; }', 'string'],
        ]);
    });

    test('scriptlet and JS injection', () => {
        expectLine("example.com#%#//scriptlet('abort', 'x')", [
            ['example.com', 'def'], ['#%#', 'keyword'], ["//scriptlet('abort', 'x')", 'string-2'],
        ]);
        expectLine('example.com##+js(aopr, foo)', [
            ['example.com', 'def'], ['##', 'keyword'], ['+js(aopr, foo)', 'string-2'],
        ]);
    });

    test('AdGuard modifier block before a cosmetic rule', () => {
        expectLine('[$path=/search]yandex.ru##.ad', [
            ['[$path=/search]', 'meta'], ['yandex.ru', 'def'], ['##', 'keyword'], ['.ad', 'string'],
        ]);
    });

    test('regex rule with options', () => {
        expectLine('/banner\\d+/$image', [['/banner\\d+/', 'regexp'], ['$', 'operator'], ['image', 'attribute']]);
        expectLine('/foo$/$image', [['/foo$/', 'regexp'], ['$', 'operator'], ['image', 'attribute']]);
        expectLine('@@/ad[0-9]/', [['@@', 'keyword'], ['/ad[0-9]/', 'regexp']]);
    });

    test('paths starting with "/" are plain patterns unless they are clearly a regex', () => {
        expectLine('/videojs8/nuevo.min.js', [['/videojs8/nuevo.min.js', 'variable']]);
        // Ambiguous: no regex-only characters, so coloured as a path
        expectLine('/ads/banner/', [['/ads/banner/', 'variable']]);
        expectLine('/wp-content/plugins/snow-3d/*', [['/wp-content/plugins/snow-3d/', 'variable'], ['*', 'operator']]);
    });

    test('wildcards in a network rule', () => {
        expectLine('||chromewebstore.google.com/*/web-reports?', [
            ['||', 'operator'], ['chromewebstore.google.com/', 'variable'], ['*', 'operator'], ['/web-reports?', 'variable'],
        ]);
    });

    test('"$" that does not start options stays in the pattern', () => {
        expectLine('price is $5', [['price is $5', 'variable']]);
        expectLine('price is $five dollars', [['price is $five dollars', 'variable']]);
    });

    test('options whose value contains "$"', () => {
        expectLine('||x.com$replace=/a$/b/', [
            ['||', 'operator'], ['x.com', 'variable'], ['$', 'operator'],
            ['replace', 'attribute'], ['=', 'operator'], ['/a$/b/', 'string'],
        ]);
    });

    test('rule made only of options', () => {
        expectLine('$cookie=articlesRead,domain=a.com|b.com', [
            ['$', 'operator'], ['cookie', 'attribute'], ['=', 'operator'], ['articlesRead', 'string'],
            [',', 'operator'], ['domain', 'attribute'], ['=', 'operator'],
            ['a.com', 'string'], ['|', 'operator'], ['b.com', 'string'],
        ]);
    });
});

// Lines copied from real AdGuard lists (Experimental, Other Annoyances)
const REAL_LINES = [
    "! Checksum: qOLsx9bLul+5X1anNkc8xA",
    "! Diff-Path: ../patches/5_optimized/5_optimized-s-1791821395-3600.patch",
    "! Title: AdGuard Experimental filter (Optimized)",
    "! Description: Filter designed to test certain hazardous filtering rules before they are added to the basic filters.",
    "! Version: 2.0.2.5",
    "! TimeUpdated: 2026-10-12T16:06:29+00:00",
    "! Expires: 10 days (update frequency)",
    "www.youtube.com#$##contents ytd-rich-grid-row:has(> div[id=\"contents\"] > ytd-rich-item-renderer[style=\"display: none !important;\"]) > #contents:first-child { max-width: unset !important; }",
    "www.youtube.com#$##contents ytd-rich-grid-row:has(> div[id=\"contents\"] > ytd-rich-item-renderer[style=\"display: none !important;\"]) ytd-rich-grid-media { max-width: unset !important; }",
    "www.youtube.com#$##contents ytd-rich-grid-row:has(> div[id=\"contents\"] > ytd-rich-item-renderer[style=\"display: none !important;\"]) { --ytd-rich-grid-items-per-row: 1 !important; }",
    "developer.android.com,adssettings.google.com##sc-survey-survey-manager",
    "||chromewebstore.google.com/*/ChromeWebStoreConsumerFeUi/web-reports?",
    "mail.yandex.ru#?#.modal:has(> div[data-lego] div[class^=\"mail-SubscriptionsPopup\"])",
    "/videojs8/nuevo.min.js",
    "/videojs/plugins/vastpro.js",
    "imdb.com#?#div[data-testid=\"promptable\"]:has(.ipc-rating-display-with-poster__image)",
    "imdb.com#$?#body:has(div[data-testid=\"promptable\"] .ipc-rating-display-with-poster__image) { overflow: auto !important; }",
    "!+ NOT_OPTIMIZED",
    "adguard.info,adguard.com,adguard.app##.hello_from_adguard_experimental",
    "!+ NOT_PLATFORM(windows, mac, android, cli, ios, ext_ublock) NOT_OPTIMIZED",
    "adguard.info,adguard.com,adguard.app##.hello_from_adguard_ext",
    "!#######################################################",
    "!######### The list of dangerous rules #################",
    "!################## For advertisement ##################",
    "!################## For tracking ##################",
    "||uim.tifbs.net/js/2048.js",
    "! Checksum: REbzeE+Ds4uJm7Mr1444CQ",
    "! Diff-Path: ../patches/21_optimized/21_optimized-s-1796436734-3600.patch",
    "! Title: AdGuard Other Annoyances filter (Optimized)",
    "tg24.sky.it#%#//scriptlet('prevent-addEventListener', 'scroll', 'handlePageScroll')",
    "tg24.sky.it#%#//scriptlet('prevent-constructor', 'IntersectionObserver', 'getStickyThreshold')",
    "bzpp.co.kr#%#//scriptlet('remove-cookie', 'joinPopupCount')",
    "muyinteresante.okdiario.com#%#(()=>{const t={construct:(t,e,n)=>{const r=e[0],o=r?.toString(),c=o?.includes(\"if(null==e?void 0:e.length)\");return c&&(e[0]=()=>{}),Reflect.construct(t,e,n)}};window.IntersectionObserver=new Proxy(window.IntersectionObserver,t)})();",
    "calciomercato.com#%#(()=>{const t={construct:(t,e,n)=>{const r=e[0],o=r?.toString(),c=o?.includes(\"vidFloating\");return c&&(e[0]=()=>{}),Reflect.construct(t,e,n)}};window.IntersectionObserver=new Proxy(window.IntersectionObserver,t)})();",
    "sklep-presto.pl,digitalo.pl,morele.net#%#(function(){if(!document.cookie.includes(\"zip_and_city=\")){var a=encodeURIComponent('{\"zip\":\"\",\"city\":\"\"}');document.cookie=\"zip_and_city=\"+a+\"; path=/;\"}})();",
    "oricon.co.jp#$##sticky > div.sticky-right-column1:has(> div.stickyfill > div[style^=\"margin-bottom:\"] > div[id^=\"div-gpt-ad\"]) { min-height: 0 !important; }",
    "huavod.cc,huavod.top,huavod.net,huavod.com,huaren.live#$#.switch-box a[target=\"_blank\"] > img { position: absolute !important; left: -9999px !important; }",
    "forbes.com#$##forbes-dv { display: none !important; }",
    "instagram.com#$?#div[class]:has(> div[class]:first-child > a[href=\"/explore/people/\"]) { position: absolute !important; left: -3000px !important; }",
    "chejiahao.autohome.com.cn#$?##parent-container + div > div[class^=\"style_video_player_container\"] { remove: true; }",
    "vogue.es#$?#.body__inner-container > figure.cne-video-embed { remove: true; }",
    "instagram.com#?#div[style*=\"opacity\"] > div > div[class]:has(> div[class] > div[style] > div[style] > div[aria-labelledby] > div[class]:last-child > button)",
    "mashable.com#?##article > div.w-full:has(> div > strong:contains(You May Also Like))",
    "winfuture.de#?#.content_wrap #news_content > span + b:contains(?)",
    "!######### Annoying elements (not ads)",
    "instagram.com##._aagw:empty",
    "onedio.com##article > div:has(> div.my-4 > section > nav[aria-label=\"İlgili yayın akışı bağlantıları\"])",
    "yandex.com.tr#@#.DistributionPopup",
    "speedof.me#@#.api-ad-footer",
    "||front.dreamstime.com/new/process-assets/components/Popup/PopupSignup/PopupSignup.css$domain=dreamstime.com",
    "||front.dreamstime.com/new/process-assets/components/Popup/Popup.js$domain=dreamstime.com",
    "||bing.com/cmc/fetch?q=$xmlhttprequest",
    "||catbox.moe/resources/pic.js",
    "||1lib.*/components/z-promotion.js",
    "||1lib.*/components/z-recommended-search.js",
    "@@||googletagmanager.com/gtm.js?id=GTM-WMQ82P6$domain=excite.co.jp,badfilter",
    "/bugsnag.min.js$domain=adblock-tester.com",
    "/wp-content/plugins/snow-3d/*",
    "/wp-content/plugins/sociallocker-",
    "$cookie=articlesLimitDepth,domain=xda-developers.com|androidpolice.com|movieweb.com|makeuseof.com|screenrant.com|thegamer.com|cbr.com|gamerant.com|howtogeek.com|collider.com",
    "$cookie=articlesRead,domain=xda-developers.com|androidpolice.com|movieweb.com|makeuseof.com|screenrant.com|thegamer.com|cbr.com|gamerant.com|howtogeek.com|collider.com",
    "[$domain=/rezka/]##.b-wrapper:has(> div.vk-group)",
    "[$domain=/rezka/]##.b-content__columns > div[id]:has(> div.vk-group)",
    "[$path=/\\/sites/]forbes.com#%#//scriptlet('prevent-element-src-loading', 'script', 'cds.elements.video/a/player.hls')",
    "||player.octivid.com/*/video?*&autoplay=$removeparam=autoplay,domain=kooora.com",
    "||player.cnevids.com/*/video$script,removeparam=autoplay,domain=vanityfair.com|teenvogue.com|allure.com",
    "/(mybook-new|sign-book2)\\.(jpg|png)/$domain=zhangxinxu.com",
];

describe('tokenizeAdblockLine on real lists', () => {
    test('covers every line exactly and never throws', () => {
        for (const line of REAL_LINES) {
            const result = tokenizeAdblockLine(line);
            expect(result.map(s => s.text).join('')).toBe(line);
            expect(result.every(s => s.text.length > 0)).toBe(true);
        }
    });

    test('real lines get the expected kind of highlighting', () => {
        const styleOf = (line: string) => tokenizeAdblockLine(line).map(s => s.style);
        expect(styleOf(REAL_LINES[0])).toEqual(['comment', 'meta', 'comment']);
        expect(styleOf("tg24.sky.it#%#//scriptlet('prevent-addEventListener', 'scroll', 'handlePageScroll')"))
            .toEqual(['def', 'keyword', 'string-2']);
        expect(styleOf('@@||googletagmanager.com/gtm.js?id=GTM-WMQ82P6$domain=excite.co.jp,badfilter'))
            .toEqual(['keyword', 'operator', 'variable', 'operator', 'attribute', 'operator', 'string', 'operator', 'attribute']);
        expect(styleOf('/(mybook-new|sign-book2)\\.(jpg|png)/$domain=zhangxinxu.com'))
            .toEqual(['regexp', 'operator', 'attribute', 'operator', 'string']);
    });

    test('survives arbitrary and very long input', () => {
        const alphabet = ['#', '@', '$', '?', '%', '/', '|', '^', '*', ',', '~', '=', '\\', '[', ']', '!', ' ', 'a', '.', '+js('];
        let seed = 42;
        const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
        for (let n = 0; n < 2000; n++) {
            let line = '';
            const length = Math.floor(random() * 40);
            for (let i = 0; i < length; i++) line += alphabet[Math.floor(random() * alphabet.length)];
            expect(tokenizeAdblockLine(line).map(s => s.text).join('')).toBe(line);
        }

        const long = ['/a$'.repeat(30000), '||x^'.repeat(30000), 'a.com,'.repeat(20000) + '##.x', '$a,'.repeat(30000) + 'b'];
        const start = Date.now();
        for (const line of long) {
            expect(tokenizeAdblockLine(line).map(s => s.text).join('')).toBe(line);
        }
        expect(Date.now() - start).toBeLessThan(2000);
    });
});

describe('adblock CodeMirror language', () => {
    function nodes(doc: string): Array<{ name: string; text: string }> {
        const state = EditorState.create({ doc, extensions: [adblock()] });
        const tree = ensureSyntaxTree(state, state.doc.length, 5000);
        expect(tree).not.toBeNull();
        const found: Array<{ name: string; text: string }> = [];
        tree!.iterate({
            enter: node => {
                if (node.type.isTop) return;
                found.push({ name: node.name, text: state.sliceDoc(node.from, node.to) });
            },
        });
        return found;
    }

    test('parses a document, blank lines included', () => {
        const doc = [
            '[Adblock Plus 2.0]',
            '! Title: Test list',
            '',
            '',
            'example.com##.ad',
            '',
            "example.com#%#//scriptlet('abort', 'x')",
            '@@||example.com^$document',
            '/banner\\d+/$image',
        ].join('\n');
        const found = nodes(doc);
        expect(found.length).toBeGreaterThan(0);

        const has = (name: string, text: string) => found.some(n => n.name === name && n.text === text);
        expect(has('meta', '[Adblock Plus 2.0]')).toBe(true);
        expect(has('meta', 'Title:')).toBe(true);
        expect(has('comment', ' Test list')).toBe(true);
        expect(has('variableName.definition', 'example.com')).toBe(true);
        expect(has('keyword', '##')).toBe(true);
        expect(has('string', '.ad')).toBe(true);
        expect(has('string.special', "//scriptlet('abort', 'x')")).toBe(true);
        expect(has('keyword', '@@')).toBe(true);
        expect(has('variableName', 'example.com')).toBe(true);
        expect(has('attributeName', 'document')).toBe(true);
        expect(has('regexp', '/banner\\d+/')).toBe(true);
    });

    test('parses every real line', () => {
        const found = nodes(REAL_LINES.join('\n\n'));
        expect(found.length).toBeGreaterThan(REAL_LINES.length);
    });
});
