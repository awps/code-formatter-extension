import { detectLanguage, isValidJson } from './languageDetection';
import { canonicalLanguage, isFormattable, isKnownLanguage } from '../../shared/languages';

export type ResolvedLanguage = { language: string; format: boolean };

/**
 * Decides what to show for a page, from the background's hint and the text.
 *
 * - Trusted: the hint is a language in src/shared/languages.ts (file name,
 *   extension or content type). Highlighted; formatted only for JS/CSS/JSON
 *   (+ LESS/SCSS). A .js file holding valid JSON becomes JSON.
 * - Strict: the URL has an extension we don't know (.txt, .log, ...).
 *   Only certain detections count (filter list, valid JSON, <?xml, <?php,
 *   shebang, hosts, robots.txt, diff, INI, PEM).
 * - Guess: no hint ("auto-detect"). Certain detections, then a line-based guess.
 *
 * Detected languages are highlighted, never reformatted, except JSON that parses.
 * Anything not detected is shown as "text" (Plain text).
 * Returns null only when the text is an HTML page: that is left to the browser.
 */
export function resolveLanguage(hint: string, code: string): ResolvedLanguage | null {
    // "text" comes from data:text/plain URLs: no real hint, so guess like "auto-detect"
    const noHint = !hint || hint === 'auto-detect' || hint === 'text';

    if (!noHint && isKnownLanguage(hint)) {
        let language = canonicalLanguage(hint);
        if (language === 'js' && isValidJson(code)) language = 'json';
        return { language, format: isFormattable(language) };
    }

    const language = detectLanguage(code, noHint ? 'guess' : 'strict');
    if (language === 'html') return null;
    if (!isKnownLanguage(language)) return { language: 'text', format: false };

    return { language: canonicalLanguage(language), format: language === 'json' && isValidJson(code) };
}
