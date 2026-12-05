import { languageFromMimeType } from '../../shared/languages';

/**
 * Language for a content type, from the language table in src/shared/languages.ts.
 * "text/plain" gives "text" (no real hint); HTML and unknown types give null.
 */
export function detectLanguageFromMimeType(mimeType: string): string | null {
    return languageFromMimeType(mimeType);
}

/**
 * Check if content might be JSON based on common API URL patterns
 */
export function mightBeJsonFromUrl(url: string): boolean {
    const jsonUrlPatterns = [
        /\/api\//i,
        /\/v\d+\//i,
        /\.json($|\?)/i,
        /\/json\//i,
        /format=json/i,
        /content-type=json/i,
        /\/rest\//i,
        /\/graphql/i,
        /\/wp-json\//i,           // WordPress REST API
        /\/wp\/v\d+\//i,          // WordPress REST API versioned
        /\/(data|config|settings|manifest)($|\/|\?)/i,
        /\.api($|\/|\?)/i,        // API endpoints
        /\/ajax\//i,              // AJAX endpoints
        /\/endpoint\//i,          // Generic endpoint
        /\/service\//i,           // Service endpoints
        /\/rpc\//i,               // RPC endpoints
        /accept=.*json/i,         // Accept header in URL
        /response.*json/i,        // Response format in URL
        /output=json/i,           // Output format parameter
        /type=json/i              // Type parameter
    ];

    return jsonUrlPatterns.some(pattern => pattern.test(url));
}
