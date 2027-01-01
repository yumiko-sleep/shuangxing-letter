// src/geometry.ts
/**
* Distance to the border of a rounded rectangle and the direction back to it.
*
* This is the signed-distance shape every glass piece is built from: a circle
* and a pill are just special cases, so one field serves every size and radius.
*/
function borderDistance(s, x, y, out) {
	const halfW = s.width / 2;
	const halfH = s.height / 2;
	const r = s.radius;
	const sideX = x >= halfW ? 1 : -1;
	const sideY = y >= halfH ? 1 : -1;
	const qx = Math.abs(x - halfW) - (halfW - r);
	const qy = Math.abs(y - halfH) - (halfH - r);
	if (qx > 0 && qy > 0) {
		const len = Math.hypot(qx, qy) || 1;
		out.dist = r - len;
		out.ux = -sideX * qx / len;
		out.uy = -sideY * qy / len;
	} else if (qx > qy) {
		out.dist = r - qx;
		out.ux = -sideX;
		out.uy = 0;
	} else {
		out.dist = r - qy;
		out.ux = 0;
		out.uy = -sideY;
	}
}
// src/optics.ts
const circle = (x) => Math.sqrt(1 - (1 - x) ** 2);
/** Ken Perlin's smootherstep: 0 → 1 with zero slope at both ends. */
const smootherstep = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const profiles = {
	/** Quarter circle, a spherical dome. Harsh where the curve meets the flat centre. */
	circle,
	/** The curve Apple favours: a softer flat → curve transition that survives stretching. */
	squircle: (x) => (1 - (1 - x) ** 4) ** .25,
	/** A bowl. Tilts the surface the other way, so rays land outside the shape. */
	concave: (x) => 1 - circle(x),
	/** Raised rim with a shallow dip: convex near the border, concave near the centre. */
	lip: (x) => circle(x) * (1 - smootherstep(x)) + (1 - circle(x)) * smootherstep(x)
};
const isProfile = (value) => value in profiles;
function toProfile(value, fallback) {
	return value && isProfile(value) ? value : fallback;
}
/** Slope of a profile at `x`: central difference, one-sided at both ends. */
function slope(f, x) {
	const d = .001;
	const a = Math.max(0, x - d);
	const b = Math.min(1, x + d);
	return (f(b) - f(a)) / (b - a);
}
/**
* Signed sine of the surface tilt at `x`, and how far a ray entering there
* lands from its entry point, in px. Positive = towards the centre of the
* shape, negative = towards the border (a bowl). Both are 0 on the flat part.
*/
function refract(o, x) {
	const none = {
		tilt: 0,
		shift: 0
	};
	if (x >= 1) return none;
	const height = o.profile(x);
	const m = slope(o.profile, x) * (o.thickness / o.bezel);
	const len = Math.hypot(1, m);
	const sinIn = m / len;
	const cosIn = 1 / len;
	const sinOut = sinIn / o.ior;
	const cosOut = Math.sqrt(1 - sinOut * sinOut);
	const across = (cosOut - cosIn / o.ior) * sinIn;
	const down = sinIn * sinIn / o.ior + cosOut * cosIn;
	return {
		tilt: sinIn,
		shift: o.thickness * height * across / down
	};
}
const LUT_SIZE = 1024;
function sampleDisplacement(o) {
	const shift = new Float64Array(LUT_SIZE);
	const tilt = new Float64Array(LUT_SIZE);
	let max = 0;
	for (let i = 0; i < LUT_SIZE; i++) {
		const r = refract(o, i / 1023);
		shift[i] = r.shift;
		tilt[i] = r.tilt;
		max = Math.max(max, Math.abs(r.shift));
	}
	return {
		shift,
		tilt,
		max
	};
}
// src/maps.ts
const DEG = Math.PI / 180;
function halfVector(angle, elevation, shininess) {
	const a = angle * DEG;
	const e = elevation * DEG;
	const x = Math.cos(e) * Math.cos(a) / 2;
	const y = Math.cos(e) * Math.sin(a) / 2;
	const z = (Math.sin(e) + 1) / 2;
	const len = Math.hypot(x, y, z);
	const hz = z / len;
	return {
		x: x / len,
		y: y / len,
		z: hz,
		flat: hz ** shininess
	};
}
/** Blinn-Phong. `tilt` is how far the surface leans towards the border at `(ox, oy)`. */
function rim(tilt, ox, oy, light, shininess) {
	const nh = tilt * (ox * light.x + oy * light.y) + Math.sqrt(1 - tilt * tilt) * light.z;
	const raw = nh > 0 ? nh ** shininess : 0;
	return Math.min(1, Math.max(0, (raw - light.flat) / (1 - light.flat)));
}
/**
* 8-bit channel for a signed unit displacement (-1..1).
*
* 127.5 is the neutral value by spec. Where the display profile moves the
* real neutral point, values are stretched around `neutral` instead, which
* keeps both ends exact and the flat centre still.
*/
function encode(unit, neutral) {
	const e = Math.min(1, Math.max(-1, unit));
	return Math.round(e < 0 ? neutral * (1 + e) : neutral + (255 - neutral) * e);
}
/**
* Rasterise the displacement map (X in red, Y in green) and the rim-light
* image (see {@link RimLight}) for a glass piece of the given CSS-pixel size.
*/
function renderMaps(o, width, height) {
	const w = Math.max(1, Math.round(width * o.pixelRatio));
	const h = Math.max(1, Math.round(height * o.pixelRatio));
	const canvas = document.createElement("canvas");
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("liquid-glass: canvas 2D is unavailable");
	canvas.width = w;
	canvas.height = h;
	const { shift, tilt, max } = sampleDisplacement({
		profile: profiles[o.profile],
		bezel: o.bezel,
		thickness: o.thickness,
		ior: o.ior
	});
	let rimLight = null;
	if (o.specular) {
		const { angle, elevation, shininess } = o.specular;
		rimLight = {
			key: halfVector(angle, elevation, shininess),
			shade: halfVector(angle + 180, elevation, shininess * 1.5),
			shininess,
			opacity: o.specular.opacity,
			shadow: o.specular.shadow
		};
	}
	const displacement = ctx.createImageData(w, h);
	const d = displacement.data;
	const highlight = rimLight ? ctx.createImageData(w, h) : null;
	const s = highlight?.data;
	const shape = {
		width,
		height,
		radius: o.radius
	};
	const field = {
		dist: 0,
		ux: 0,
		uy: 0
	};
	const flat = Math.round(o.neutral);
	for (let j = 0; j < h; j++) {
		const py = (j + .5) / o.pixelRatio;
		for (let i = 0; i < w; i++) {
			const px = (i + .5) / o.pixelRatio;
			const p = (j * w + i) * 4;
			d[p] = d[p + 1] = flat;
			d[p + 3] = 255;
			if (s) s[p + 3] = 255;
			borderDistance(shape, px, py, field);
			if (field.dist <= 0 || field.dist >= o.bezel) continue;
			const k = Math.min(1023, Math.round(field.dist / o.bezel * 1023));
			if (max > 0) {
				const unit = shift[k] / max;
				d[p] = encode(unit * field.ux, o.neutral);
				d[p + 1] = encode(unit * field.uy, o.neutral);
			}
			if (rimLight && s) {
				const { key, shade, shininess, opacity, shadow } = rimLight;
				const ox = -field.ux;
				const oy = -field.uy;
				const lit = rim(tilt[k], ox, oy, key, shininess);
				if (lit > 0) s[p] = Math.min(255, Math.round(255 * lit * opacity));
				const dark = rim(tilt[k], ox, oy, shade, shininess * 1.5);
				if (dark > 0) s[p + 2] = Math.min(255, Math.round(255 * dark * shadow));
			}
		}
	}
	ctx.putImageData(displacement, 0, 0);
	const url = canvas.toDataURL("image/png");
	let specular = null;
	if (highlight) {
		ctx.putImageData(highlight, 0, 0);
		specular = canvas.toDataURL("image/png");
	}
	return {
		displacement: url,
		specular,
		scale: 2 * max * o.refraction
	};
}
// \0@oxc-project+runtime@0.161.0/helpers/esm/typeof.js
function _typeof(o) {
	"@babel/helpers - typeof";
	return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o) {
		return typeof o;
	} : function(o) {
		return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o;
	}, _typeof(o);
}
// \0@oxc-project+runtime@0.161.0/helpers/esm/toPrimitive.js
function toPrimitive(t, e) {
	if ("object" != _typeof(t) || !t) return t;
	var r;
	if ("undefined" != typeof Symbol && void 0 !== (r = t[Symbol.toPrimitive])) {
		var i = r.call(t, e || "default");
		if ("object" != _typeof(i)) return i;
		throw new TypeError("@@toPrimitive must return a primitive value.");
	}
	return ("string" === e ? String : Number)(t);
}
// \0@oxc-project+runtime@0.161.0/helpers/esm/toPropertyKey.js
function toPropertyKey(t) {
	var i = toPrimitive(t, "string");
	return "symbol" == _typeof(i) ? i : i + "";
}
// \0@oxc-project+runtime@0.161.0/helpers/esm/defineProperty.js
function _defineProperty(e, r, t) {
	return (r = toPropertyKey(r)) in e ? Object.defineProperty(e, r, {
		value: t,
		enumerable: !0,
		configurable: !0,
		writable: !0
	}) : e[r] = t, e;
}
// src/ref-cache.ts
/**
* Shares expensive values between users that ask for the same key.
*
* Holders acquire only when their key changes and keep the lease until they
* switch or stop: acquiring again on every render would inflate the count and
* the value would never be disposed.
*/
var RefCache = class {
	constructor(dispose) {
		_defineProperty(this, "entries", /* @__PURE__ */ new Map());
		_defineProperty(this, "dispose", void 0);
		this.dispose = dispose;
	}
	/** Values currently held by at least one lease. */
	get size() {
		return this.entries.size;
	}
	acquire(key, build) {
		let entry = this.entries.get(key);
		if (!entry) {
			entry = {
				value: build(),
				refs: 0
			};
			this.entries.set(key, entry);
		}
		entry.refs++;
		let held = true;
		return {
			value: entry.value,
			release: () => {
				if (!held) return;
				held = false;
				if (--entry.refs > 0) return;
				this.entries.delete(key);
				this.dispose(entry.value);
			}
		};
	}
};
// src/options.ts
const SPECULAR_DEFAULT = {
	angle: -60,
	elevation: 55,
	opacity: .5,
	shininess: 16,
	chroma: .6,
	shadow: .28
};
const OFF = /^(?:off|none|false|0)$/i;
const number = (raw) => {
	const n = Number(raw.replace(/px$/i, "").trim());
	return Number.isFinite(n) ? n : void 0;
};
const percent = (of) => (raw) => {
	const m = /^\s*([\d.+-e]+)%\s*$/.exec(raw);
	return m ? Number(m[1]) / 100 * of : number(raw);
};
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
/** A value is taken from the JS options first, then a CSS variable, then the default. */
function pick(js, css, parse, fallback) {
	if (js !== void 0) return js;
	if (css) {
		const parsed = parse(css);
		if (parsed !== void 0) return parsed;
	}
	return fallback;
}
function cssVar(style, name) {
	return style.getPropertyValue(name).trim() || void 0;
}
/**
* Effective corner radius. CSS resolves absolute lengths to px but keeps
* percentages; both are handled, elliptical corners are reduced to the
* smaller of their two radii.
*/
function parseRadius(raw, width, height) {
	const [horizontal, vertical] = raw.trim().split(/\s*\/\s*|\s+/);
	if (!horizontal) return void 0;
	const a = percent(width)(horizontal);
	const b = vertical ? percent(height)(vertical) : a;
	if (a === void 0 || b === void 0) return void 0;
	return Math.min(a, b);
}
function resolveOptions(element, options, size) {
	const style = getComputedStyle(element);
	const var_ = (name) => cssVar(style, `--lg-${name}`);
	const mode = pick(options.mode, var_("mode"), (raw) => raw === "svg" || raw === "css" ? raw : void 0, "auto");
	const jsSpecular = typeof options.specular === "object" ? options.specular : void 0;
	const cssSpecular = var_("specular");
	const specular = options.specular === false || options.specular === 0 || cssSpecular !== void 0 && OFF.test(cssSpecular) ? null : {
		angle: pick(jsSpecular?.angle, var_("specular-angle"), number, SPECULAR_DEFAULT.angle),
		elevation: clamp(pick(jsSpecular?.elevation, var_("specular-elevation"), number, SPECULAR_DEFAULT.elevation), 20, 80),
		opacity: clamp(pick(typeof options.specular === "number" ? options.specular : jsSpecular?.opacity, cssSpecular, number, SPECULAR_DEFAULT.opacity), 0, 1),
		shininess: Math.max(1, pick(jsSpecular?.shininess, var_("specular-shininess"), number, SPECULAR_DEFAULT.shininess)),
		chroma: clamp(pick(jsSpecular?.chroma, var_("specular-chroma"), number, SPECULAR_DEFAULT.chroma), 0, 1),
		shadow: clamp(pick(jsSpecular?.shadow, var_("specular-shadow"), number, SPECULAR_DEFAULT.shadow), 0, 1)
	};
	const highlight = specular && specular.opacity > 0 ? specular : null;
	const shortest = Math.max(1, Math.min(size.width, size.height));
	const radiusOption = options.radius ?? var_("radius") ?? "auto";
	const radius = radiusOption === "auto" ? parseRadius(style.borderTopLeftRadius, size.width, size.height) ?? 0 : typeof radiusOption === "number" ? radiusOption : parseRadius(String(radiusOption), size.width, size.height) ?? 0;
	return {
		mode,
		bezel: clamp(pick(options.bezel, var_("bezel"), number, 36), 0, shortest / 2),
		thickness: clamp(pick(options.thickness, var_("thickness"), number, 24), 0, 400),
		ior: clamp(pick(options.ior, var_("ior"), number, 1.5), 1.01, 4),
		profile: toProfile(pick(options.profile, var_("profile"), (raw) => raw, void 0), "squircle"),
		refraction: clamp(pick(options.refraction, var_("refraction"), number, 1), 0, 3),
		radius: clamp(radius, 0, shortest / 2),
		blur: clamp(pick(options.blur, var_("blur"), number, 2), 0, 100),
		saturation: clamp(pick(options.saturation, var_("saturation"), number, 1.4), 0, 10),
		brightness: clamp(pick(options.brightness, var_("brightness"), number, 1), 0, 10),
		neutral: clamp(pick(options.neutral, var_("neutral"), number, 127.5), 1, 254),
		specular: highlight,
		pixelRatio: clamp(pick(options.pixelRatio, var_("pixel-ratio"), number, 1), .25, 3)
	};
}
// src/svg.ts
const SVG_NS = "http://www.w3.org/2000/svg";
function svg(name, attrs, parent) {
	const node = document.createElementNS(SVG_NS, name);
	for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
	parent?.appendChild(node);
	return node;
}
let host = null;
/**
* The hidden `<svg>` that owns every filter. It lives in the light DOM on
* purpose: `url(#id)` in a stylesheet resolves against the document, so
* filters defined inside a shadow root would not be found.
*/
function filterHost() {
	if (!host?.isConnected) {
		host = svg("svg", { "aria-hidden": "true" });
		host.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
		(document.body ?? document.documentElement).append(host);
	}
	return host;
}
/**
* Build the `<filter>` for one glass piece:
*
*   backdrop → displaced by the map → blurred → tinted → rim light composited on top
*
* The filter region is the element's border box in its own user space, so the
* maps are addressed from the element's top-left corner.
*/
function buildFilter(spec) {
	const { width, height } = spec;
	const filter = svg("filter", {
		x: 0,
		y: 0,
		width,
		height,
		filterUnits: "userSpaceOnUse",
		primitiveUnits: "userSpaceOnUse",
		"color-interpolation-filters": "sRGB"
	});
	const image = (href, result) => svg("feImage", {
		href,
		x: 0,
		y: 0,
		width,
		height,
		preserveAspectRatio: "none",
		result
	}, filter);
	image(spec.maps.displacement, "map");
	svg("feDisplacementMap", {
		in: "SourceGraphic",
		in2: "map",
		scale: spec.maps.scale,
		xChannelSelector: "R",
		yChannelSelector: "G",
		result: "refracted"
	}, filter);
	let stage = "refracted";
	if (spec.blur > 0) {
		svg("feGaussianBlur", {
			in: stage,
			stdDeviation: spec.blur,
			result: "soft"
		}, filter);
		stage = "soft";
	}
	if (spec.saturation !== 1) {
		svg("feColorMatrix", {
			in: stage,
			type: "saturate",
			values: spec.saturation,
			result: "tinted"
		}, filter);
		stage = "tinted";
	}
	if (spec.brightness !== 1) {
		const transfer = svg("feComponentTransfer", {
			in: stage,
			result: "lit"
		}, filter);
		for (const channel of [
			"R",
			"G",
			"B"
		]) svg(`feFunc${channel}`, {
			type: "linear",
			slope: spec.brightness
		}, transfer);
		stage = "lit";
	}
	if (spec.maps.specular) {
		image(spec.maps.specular, "rim-light");
		svg("feColorMatrix", {
			in: "rim-light",
			type: "matrix",
			values: "0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 1 0 0 0 0",
			result: "highlight"
		}, filter);
		svg("feColorMatrix", {
			in: stage,
			type: "saturate",
			values: 3,
			result: "highlight-tint"
		}, filter);
		svg("feFlood", {
			"flood-color": "#fff",
			result: "highlight-white"
		}, filter);
		svg("feComposite", {
			in: "highlight-white",
			in2: "highlight-tint",
			operator: "arithmetic",
			k1: 0,
			k2: 1 - spec.specularChroma,
			k3: spec.specularChroma,
			k4: 0,
			result: "highlight-color"
		}, filter);
		svg("feComposite", {
			in: "highlight-color",
			in2: "highlight",
			operator: "in",
			result: "highlight-rim"
		}, filter);
		svg("feComposite", {
			in: "highlight-rim",
			in2: stage,
			operator: "over",
			result: "lit"
		}, filter);
		svg("feColorMatrix", {
			in: "rim-light",
			type: "matrix",
			values: "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0 0",
			result: "shade-mask"
		}, filter);
		svg("feComposite", {
			in: "shade-mask",
			in2: "lit",
			operator: "over"
		}, filter);
	}
	return filter;
}
function mountFilter(node) {
	filterHost().append(node);
}
// src/style.ts
let sheet = null;
const base = [];
const rules = /* @__PURE__ */ new Map();
function flush() {
	if (!sheet) return;
	sheet.textContent = [...base, ...rules].map(([selector, css]) => `${selector}{${css}}`).join("\n");
}
function styleElement() {
	if (!sheet?.isConnected) {
		sheet = document.createElement("style");
		sheet.dataset.liquidGlass = "";
		(document.head ?? document.documentElement).append(sheet);
		flush();
	}
	return sheet;
}
/** Add a static stylesheet once. */
function injectBase(selector, css) {
	base.push([selector, css]);
	flush();
}
/** Set (or, with `null`, remove) the rule that styles one glass element. */
function setRule(id, css) {
	const selector = `[data-liquid-glass-id="${id}"]`;
	if (css === null) rules.delete(selector);
	else rules.set(selector, css);
	if (css !== null) styleElement();
	flush();
}
// src/support.ts
/**
* Whether this browser renders SVG filters through `backdrop-filter`.
*
* Only Chromium does (WebKit bug 245510 is still open; Firefox parses the
* value and draws nothing). `@supports` and `CSS.supports` cannot tell: both
* answer yes in Firefox. So the engine is what has to be identified.
*/
function supportsSvgBackdropFilter() {
	if (typeof navigator === "undefined") return false;
	const brands = navigator.userAgentData?.brands;
	if (brands?.length) return brands.some(({ brand }) => brand === "Chromium");
	return /(?:^|[^a-z])chrome\/\d+/i.test(navigator.userAgent);
}
/** Turn `auto` into a concrete mode. */
function resolveMode(mode) {
	if (mode !== "auto") return mode;
	return supportsSvgBackdropFilter() ? "svg" : "css";
}
// src/index.ts
const instances = /* @__PURE__ */ new WeakMap();
const live = /* @__PURE__ */ new Set();
const filters = new RefCache((entry) => entry.node.remove());
let filterSeq = 0;
let styleSeq = 0;
/**
* Options can arrive as CSS variables, and variables change at runtime: a
* theme toggle on `<html>`, an inline `--lg-refraction` on hover, a class
* that swaps them. None of that resizes the element, so watch for `style` and
* `class` edits on the element and on the document roots, and re-read.
*/
let styleObserver = null;
let refreshQueued = false;
function watchStyles(element) {
	if (typeof MutationObserver === "undefined") return;
	if (!styleObserver) {
		styleObserver = new MutationObserver(queueRefresh);
		for (const root of [document.documentElement, document.body]) if (root) styleObserver.observe(root, {
			attributes: true,
			attributeFilter: ["style", "class"]
		});
	}
	styleObserver.observe(element, {
		attributes: true,
		attributeFilter: ["style", "class"]
	});
}
function queueRefresh() {
	if (refreshQueued) return;
	refreshQueued = true;
	queueMicrotask(() => {
		refreshQueued = false;
		for (const piece of live) piece.refresh();
	});
}
function buildFilterEntry(o, width, height) {
	const maps = renderMaps(o, width, height);
	const node = buildFilter({
		width,
		height,
		maps,
		blur: o.blur,
		saturation: o.saturation,
		brightness: o.brightness,
		specularChroma: o.specular?.chroma ?? 0
	});
	const id = `liquid-glass-filter-${++filterSeq}`;
	node.setAttribute("id", id);
	mountFilter(node);
	return {
		id,
		node,
		maps
	};
}
function cacheKey(o, width, height) {
	return JSON.stringify([
		width.toFixed(2),
		height.toFixed(2),
		o
	]);
}
/**
* `url(#id)` resolves against the document base, which a `<base href>` moves
* off the page. In that case spell the filter URL out in full.
*/
function filterUrl(id) {
	if (!document.querySelector("base[href]")) return `#${id}`;
	return `${location.href.split("#")[0]}#${id}`;
}
/** What browsers without SVG backdrop filters get: plain frosted glass. */
function frost(o) {
	const value = `blur(${o.blur}px) saturate(${o.saturation})`;
	return `-webkit-backdrop-filter:${value};backdrop-filter:${value};`;
}
var GlassPiece = class {
	constructor(element, options) {
		_defineProperty(this, "element", void 0);
		_defineProperty(this, "mode", "css");
		_defineProperty(this, "filterId", null);
		_defineProperty(this, "options", void 0);
		_defineProperty(this, "observer", null);
		_defineProperty(this, "styleId", void 0);
		_defineProperty(this, "lease", null);
		_defineProperty(this, "filterKey", null);
		_defineProperty(this, "css", null);
		_defineProperty(this, "detachTimer", null);
		this.element = element;
		this.options = { ...options };
		this.styleId = `liquid-glass-${++styleSeq}`;
		if (typeof ResizeObserver !== "undefined") {
			this.observer = new ResizeObserver(() => this.render());
			this.observer.observe(element);
		}
		instances.set(element, this);
		live.add(this);
		watchStyles(element);
		this.render();
	}
	/** Re-measure and re-read the options. Cheap when nothing changed: the same filter is reused. */
	refresh() {
		this.render();
	}
	update(options) {
		this.setOptions({
			...this.options,
			...options
		});
	}
	setOptions(options) {
		this.options = { ...options };
		this.render();
	}
	destroy() {
		this.clearFilter();
		this.element.removeAttribute("data-liquid-glass-id");
		this.element.removeAttribute("data-liquid-glass-mode");
		this.observer?.disconnect();
		if (this.detachTimer !== null) clearTimeout(this.detachTimer);
		live.delete(this);
		instances.delete(this.element);
	}
	clearFilter() {
		this.lease?.release();
		this.lease = null;
		this.filterKey = null;
		this.filterId = null;
		if (this.css !== null) setRule(this.styleId, null);
		this.css = null;
	}
	/** Take the filter for `key`, letting go of the previous one. */
	swapFilter(key, o, width, height) {
		const lease = filters.acquire(key, () => buildFilterEntry(o, width, height));
		this.clearFilter();
		this.lease = lease;
		this.filterKey = key;
		return lease.value;
	}
	apply(css, mode) {
		this.mode = mode;
		if (this.css !== css) {
			this.css = css;
			setRule(this.styleId, css);
		}
		this.element.setAttribute("data-liquid-glass-id", this.styleId);
		this.element.setAttribute("data-liquid-glass-mode", mode);
	}
	render() {
		if (!this.element.isConnected) {
			this.clearFilter();
			this.detachTimer ?? (this.detachTimer = setTimeout(() => {
				if (!this.element.isConnected) this.destroy();
			}, 1e3));
			return;
		}
		if (this.detachTimer !== null) {
			clearTimeout(this.detachTimer);
			this.detachTimer = null;
		}
		const { width, height } = this.element.getBoundingClientRect();
		if (width < 1 || height < 1) {
			this.clearFilter();
			return;
		}
		const o = resolveOptions(this.element, this.options, {
			width,
			height
		});
		if (resolveMode(o.mode) === "css") {
			this.clearFilter();
			this.apply(frost(o), "css");
			return;
		}
		const key = cacheKey(o, width, height);
		const entry = key === this.filterKey && this.lease ? this.lease.value : this.swapFilter(key, o, width, height);
		this.filterId = entry.id;
		const url = `url("${filterUrl(entry.id)}")`;
		this.apply(`${frost(o)}-webkit-backdrop-filter:${url};backdrop-filter:${url};`, "svg");
	}
};
/**
* Turn an element into liquid glass.
*
* Does nothing on the server. Calling it again on the same element updates the
* existing piece instead of creating a second one.
*
* @param target a CSS selector or an element
* @param options per-element options; CSS variables (`--lg-*`) fill the gaps
* @returns the piece, or `null` when the target was not found
*/
function liquidGlass(target, options = {}) {
	if (typeof document === "undefined") return null;
	const element = typeof target === "string" ? document.querySelector(target) : target ?? null;
	if (!element) return null;
	const existing = instances.get(element);
	if (existing) {
		existing.update(options);
		return existing;
	}
	return new GlassPiece(element, options);
}
/** The piece bound to an element, if any. */
function getLiquidGlass(element) {
	return instances.get(element) ?? null;
}
/** Number of SVG filters currently alive (pieces that share settings share a filter). */
function filterCount() {
	return filters.size;
}
export { injectBase as a, supportsSvgBackdropFilter as i, getLiquidGlass as n, _defineProperty as o, liquidGlass as r, filterCount as t };
