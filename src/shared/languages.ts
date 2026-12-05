/**
 * The one table of languages the extension knows.
 *
 * Pure data plus lookups: the background service worker imports it, so it must
 * never import CodeMirror. The content side maps each id to a highlighter in
 * `src/content/utils/languagePlugin.ts` (a test checks both lists match).
 *
 * Adding a language = one entry here + one highlighter line there.
 */
export interface LanguageDef {
    /** The id used everywhere (language hint, highlighter key, detection result). */
    id: string;
    /** Shown in the toolbar and status bar. */
    label: string;
    /** File extensions, lower case, without the dot. */
    extensions: string[];
    /** Whole file names (compared case-insensitively) or patterns tested on the file name. */
    filenames?: (string | RegExp)[];
    /** Content types (without parameters) that mean this language. */
    mimeTypes?: RegExp[];
    /** True when the text is rewritten by the beautifier (only JS, CSS and JSON families). */
    format?: boolean;
    /** Other names that mean this language ("javascript" -> "js", "c" -> "cpp"). */
    aliases?: string[];
}

export const LANGUAGES: LanguageDef[] = [
    // Formatted when the URL or content type says so
    {
        id: 'json', label: 'JSON', format: true,
        extensions: ['json', 'jsonld', 'geojson'],
        mimeTypes: [/^(application|text)\/json$/i, /^application\/[\w.-]+\+json$/i],
    },
    {
        id: 'js', label: 'JavaScript', format: true,
        extensions: ['js', 'mjs', 'cjs', 'jsx'],
        aliases: ['javascript', 'mjs', 'cjs', 'jsx'],
        mimeTypes: [/^(application|text)\/(x-)?javascript$/i, /^(application|text)\/(x-)?ecmascript$/i, /^text\/jscript$/i],
    },
    { id: 'css', label: 'CSS', format: true, extensions: ['css'], mimeTypes: [/^text\/css$/i] },
    // js-beautify's CSS formatter understands LESS and SCSS
    { id: 'less', label: 'LESS', format: true, extensions: ['less'] },
    { id: 'scss', label: 'SCSS', format: true, extensions: ['scss'] },

    // Highlighted only
    { id: 'sass', label: 'Sass', extensions: ['sass'] },
    {
        id: 'ts', label: 'TypeScript',
        extensions: ['ts', 'tsx', 'mts', 'cts'],
        aliases: ['typescript', 'tsx'],
        mimeTypes: [/^(text|application)\/(x-)?typescript$/i],
    },
    {
        id: 'php', label: 'PHP', extensions: ['php', 'phtml'],
        mimeTypes: [/^(application|text)\/x-php$/i, /^application\/x-httpd-php$/i, /^text\/php$/i],
    },
    {
        id: 'md', label: 'Markdown', extensions: ['md', 'markdown'], aliases: ['markdown'],
        mimeTypes: [/^text\/(x-)?markdown$/i],
    },
    {
        id: 'xml', label: 'XML', extensions: ['xml', 'xsl', 'xslt', 'xsd', 'rss', 'atom'],
        mimeTypes: [/^(application|text)\/xml$/i, /^application\/[\w.-]+\+xml$/i, /^text\/xml-external-parsed-entity$/i],
    },
    {
        id: 'yaml', label: 'YAML', extensions: ['yaml', 'yml'], aliases: ['yml'],
        mimeTypes: [/^(text|application)\/(x-)?yaml$/i],
    },
    {
        id: 'py', label: 'Python', extensions: ['py', 'pyw', 'pyi'], aliases: ['python'],
        mimeTypes: [/^(text|application)\/x-python$/i],
    },
    {
        id: 'sql', label: 'SQL', extensions: ['sql'],
        mimeTypes: [/^(application|text)\/(x-)?sql$/i],
    },
    { id: 'go', label: 'Go', extensions: ['go'] },
    {
        // C has no highlighter of its own: the C++ one covers it
        id: 'cpp', label: 'C++', extensions: ['cpp', 'cxx', 'cc', 'c', 'h', 'hpp', 'hxx', 'hh'],
        aliases: ['c', 'h', 'hpp', 'cxx', 'cc'],
    },
    { id: 'rs', label: 'Rust', extensions: ['rs'], aliases: ['rust'] },
    { id: 'java', label: 'Java', extensions: ['java'] },
    { id: 'cs', label: 'C#', extensions: ['cs'], aliases: ['csharp'] },
    {
        id: 'shell', label: 'Shell', extensions: ['sh', 'bash', 'zsh', 'ksh'],
        aliases: ['sh', 'bash', 'zsh'],
        filenames: ['.bashrc', '.bash_profile', '.zshrc', '.profile'],
        mimeTypes: [/^application\/x-(sh|shellscript)$/i, /^text\/x-(sh|shellscript)$/i],
    },
    {
        id: 'dockerfile', label: 'Dockerfile', extensions: ['dockerfile'],
        filenames: [/^Dockerfile(\..+)?$/i, /^Containerfile(\..+)?$/i],
    },
    { id: 'nginx', label: 'nginx', extensions: ['nginx'], filenames: ['nginx.conf'] },
    {
        id: 'ini', label: 'INI', extensions: ['ini', 'cfg', 'properties', 'editorconfig'],
        aliases: ['properties'],
        filenames: [/^\.env(\..+)?$/i, '.editorconfig', '.npmrc'],
    },
    {
        id: 'toml', label: 'TOML', extensions: ['toml'], filenames: ['Cargo.lock', 'Pipfile'],
        mimeTypes: [/^application\/toml$/i],
    },
    {
        id: 'diff', label: 'Diff', extensions: ['diff', 'patch'],
        mimeTypes: [/^text\/x-(diff|patch)$/i],
    },
    {
        id: 'ruby', label: 'Ruby', extensions: ['rb', 'gemspec', 'rake'], aliases: ['rb'],
        filenames: ['Gemfile', 'Rakefile', 'Podfile', 'Vagrantfile'],
        mimeTypes: [/^(text|application)\/x-ruby$/i],
    },
    { id: 'swift', label: 'Swift', extensions: ['swift'] },
    { id: 'kotlin', label: 'Kotlin', extensions: ['kt', 'kts'] },
    { id: 'scala', label: 'Scala', extensions: ['scala'] },
    { id: 'dart', label: 'Dart', extensions: ['dart'] },
    { id: 'groovy', label: 'Groovy', extensions: ['groovy', 'gradle'], filenames: ['Jenkinsfile'] },
    { id: 'lua', label: 'Lua', extensions: ['lua'] },
    { id: 'perl', label: 'Perl', extensions: ['pl', 'pm'] },
    { id: 'powershell', label: 'PowerShell', extensions: ['ps1', 'psm1', 'psd1'] },
    { id: 'r', label: 'R', extensions: ['r'] },
    { id: 'protobuf', label: 'Protobuf', extensions: ['proto'] },
    { id: 'cmake', label: 'CMake', extensions: ['cmake'], filenames: ['CMakeLists.txt'] },
    { id: 'pem', label: 'PEM', extensions: ['pem', 'crt', 'cer', 'key', 'asc'] },
    // Shown as a table (src/content/components/csvTable.ts) when the rows line up;
    // otherwise as plain text. Only by extension / content type, never sniffed.
    {
        id: 'csv', label: 'CSV', extensions: ['csv', 'tsv', 'tab'],
        mimeTypes: [/^text\/csv$/i, /^text\/tab-separated-values$/i, /^application\/csv$/i],
    },

    // Small line-based highlighters of our own
    { id: 'adblock', label: 'Adblock filter', extensions: [] },
    { id: 'hosts', label: 'Hosts', extensions: [], filenames: ['hosts'] },
    { id: 'robots', label: 'robots.txt', extensions: [], filenames: ['robots.txt'] },
    {
        id: 'makefile', label: 'Makefile', extensions: ['mk', 'mak'],
        filenames: ['Makefile', 'GNUmakefile'],
    },
    {
        id: 'gitignore', label: 'Ignore file', extensions: ['gitignore', 'dockerignore', 'npmignore'],
        filenames: ['.gitignore', '.dockerignore', '.npmignore'],
    },
    {
        id: 'requirements', label: 'pip requirements', extensions: [],
        filenames: [/^requirements.*\.txt$/i, 'constraints.txt'],
    },
    // The fallback for any other text. text/plain is matched so data:text/plain
    // URLs say "text"; callers treat that as "no real hint" (guess, then text).
    { id: 'text', label: 'Plain text', extensions: [], mimeTypes: [/^text\/plain$/i] },
];

const byId = new Map<string, LanguageDef>();
const byExtension = new Map<string, string>();
const byFilename = new Map<string, string>();
const filenamePatterns: [RegExp, string][] = [];

for (const language of LANGUAGES) {
    byId.set(language.id, language);
    for (const alias of language.aliases ?? []) byId.set(alias, language);
    for (const ext of language.extensions) byExtension.set(ext, language.id);
    for (const name of language.filenames ?? []) {
        if (typeof name === 'string') byFilename.set(name.toLowerCase(), language.id);
        else filenamePatterns.push([name, language.id]);
    }
}

/** Every language id, in table order. */
export const LANGUAGE_IDS: string[] = LANGUAGES.map(language => language.id);

/** The entry for an id or alias, or null. */
export function findLanguage(idOrAlias: string): LanguageDef | null {
    return byId.get(idOrAlias) ?? null;
}

/** The id a language is known by ("c" -> "cpp", "javascript" -> "js"); unknown names come back as given. */
export function canonicalLanguage(idOrAlias: string): string {
    return byId.get(idOrAlias)?.id ?? idOrAlias;
}

/** True for an id or alias in the table. */
export function isKnownLanguage(idOrAlias: string): boolean {
    return byId.has(idOrAlias);
}

/** Human-readable name ("js" -> "JavaScript"); unknown ids are upper-cased. */
export function languageLabel(idOrAlias: string): string {
    return byId.get(idOrAlias)?.label ?? idOrAlias.toUpperCase();
}

/** True when the beautifier rewrites this language. */
export function isFormattable(idOrAlias: string): boolean {
    return byId.get(idOrAlias)?.format === true;
}

/** Language for a file extension (without the dot), or null. */
export function languageFromExtension(extension: string): string | null {
    return byExtension.get(extension.toLowerCase()) ?? null;
}

/** Language for a whole file name ("Dockerfile", "robots.txt", ".env.local"), or null. */
export function languageFromFilename(filename: string): string | null {
    if (!filename) return null;
    const exact = byFilename.get(filename.toLowerCase());
    if (exact) return exact;
    for (const [pattern, id] of filenamePatterns) {
        if (pattern.test(filename)) return id;
    }
    return null;
}

/** Language for a content type ("text/css; charset=utf-8" -> "css"), or null. */
export function languageFromMimeType(contentType: string): string | null {
    const mime = contentType.split(';')[0].trim();
    if (!mime) return null;
    for (const language of LANGUAGES) {
        if (language.mimeTypes?.some(pattern => pattern.test(mime))) return language.id;
    }
    return null;
}
