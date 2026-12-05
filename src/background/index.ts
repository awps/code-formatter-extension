import { languageFromUrl } from './utils/languageFromUrl';
import { languageFromExtension, languageFromFilename } from '../shared/languages';

interface PageProbe {
    contentType: string;
}

/**
 * Runs inside the page (must be self-contained). Decides cheaply whether the
 * tab shows a raw file (JSON, CSS, JS, ...) rather than a normal website, so
 * the formatter is never injected into regular pages.
 */
function probePage(): PageProbe | null {
    const doc = document;
    const body = doc.body;
    if (!body || doc.getElementById('code-formatter-renderer')) return null;

    const contentType = doc.contentType || '';
    const elements = Array.prototype.slice.call(body.children) as Element[];
    // Ignore the container Chrome's built-in JSON viewer adds next to the <pre>
    const meaningful = elements.filter(el => !el.classList.contains('json-formatter-container'));

    const isSinglePre = meaningful.length === 1 && meaningful[0].tagName === 'PRE';
    const isBareText = meaningful.length === 0 && (body.textContent || '').trim().length > 0;

    if (!isSinglePre && !isBareText) return null;

    return { contentType };
}

async function showFileAccessHint(tabId: number, url: string): Promise<void> {
    if (!url.startsWith('file:')) return;
    const allowed = await chrome.extension.isAllowedFileSchemeAccess();
    if (allowed) return;

    // Only nag on files the language table knows (by name or extension)
    const name = new URL(url).pathname.split('/').pop() || '';
    const ext = name.includes('.') ? name.split('.').pop() || '' : '';
    if (!languageFromFilename(name) && !languageFromExtension(ext)) return;

    chrome.action.setBadgeText({ tabId, text: '!' });
    chrome.action.setBadgeBackgroundColor({ tabId, color: '#F59E0B' });
    chrome.action.setTitle({ tabId, title: chrome.i18n.getMessage('fileAccessBadgeTitle') || 'Click to enable local file formatting' });
}

async function handleTab(tabId: number, url: string): Promise<void> {
    let probe: PageProbe | null = null;

    try {
        const [result] = await chrome.scripting.executeScript({
            target: { tabId, frameIds: [0] },
            func: probePage,
        });
        probe = (result?.result as PageProbe | null) ?? null;
    } catch {
        // No access (chrome:// pages, Web Store, file:// without permission, ...)
        await showFileAccessHint(tabId, url);
        return;
    }

    if (!probe) return;

    const programmingLanguage = languageFromUrl(url, probe.contentType);

    try {
        await chrome.scripting.insertCSS({
            target: { tabId, frameIds: [0] },
            files: ['./css/content.min.css'],
        });
        // Hand the language hint to the content script before it runs
        await chrome.scripting.executeScript({
            target: { tabId, frameIds: [0] },
            func: (language: string) => {
                (window as unknown as { __codeFormatterLanguage?: string }).__codeFormatterLanguage = language;
            },
            args: [programmingLanguage],
        });
        await chrome.scripting.executeScript({
            target: { tabId, frameIds: [0] },
            files: ['./content.min.js'],
        });
    } catch {
        // Tab navigated away or was closed mid-injection
    }
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status !== 'complete' || !tab.url) return;
    if (!/^(https?|file|data):/.test(tab.url)) return;
    handleTab(tabId, tab.url);
});

chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
        chrome.tabs.create({ url: chrome.runtime.getURL('guide/index.html') });
    }
});
