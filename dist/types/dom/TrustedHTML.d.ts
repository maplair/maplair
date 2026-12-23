/**
 * Registers Maplair's own `html` as trusted, and returns it.
 * @param {string} html
 * @returns {string}
 */
export function builtinHTML(html: string): string;
/**
 * Sets the HTML content of `el`: Maplair's own markup through the `maplair` policy, other HTML (a string or a
 * `TrustedHTML`) as it is.
 * @param {Element} el
 * @param {string|TrustedHTML} html
 */
export function setHTML(el: Element, html: string | TrustedHTML): void;
/**
 * Appends HTML to the content of `el`, like `setHTML()`.
 * @param {Element} el
 * @param {string|TrustedHTML} html
 */
export function appendHTML(el: Element, html: string | TrustedHTML): void;
/**
 * The global `TrustedHTML`, where the DOM types of TypeScript or `@types/trusted-types` declare it.
 */
export type TrustedHTML = Window & typeof globalThis extends {
    TrustedHTML: {
        prototype: infer T;
    };
} ? T : never;
