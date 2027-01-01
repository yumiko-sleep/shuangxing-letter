import { n as getLiquidGlass, r as liquidGlass } from "./src-866a9449.js";
// src/auto.ts
const SELECTOR = "[data-liquid-glass]";
/** Options can ride along as JSON: `<div data-liquid-glass='{"bezel": 24}'>`. */
function optionsFrom(node) {
	const raw = node.getAttribute("data-liquid-glass")?.trim();
	if (!raw?.startsWith("{")) return {};
	try {
		const parsed = JSON.parse(raw);
		return typeof parsed === "object" && parsed ? parsed : {};
	} catch {
		return {};
	}
}
function enhance(scope) {
	if (scope.matches(SELECTOR)) liquidGlass(scope, optionsFrom(scope));
	for (const node of scope.querySelectorAll(SELECTOR)) liquidGlass(node, optionsFrom(node));
}
/**
* Enhance every `[data-liquid-glass]` element under `root` and keep doing so
* as nodes are added or their options change. Returns a function that stops
* watching.
*/
function enhanceAll(root = document) {
	if (typeof document === "undefined") return () => {};
	const scope = root instanceof Element ? root : document.documentElement;
	enhance(scope);
	const observer = new MutationObserver((records) => {
		for (const record of records) if (record.type === "attributes") {
			const target = record.target;
			const piece = getLiquidGlass(target);
			if (piece) piece.setOptions(optionsFrom(target));
			else liquidGlass(target, optionsFrom(target));
		} else for (const node of record.addedNodes) if (node instanceof Element) enhance(node);
	});
	observer.observe(scope, {
		subtree: true,
		childList: true,
		attributes: true,
		attributeFilter: ["data-liquid-glass"]
	});
	return () => observer.disconnect();
}
let stopWatching = null;
/** Watch the whole document. Safe to call more than once. */
function start(root) {
	stopWatching ?? (stopWatching = enhanceAll(root));
	return stopWatching;
}
function stop() {
	stopWatching?.();
	stopWatching = null;
}
if (typeof document !== "undefined") {
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => start(), { once: true });
	else start();
}
export { enhanceAll, start, stop };
