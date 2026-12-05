import type { SponsorLink } from './sponsor';
import { createStatusBar, appendLanguageInfo } from './statusBar';
import { columnStats, numericColumns } from '../utils/csv';

export interface CsvTableI18n {
    rows: string;
    columns: string;
}

export interface CsvTableSettings {
    /** Row-number column (the "Line Numbers" setting) */
    lineNumbers: boolean;
    /** Wrap long cells; off = one line per row, horizontal scroll */
    wordWrap: boolean;
}

export interface CsvTableOptions {
    container: HTMLElement;
    /** Parsed records; the first one is the header */
    rows: string[][];
    settings: CsvTableSettings;
    /** "CSV", shown in the footer */
    languageLabel: string;
    i18n: CsvTableI18n;
    sponsor?: SponsorLink;
    /** Rows added per step (default 500) */
    chunkSize?: number;
}

export interface CsvTable {
    /** The root element (inside the container) */
    element: HTMLElement;
    /** Appends the next chunk of rows. Returns false when every row is shown. */
    renderMore(): boolean;
    /** Data rows in the DOM so far */
    renderedRows(): number;
    /** Applies Line Numbers / Word Wrap without rebuilding */
    applySettings(settings: CsvTableSettings): void;
    /** Disconnects the observer and removes the table */
    destroy(): void;
}

const CHUNK_SIZE = 500;
// Start loading the next chunk this far before the end comes into view
const PRELOAD_MARGIN = '0px 0px 800px 0px';

/**
 * CSV / TSV as a table: sticky header, row numbers, right-aligned numeric
 * columns, rows added in chunks while scrolling, and a footer matching the
 * editor's status bar. File data only ever goes in through textContent.
 */
export function createCsvTable(options: CsvTableOptions): CsvTable {
    const { container, rows, languageLabel, i18n, sponsor } = options;
    const chunkSize = Math.max(1, options.chunkSize ?? CHUNK_SIZE);
    const columns = Math.max(columnStats(rows).max, 1);
    const numeric = numericColumns(rows, columns);
    const dataRows = Math.max(rows.length - 1, 0);

    const root = document.createElement('div');
    root.className = 'cf-csv';

    const scroller = document.createElement('div');
    scroller.className = 'cf-csv__scroll';
    scroller.tabIndex = 0;

    const table = document.createElement('table');
    table.className = 'cf-csv__table';

    // Header
    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    const corner = document.createElement('th');
    corner.className = 'cf-csv__num';
    corner.scope = 'col';
    corner.textContent = '#';
    headRow.append(corner);
    const header = rows[0] ?? [];
    for (let col = 0; col < columns; col++) {
        const th = document.createElement('th');
        th.scope = 'col';
        th.textContent = header[col] ?? '';
        if (numeric[col]) th.className = 'cf-csv__cell--num';
        headRow.append(th);
    }
    thead.append(headRow);

    const tbody = document.createElement('tbody');
    table.append(thead, tbody);

    const sentinel = document.createElement('div');
    sentinel.className = 'cf-csv__sentinel';
    sentinel.setAttribute('aria-hidden', 'true');

    scroller.append(table, sentinel);

    // Footer: same status bar as the editor
    const { dom: footer, info } = createStatusBar(sponsor);
    footer.classList.add('cf-csv__status');
    const meta = appendLanguageInfo(info, languageLabel);
    meta.textContent = `${dataRows.toLocaleString()} ${i18n.rows} × ${columns.toLocaleString()} ${i18n.columns}`;

    root.append(scroller, footer);
    container.append(root);

    let next = 1; // index in rows of the next record to render
    let observer: IntersectionObserver | null = null;

    const renderMore = (): boolean => {
        if (next >= rows.length) return false;
        const end = Math.min(next + chunkSize, rows.length);
        const fragment = document.createDocumentFragment();
        for (let r = next; r < end; r++) {
            const record = rows[r];
            const tr = document.createElement('tr');
            const num = document.createElement('th');
            num.className = 'cf-csv__num';
            num.scope = 'row';
            num.textContent = String(r);
            tr.append(num);
            for (let col = 0; col < columns; col++) {
                const td = document.createElement('td');
                // Ragged rows are padded with empty cells
                td.textContent = record[col] ?? '';
                if (numeric[col]) td.className = 'cf-csv__cell--num';
                tr.append(td);
            }
            fragment.append(tr);
        }
        tbody.append(fragment);
        next = end;

        const more = next < rows.length;
        if (!more) {
            observer?.disconnect();
            observer = null;
            sentinel.remove();
        } else if (observer) {
            // Observe again: if the end is still in reach, the callback fires once more
            observer.unobserve(sentinel);
            observer.observe(sentinel);
        }
        return more;
    };

    const applySettings = (settings: CsvTableSettings) => {
        root.classList.toggle('cf-csv--no-numbers', !settings.lineNumbers);
        root.classList.toggle('cf-csv--nowrap', !settings.wordWrap);
    };

    applySettings(options.settings);

    if (renderMore() && typeof IntersectionObserver !== 'undefined') {
        observer = new IntersectionObserver((entries) => {
            if (entries.some(entry => entry.isIntersecting)) renderMore();
        }, { root: scroller, rootMargin: PRELOAD_MARGIN });
        observer.observe(sentinel);
    }

    return {
        element: root,
        renderMore,
        renderedRows: () => next - 1,
        applySettings,
        destroy() {
            observer?.disconnect();
            observer = null;
            root.remove();
        },
    };
}
