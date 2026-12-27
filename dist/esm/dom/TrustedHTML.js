// src/dom/TrustedHTML.js
/**
* The global `TrustedHTML`, where the DOM types of TypeScript or `@types/trusted-types` declare it.
* @typedef {Window & typeof globalThis extends {TrustedHTML: {prototype: infer T}} ? T : never} TrustedHTML
*/
const builtins = /* @__PURE__ */ new Set();
let policy;
/**
* Registers Maplair's own `html` as trusted, and returns it.
* @param {string} html
* @returns {string}
*/
function builtinHTML(html) {
	builtins.add(html);
	return html;
}
/**
* Sets the HTML content of `el`: Maplair's own markup through the `maplair` policy, other HTML (a string or a
* `TrustedHTML`) as it is.
* @param {Element} el
* @param {string|TrustedHTML} html
*/
function setHTML(el, html) {
	el.innerHTML = builtins.has(html) ? trusted(html) : html;
}
/**
* Appends HTML to the content of `el`, like `setHTML()`.
* @param {Element} el
* @param {string|TrustedHTML} html
*/
function appendHTML(el, html) {
	el.insertAdjacentHTML("beforeend", builtins.has(html) ? trusted(html) : html);
}
function trusted(html) {
	if (policy === void 0) try {
		policy = globalThis.trustedTypes?.createPolicy("maplair", { createHTML: (s) => builtins.has(s) ? s : "" }) ?? null;
	} catch {
		policy = null;
	}
	return policy ? policy.createHTML(html) : html;
}
export { appendHTML, builtinHTML, setHTML };

//# sourceMappingURL=TrustedHTML.js.map