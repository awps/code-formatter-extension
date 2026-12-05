import type { SponsorLink } from "./sponsor";

/**
 * The bottom status bar shared by the code editor (a CodeMirror panel, see
 * codeTools.ts) and the CSV table: `.cm-cf-status` with an info area on the
 * left and the sponsor block after it. Callers fill the info area and may
 * append more (the editor adds its fold buttons).
 */
export function createStatusBar(sponsor?: SponsorLink): { dom: HTMLDivElement; info: HTMLDivElement } {
    const dom = document.createElement('div');
    dom.className = 'cm-cf-status';

    const info = document.createElement('div');
    info.className = 'cm-cf-status__info';

    dom.append(info);
    if (sponsor) dom.append(sponsorLink(sponsor));
    return { dom, info };
}

/**
 * Language name + a muted detail ("1,234 lines") in the info area.
 * Returns the detail element so the caller can update it.
 */
export function appendLanguageInfo(info: HTMLElement, languageLabel: string): HTMLSpanElement {
    const language = document.createElement('span');
    language.className = 'cm-cf-status__key';
    language.textContent = languageLabel;

    const meta = document.createElement('span');
    meta.className = 'cm-cf-status__meta';

    info.append(language, meta);
    return meta;
}

/** Sponsor: logo + name + SPONSORED tag, details in a tooltip. */
export function sponsorLink(sponsor: SponsorLink): HTMLAnchorElement {
    const link = document.createElement('a');
    link.className = 'cm-cf-status__sponsor';
    link.href = sponsor.url;
    link.target = '_blank';
    link.rel = 'noopener sponsored';
    link.setAttribute('aria-label', `${sponsor.label}: ${sponsor.name}. ${sponsor.text}`);
    link.innerHTML = sponsor.mark;

    const name0 = document.createElement('span');
    name0.className = 'cm-cf-status__sponsor-name';
    name0.textContent = sponsor.name;
    const tag = document.createElement('span');
    tag.className = 'cm-cf-status__sponsor-tag';
    tag.textContent = sponsor.label;
    link.append(name0, tag);

    const tip = document.createElement('span');
    tip.className = 'cf-tip cf-tip--above';
    tip.setAttribute('aria-hidden', 'true');
    const name = document.createElement('strong');
    name.textContent = sponsor.name;
    const text = document.createElement('span');
    text.textContent = sponsor.text;
    tip.append(name, text);
    link.append(tip);
    return link;
}
