/**
 * @jest-environment jsdom
 */
import { createCsvTable, CsvTableOptions } from '../src/content/components/csvTable';

const i18n = { rows: 'rows', columns: 'columns' };
const sponsor = { label: 'Sponsored', name: 'Crustat', text: 'Try it.', url: 'https://example.com/', mark: '<svg></svg>' };

function make(rows: string[][], extra: Partial<CsvTableOptions> = {}) {
    const container = document.createElement('div');
    document.body.append(container);
    const table = createCsvTable({
        container,
        rows,
        settings: { lineNumbers: true, wordWrap: false },
        languageLabel: 'CSV',
        i18n,
        ...extra,
    });
    return { container, table };
}

function bodyRows(container: HTMLElement) {
    return container.querySelectorAll('tbody tr');
}

function dataGrid(n: number): string[][] {
    const rows = [['id', 'name']];
    for (let i = 1; i <= n; i++) rows.push([String(i), `row ${i}`]);
    return rows;
}

afterEach(() => {
    document.body.innerHTML = '';
    delete (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver;
});

describe('csv table', () => {
    test('header row and the first chunk', () => {
        const { container, table } = make(dataGrid(1200));
        const headers = [...container.querySelectorAll('thead th')].map(th => th.textContent);
        expect(headers).toEqual(['#', 'id', 'name']);
        expect(bodyRows(container)).toHaveLength(500);
        expect(table.renderedRows()).toBe(500);
        const first = bodyRows(container)[0];
        expect([...first.children].map(c => c.textContent)).toEqual(['1', '1', 'row 1']);
    });

    test('renderMore adds chunks until every row is shown', () => {
        const { container, table } = make(dataGrid(1200));
        expect(table.renderMore()).toBe(true);
        expect(bodyRows(container)).toHaveLength(1000);
        expect(table.renderMore()).toBe(false);
        expect(bodyRows(container)).toHaveLength(1200);
        expect(table.renderMore()).toBe(false);
        expect(bodyRows(container)).toHaveLength(1200);
        expect(container.querySelector('.cf-csv__sentinel')).toBeNull();
        const last = bodyRows(container)[1199];
        expect(last.lastElementChild!.textContent).toBe('row 1200');
    });

    test('numeric columns are right-aligned, header included', () => {
        const { container } = make([['id', 'name', 'price'], ['1', 'a', '9.99'], ['2', 'b', '1,200']]);
        const header = container.querySelectorAll('thead th');
        expect(header[1].classList.contains('cf-csv__cell--num')).toBe(true);
        expect(header[2].classList.contains('cf-csv__cell--num')).toBe(false);
        expect(header[3].classList.contains('cf-csv__cell--num')).toBe(true);
        const cells = bodyRows(container)[0].querySelectorAll('td');
        expect(cells[0].className).toBe('cf-csv__cell--num');
        expect(cells[1].className).toBe('');
        expect(cells[2].className).toBe('cf-csv__cell--num');
    });

    test('Line Numbers toggles the row-number column', () => {
        const { container, table } = make(dataGrid(3), { settings: { lineNumbers: false, wordWrap: false } });
        const root = container.querySelector('.cf-csv')!;
        expect(root.classList.contains('cf-csv--no-numbers')).toBe(true);
        table.applySettings({ lineNumbers: true, wordWrap: false });
        expect(root.classList.contains('cf-csv--no-numbers')).toBe(false);
    });

    test('Word Wrap toggles single-line cells', () => {
        const { container, table } = make(dataGrid(3));
        const root = container.querySelector('.cf-csv')!;
        expect(root.classList.contains('cf-csv--nowrap')).toBe(true);
        table.applySettings({ lineNumbers: true, wordWrap: true });
        expect(root.classList.contains('cf-csv--nowrap')).toBe(false);
    });

    test('cell text is never parsed as HTML', () => {
        const evil = '<img src=x onerror="window.__pwned=1">';
        const { container } = make([[evil, 'b'], ['<b>bold</b>', evil]]);
        expect(container.querySelector('img')).toBeNull();
        expect(container.querySelector('tbody b')).toBeNull();
        expect(container.querySelector('thead th:nth-child(2)')!.textContent).toBe(evil);
        expect(bodyRows(container)[0].querySelectorAll('td')[1].textContent).toBe(evil);
        expect((window as { __pwned?: number }).__pwned).toBeUndefined();
    });

    test('ragged rows are padded to the widest row', () => {
        const { container } = make([['a', 'b'], ['1'], ['1', '2', '3']]);
        expect(container.querySelectorAll('thead th')).toHaveLength(4);
        const rows = bodyRows(container);
        expect([...rows[0].querySelectorAll('td')].map(td => td.textContent)).toEqual(['1', '', '']);
        expect([...rows[1].querySelectorAll('td')].map(td => td.textContent)).toEqual(['1', '2', '3']);
    });

    test('footer: language, size and sponsor in the shared status bar', () => {
        const { container } = make(dataGrid(1234), { sponsor });
        const status = container.querySelector('.cm-cf-status.cf-csv__status')!;
        expect(status.querySelector('.cm-cf-status__key')!.textContent).toBe('CSV');
        expect(status.querySelector('.cm-cf-status__meta')!.textContent).toBe(`${(1234).toLocaleString()} rows × 2 columns`);
        const link = status.querySelector<HTMLAnchorElement>('.cm-cf-status__sponsor')!;
        expect(link.href).toBe('https://example.com/');
        expect(link.querySelector('.cm-cf-status__sponsor-tag')!.textContent).toBe('Sponsored');
    });

    test('scrolling near the end loads more (IntersectionObserver), destroy disconnects', () => {
        const instances: FakeObserver[] = [];
        class FakeObserver {
            observed = new Set<Element>();
            disconnected = false;
            constructor(public callback: IntersectionObserverCallback, public options?: IntersectionObserverInit) {
                instances.push(this);
            }
            observe(el: Element) { this.observed.add(el); }
            unobserve(el: Element) { this.observed.delete(el); }
            disconnect() { this.disconnected = true; this.observed.clear(); }
            fire(isIntersecting: boolean) {
                this.callback([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
            }
        }
        (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = FakeObserver;

        const { container, table } = make(dataGrid(1200));
        expect(instances).toHaveLength(1);
        const observer = instances[0];
        expect(observer.options?.root).toBe(container.querySelector('.cf-csv__scroll'));
        expect(observer.observed.has(container.querySelector('.cf-csv__sentinel')!)).toBe(true);

        observer.fire(false);
        expect(bodyRows(container)).toHaveLength(500);
        observer.fire(true);
        expect(bodyRows(container)).toHaveLength(1000);
        expect(observer.disconnected).toBe(false);

        table.destroy();
        expect(observer.disconnected).toBe(true);
        expect(container.querySelector('.cf-csv')).toBeNull();
    });

    test('the observer goes away once everything is shown', () => {
        const instances: { disconnected: boolean; fire: (v: boolean) => void }[] = [];
        (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = class {
            disconnected = false;
            constructor(private cb: IntersectionObserverCallback) { instances.push(this); }
            observe() { /* noop */ }
            unobserve() { /* noop */ }
            disconnect() { this.disconnected = true; }
            fire(isIntersecting: boolean) { this.cb([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver); }
        };
        const { container } = make(dataGrid(600));
        instances[0].fire(true);
        expect(bodyRows(container)).toHaveLength(600);
        expect(instances[0].disconnected).toBe(true);
    });

    test('small files need no observer', () => {
        const ctor = jest.fn();
        (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = ctor;
        const { container } = make(dataGrid(10));
        expect(ctor).not.toHaveBeenCalled();
        expect(bodyRows(container)).toHaveLength(10);
    });

    test('header only', () => {
        const { container, table } = make([['a', 'b']]);
        expect(container.querySelectorAll('thead th')).toHaveLength(3);
        expect(bodyRows(container)).toHaveLength(0);
        expect(table.renderedRows()).toBe(0);
    });
});
