import { languageFromExtension, languageFromFilename } from '../../shared/languages';
import { detectLanguageFromMimeType, mightBeJsonFromUrl } from './mimeTypeDetection';

// Server-side scripts: the extension says nothing about what they output
// (serverlist.php may send JSON, plain text or a filter list)
const DYNAMIC_EXTENSIONS = new Set(['php', 'phtml', 'asp', 'aspx', 'jsp', 'cgi', 'do', 'action']);

/**
 * The language hint handed to the content script:
 * - a language id from the table in src/shared/languages.ts, found by file name
 *   ("Dockerfile", "robots.txt"), then extension, then the real content type: trusted
 * - the raw extension when the table doesn't know it ("txt", "log", ...): strict detection
 * - "auto-detect" when nothing is known: content guessing
 * data: URLs get a ":base64" suffix when their payload is base64.
 */
export function languageFromUrl(rawUrl: string, contentType: string): string {
    if (rawUrl.startsWith('data:')) {
        // data:[<mediatype>][;base64],<data>
        const match = rawUrl.match(/^data:([^;,]+)(;base64)?,/);
        if (!match) return 'auto-detect';
        const language = detectLanguageFromMimeType(match[1]) ?? 'auto-detect';
        return language + (match[2] ? ':base64' : '');
    }

    const url = new URL(rawUrl);
    const lastSegment = url.pathname.split('/').pop() || '';
    const fromMime = detectLanguageFromMimeType(contentType);
    // text/plain says nothing about the language
    const mimeIsUseful = !!fromMime && fromMime !== 'text';

    // A known file name wins, unless the server names a language itself
    // (an API endpoint called /hosts that sends JSON is JSON)
    const fromName = languageFromFilename(lastSegment);
    if (fromName && !mimeIsUseful) return fromName;

    if (lastSegment.includes('.')) {
        const extension = lastSegment.split('.').pop() || '';

        if (DYNAMIC_EXTENSIONS.has(extension.toLowerCase())) {
            return mimeIsUseful ? fromMime as string : 'auto-detect';
        }

        const fromExtension = languageFromExtension(extension);
        if (fromExtension) return fromExtension;
        // Unknown extension: only certain detections count (strict mode)
        if (extension) return extension;
    }

    // No useful extension: trust what the server says it sent
    if (mimeIsUseful) return fromMime as string;

    if (mightBeJsonFromUrl(rawUrl)) return 'json';

    return 'auto-detect';
}
