import { Extension } from "@codemirror/state";
import { StreamLanguage, StreamParser } from "@codemirror/language";
import { javascript } from "@codemirror/lang-javascript";
import { css } from "@codemirror/lang-css";
import { json } from "@codemirror/lang-json";
import { php } from "@codemirror/lang-php";
import { markdown } from "@codemirror/lang-markdown";
import { xml } from "@codemirror/lang-xml";
import { less } from "@codemirror/lang-less";
import { sass } from "@codemirror/lang-sass";
import { python } from "@codemirror/lang-python";
import { sql } from "@codemirror/lang-sql";
import { yaml } from "@codemirror/lang-yaml";
import { go } from "@codemirror/lang-go";
import { rust } from "@codemirror/lang-rust";
import { java } from "@codemirror/lang-java";
import { cpp } from "@codemirror/lang-cpp";
import { csharp } from "@replit/codemirror-lang-csharp";
// Legacy modes: one import path per mode so only these get bundled
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { dockerFile } from "@codemirror/legacy-modes/mode/dockerfile";
import { nginx } from "@codemirror/legacy-modes/mode/nginx";
import { properties } from "@codemirror/legacy-modes/mode/properties";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { diff } from "@codemirror/legacy-modes/mode/diff";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { swift } from "@codemirror/legacy-modes/mode/swift";
import { kotlin, scala, dart } from "@codemirror/legacy-modes/mode/clike";
import { groovy } from "@codemirror/legacy-modes/mode/groovy";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { perl } from "@codemirror/legacy-modes/mode/perl";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { r } from "@codemirror/legacy-modes/mode/r";
import { protobuf } from "@codemirror/legacy-modes/mode/protobuf";
import { cmake } from "@codemirror/legacy-modes/mode/cmake";
import { asciiArmor } from "@codemirror/legacy-modes/mode/asciiarmor";
import { adblock } from "./adblockLanguage";
import { hosts } from "./hostsLanguage";
import { robots } from "./robotsLanguage";
import { makefile } from "./makefileLanguage";
import { gitignore } from "./gitignoreLanguage";
import { requirements } from "./requirementsLanguage";
import { plainText } from "./plainTextLanguage";
import { LANGUAGES, canonicalLanguage as canonicalId, languageLabel } from "../../shared/languages";

/**
 * A legacy CodeMirror 5 mode as a CodeMirror 6 extension (built once, on first use).
 * The modes are typed against @codemirror/streamparser, whose StringStream is a
 * separate (but identical) declaration from @codemirror/language's: hence the cast.
 *
 * `errorStyle` replaces the mode's "error" token where that marks harmless text
 * (diff: whitespace-only context lines; asciiarmor: the text around the blocks).
 */
function legacy(mode: object, errorStyle?: string | null): () => Extension {
    let parser = mode as StreamParser<unknown>;
    if (errorStyle !== undefined) {
        const token = parser.token;
        parser = {
            ...parser,
            token: (stream, state) => {
                const style = token.call(parser, stream, state);
                if (!style || !/(^|\s)error(\s|$)/.test(style)) return style;
                const rest = style.replace(/(^|\s)error(?=\s|$)/g, '').trim();
                return rest || errorStyle;
            },
        };
    }
    let language: StreamLanguage<unknown> | null = null;
    return () => (language ??= StreamLanguage.define(parser));
}

/**
 * Highlighter for every language id in src/shared/languages.ts (a test checks
 * that both lists match).
 */
export const HIGHLIGHTERS: Record<string, () => Extension> = {
    json: json,
    js: javascript,
    css: css,
    less: less,
    scss: sass,
    sass: () => sass({ indented: true }),
    ts: () => javascript({ typescript: true }),
    php: php,
    md: markdown,
    xml: xml,
    yaml: yaml,
    py: python,
    sql: sql,
    go: go,
    cpp: cpp,
    rs: rust,
    java: java,
    cs: csharp,
    shell: legacy(shell),
    dockerfile: legacy(dockerFile),
    nginx: legacy(nginx),
    ini: legacy(properties),
    toml: legacy(toml),
    diff: legacy(diff, null),
    ruby: legacy(ruby),
    swift: legacy(swift),
    kotlin: legacy(kotlin),
    scala: legacy(scala),
    dart: legacy(dart),
    groovy: legacy(groovy),
    lua: legacy(lua),
    perl: legacy(perl),
    powershell: legacy(powerShell),
    r: legacy(r),
    protobuf: legacy(protobuf),
    cmake: legacy(cmake),
    pem: legacy(asciiArmor, 'comment'),
    // Normally a table; this is the fallback when the rows don't line up
    csv: plainText,
    adblock: adblock,
    hosts: hosts,
    robots: robots,
    makefile: makefile,
    gitignore: gitignore,
    requirements: requirements,
    text: plainText,
};

/** The id a language is known by ("c" -> "cpp", "javascript" -> "js"). */
export function canonicalLanguage(lang: string): string {
    return canonicalId(lang);
}

/**
 * Maps a language id or alias to a CodeMirror language extension function.
 * Returns null if the language is not supported.
 */
export function getLanguageExtension(lang: string): (() => Extension) | null {
    const id = canonicalId(lang);
    return Object.prototype.hasOwnProperty.call(HIGHLIGHTERS, id) ? HIGHLIGHTERS[id] : null;
}

/**
 * Every language id and alias that getLanguageExtension accepts.
 */
export const supportedLanguages: string[] = LANGUAGES.flatMap(language => [language.id, ...(language.aliases ?? [])]);

/**
 * Human-readable name for a language id ("js" -> "JavaScript").
 */
export function getLanguageLabel(lang: string): string {
    return languageLabel(lang);
}
