import logo from '../logo';
import { EditorView } from "@codemirror/view";
import { Extension } from "@codemirror/state";
import { resolveLanguage } from './utils/resolveLanguage';
import { beautifyCode } from './utils/beautify';
import { isBase64, decodeBase64, parseLanguageWithBase64 } from './utils/base64';
import { getLanguageExtension, getLanguageLabel } from './utils/languagePlugin';
import { getCodeElement, extractCode, isValidCodeLength, createRendererElement, hidePreElement, removeJsonFormatterContainer } from './utils/codeDetection';
import { createEditorView, destroyEditor } from './components/editor';
import { insertToolbar, ToolbarConfig } from './components/toolbar';
import { statusBarExtension, linkExtension, CodeToolsI18n } from './components/codeTools';
import { SPONSOR_MARK, CRUSTAT_URL, SponsorLink } from './components/sponsor';
import { createCsvTable, CsvTable } from './components/csvTable';
import { csvTableRows } from './utils/csv';
import { createClickHandler, ClickHandlerContext } from './handlers/clickHandler';
import { updateThemeSelection, updateViewCheckbox, updateAppearanceSelection } from './components/dropdown';
import { currentTone, watchDeviceTone } from '../shared/utils/appearance';
import { Settings, defaultSettings, normalizeSettings } from '../shared/types/settings';
import { loadSettings } from '../shared/utils/storage';

const msg = (key: string, fallback: string) => chrome.i18n.getMessage(key) || fallback;

const i18n = {
    extShortName: msg('extShortName', 'Code Formatter'),
    copy: msg('copy', 'Copy'),
    download: msg('download', 'Download'),
    showOriginal: msg('showOriginal', 'Show original'),
    showFormatted: msg('showFormatted', 'Show formatted'),
    theme: msg('theme', 'Theme'),
    view: msg('view', 'View'),
    lineNumbers: msg('lineNumbers', 'Line Numbers'),
    wordWrap: msg('wordWrap', 'Word Wrap'),
    about: msg('about', 'About'),
    aboutText: msg('aboutText', 'Formats code files you open in a tab. Read-only, runs fully in your browser.'),
    overview: msg('overview', 'Overview'),
    documentation: msg('documentation', 'Documentation'),
    keyboardShortcuts: msg('keyboardShortcuts', 'Keyboard shortcuts'),
    reportProblem: msg('guideReportIssue', 'Report a problem'),
    appearance: msg('appearance', 'Appearance'),
    appearanceAuto: msg('appearanceAuto', 'Auto'),
    appearanceLight: msg('appearanceLight', 'Light'),
    appearanceDark: msg('appearanceDark', 'Dark'),
    lightTheme: msg('lightTheme', 'Light theme'),
    darkTheme: msg('darkTheme', 'Dark theme'),
    viewFormatted: msg('viewFormatted', 'Formatted'),
    viewOriginal: msg('viewOriginal', 'Original'),
    viewTable: msg('viewTable', 'Table'),
    settings: msg('settings', 'Settings'),
};

const toolsI18n: CodeToolsI18n = {
    jsonPath: msg('jsonPath', 'JSON path'),
    copyPath: msg('copyPath', 'Copy path'),
    copied: msg('copied', 'Copied!'),
    openLinkHint: msg('openLinkHint', 'Ctrl/⌘ + click to open link'),
    collapseAll: msg('collapseAll', 'Collapse all'),
    expandAll: msg('expandAll', 'Expand all'),
    collapseSelected: msg('collapseSelected', 'Collapse selected'),
    expandSelected: msg('expandSelected', 'Expand selected'),
    lines: msg('lines', 'lines'),
};

type FormatterWindow = Window & {
    __codeFormatterLanguage?: string;
    __codeFormatterStarted?: boolean;
};

// Formatter state
let currentView: 'original' | 'formatted' = 'original';
let currentSettings: Settings = defaultSettings;
let editorView: EditorView | null = null;
let csvTable: CsvTable | null = null;
let originalCode = '';
let beautifiedCode = '';

async function initFormatter(): Promise<void> {
    const win = window as FormatterWindow;
    // The background may inject again (e.g. hash change re-fires "complete")
    if (win.__codeFormatterStarted) return;
    win.__codeFormatterStarted = true;

    const preElement = getCodeElement();
    if (!preElement) return;

    originalCode = extractCode(preElement);
    if (!originalCode || !isValidCodeLength(originalCode.length)) return;

    const result = processLanguage(win.__codeFormatterLanguage || 'auto-detect', originalCode, preElement);
    if (!result) return;

    const { language, code, format, pluginMode } = result;
    originalCode = code;
    // Guessed languages are only highlighted: the text stays exactly as served
    beautifiedCode = format ? beautifyCode(originalCode, language) : originalCode;

    const renderer = createRendererElement(preElement);
    if (!renderer) return;

    currentSettings = await loadSettings();

    const languageLabel = getLanguageLabel(language);
    const sponsor: SponsorLink = {
        label: msg('sponsored', 'Sponsored'),
        name: 'Crustat',
        text: 'See who visits your website. Try it free.',
        url: CRUSTAT_URL,
        mark: SPONSOR_MARK,
    };
    const extras: Extension[] = [
        linkExtension(toolsI18n),
        statusBarExtension(toolsI18n, { jsonPath: language === 'json', languageLabel, sponsor }),
    ];

    const buildEditor = () => {
        destroyEditor(editorView);
        editorView = createEditorView({
            container: renderer,
            code: beautifiedCode,
            languageExtension: pluginMode,
            settings: currentSettings,
            extraExtensions: extras,
        });
    };

    // CSV / TSV whose rows line up: a table instead of the editor. Built once;
    // theme and setting changes only restyle it (colors follow body[data-cf-tone]).
    const tableRows = language === 'csv'
        ? csvTableRows(originalCode, { url: location.href, contentType: document.contentType })
        : null;
    const buildTable = () => {
        if (csvTable) {
            csvTable.applySettings(currentSettings);
            return;
        }
        csvTable = createCsvTable({
            container: renderer,
            rows: tableRows ?? [],
            settings: currentSettings,
            languageLabel,
            i18n: { rows: msg('csvRows', 'rows'), columns: msg('csvColumns', 'columns') },
            sponsor,
        });
    };
    const render = tableRows ? buildTable : buildEditor;

    hidePreElement(preElement);
    document.body.classList.add('code-formatter-is-loaded');
    applyTone();
    render();
    currentView = 'formatted';

    setupUI(preElement, renderer, render, languageLabel, tableRows ? i18n.viewTable : i18n.viewFormatted);
}

function processLanguage(langHint: string, code: string, preElement: HTMLPreElement): { language: string; code: string; format: boolean; pluginMode: () => Extension } | null {
    const { language: parsedLang, isBase64: hasBase64Flag } = parseLanguageWithBase64(langHint);
    let processedCode = code;

    // Handle base64 decoding
    if (hasBase64Flag && window.location.href.startsWith('data:') && isBase64(code)) {
        const decoded = decodeBase64(code);
        if (decoded) {
            processedCode = decoded;
            preElement.textContent = decoded;
        }
    }

    const resolved = resolveLanguage(parsedLang, processedCode);
    if (!resolved) return null;

    const pluginMode = getLanguageExtension(resolved.language);
    if (!pluginMode) return null;

    return { language: resolved.language, code: processedCode, format: resolved.format, pluginMode };
}

/** Light or dark toolbars, matching the code theme in use. */
function applyTone(): void {
    document.body.dataset.cfTone = currentTone(currentSettings);
}

/**
 * @param render rebuilds the editor (or restyles the CSV table) after a setting changes
 * @param formattedLabel name of the main view in the switch ("Formatted", "Table")
 */
function setupUI(preElement: HTMLPreElement, renderer: HTMLElement, render: () => void, languageLabel: string, formattedLabel: string): void {
    let version = '';
    try { version = chrome.runtime.getManifest().version; } catch { /* context gone */ }
    const toolbarConfig: ToolbarConfig = { logo, i18n: { ...i18n, viewFormatted: formattedLabel }, settings: currentSettings, languageLabel, version };
    insertToolbar(toolbarConfig);

    preElement.style.overflow = 'auto';
    preElement.style.margin = '0';
    removeJsonFormatterContainer();

    const clickCtx: ClickHandlerContext = {
        getState: () => ({ settings: currentSettings, currentView, originalCode, beautifiedCode }),
        setState: (updates) => {
            if (updates.settings) currentSettings = updates.settings;
            if (updates.currentView) currentView = updates.currentView;
        },
        getElements: () => ({ preElement, renderer }),
        getEditorView: () => editorView,
        rebuildEditor: render,
        applyAppearance: () => { applyTone(); render(); },
        i18n: { copied: toolsI18n.copied, copy: i18n.copy }
    };

    document.addEventListener('click', createClickHandler(clickCtx));

    // Listen for settings changes from popup
    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'sync' || !changes.codeFormatterSettings) return;

        const newSettings = changes.codeFormatterSettings.newValue as Settings;
        if (!newSettings) return;

        currentSettings = normalizeSettings(newSettings);

        updateAppearanceSelection(currentSettings.appearance);
        updateThemeSelection('theme-dropdown-menu-light', currentSettings.lightTheme);
        updateThemeSelection('theme-dropdown-menu-dark', currentSettings.darkTheme);
        updateViewCheckbox('view-dropdown-menu', 'lineNumbers', currentSettings.lineNumbers);
        updateViewCheckbox('view-dropdown-menu', 'wordWrap', currentSettings.wordWrap);

        applyTone();
        render();
    });

    // Auto: follow the device switching between light and dark (e.g. at sunset)
    watchDeviceTone(() => {
        if (currentSettings.appearance !== 'auto') return;
        applyTone();
        render();
    });
}

initFormatter();
