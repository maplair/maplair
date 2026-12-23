// Maplair's own markup (e.g. the icons of controls), set as HTML through the `maplair` Trusted Types policy, so
// that the default controls work on pages enforcing Trusted Types, which allow the policy in their Content Security
// Policy with `trusted-types maplair`. The policy only passes the markup registered here, so it can't be misused to
// pass other HTML. Not exported by Maplair: HTML of the user is the user's, as a string or `TrustedHTML`.

/**
 * The global `TrustedHTML`, where the DOM types of TypeScript or `@types/trusted-types` declare it.
 * @typedef {Window & typeof globalThis extends {TrustedHTML: {prototype: infer T}} ? T : never} TrustedHTML
 */

const builtins = new Set();
let policy;

/**
 * Registers Maplair's own `html` as trusted, and returns it.
 * @param {string} html
 * @returns {string}
 */
export function builtinHTML(html) {
	builtins.add(html);
	return html;
}

/**
 * Sets the HTML content of `el`: Maplair's own markup through the `maplair` policy, other HTML (a string or a
 * `TrustedHTML`) as it is.
 * @param {Element} el
 * @param {string|TrustedHTML} html
 */
export function setHTML(el, html) {
	el.innerHTML = /** @type {string} */ (builtins.has(/** @type {string} */ (html)) ? trusted(html) : html);
}

/**
 * Appends HTML to the content of `el`, like `setHTML()`.
 * @param {Element} el
 * @param {string|TrustedHTML} html
 */
export function appendHTML(el, html) {
	el.insertAdjacentHTML('beforeend', /** @type {string} */ (builtins.has(/** @type {string} */ (html)) ? trusted(html) : html));
}

function trusted(html) {
	if (policy === undefined) {
		try {
			policy = globalThis.trustedTypes?.createPolicy('maplair', {createHTML: s => (builtins.has(s) ? s : '')}) ?? null;
		} catch {
			// not allowed by the page's `trusted-types` directive, or created by another copy of Maplair
			policy = null;
		}
	}
	return policy ? policy.createHTML(html) : html;
}
