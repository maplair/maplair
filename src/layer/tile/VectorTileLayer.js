import {GridLayer} from './GridLayer.js';
import * as Util from '../../core/Util.js';
import {Point} from '../../geometry/Point.js';
import {decodeMVT} from './MVT.js';
/** @import {GridLayerOptions} from './GridLayer.js' */
/** @import {TileCoords, TileLoader} from './TileLayer.js' */
/** @import {VectorTileFeature} from './MVT.js' */
/** @import {PathOptions} from '../vector/Path.js' */
/** @import {PointExpression} from '../../geometry/Point.js' */

/**
 * The style of a feature of a `VectorTileLayer`: the options of a `Path` (`stroke`, `color`,
 * `weight`, `opacity`, `lineCap`, `lineJoin`, `dashArray`, `dashOffset`, `fill`,
 * `fillColor`, `fillOpacity`, `fillRule`), and:
 * @typedef {PathOptions & {radius?: number, zIndex?: number}} VectorTileStyle
 * @property {number} [radius=4] The radius of points, in pixels.
 * @property {number} [zIndex=0] Features with a higher `zIndex` are drawn above the others.
 */

/**
 * A function returning the style of a feature, or `null`/`undefined`/`false` to not draw it.
 * @callback VectorTileStyleFunction
 * @param {VectorTileFeature} feature
 * @param {number} zoom The zoom of the tile.
 * @returns {VectorTileStyle|null|undefined|false}
 */

/**
 * Options of `VectorTileLayer`.
 * @typedef {object} VectorTileLayerOptions
 * @property {VectorTileStyle|VectorTileStyleFunction} [style] The style of the features: the
 * same for all, or a function of the feature (with its `layer` name and `properties`), not
 * drawing it for `null`/`undefined`/`false`. By default, all features are drawn in the
 * default style of paths.
 * @property {number} [maxDataZoom] The maximum zoom of the tiles of the source. Above it, the
 * features of the tile at `maxDataZoom` are drawn (overzoomed), sharp at any zoom.
 * @property {RequestInit|null} [fetchOptions=null] The options of the
 * [`fetch()`](https://developer.mozilla.org/docs/Web/API/Window/fetch) of the tiles from the
 * URL template, e.g. `{headers: {Authorization: 'Bearer …'}}`.
 * @property {TileLoader|null} [loadTile=null] If set, the tiles are loaded by this function
 * instead of from the URL template, e.g. from a [PMTiles](https://github.com/protomaps/PMTiles)
 * archive, see the `loadTile` option of `TileLayer`. It resolves to the data of the tile (an
 * `ArrayBuffer`, typed array or `Blob`, also gzipped), or to `null`/`undefined` for an empty tile.
 * @property {number} [tolerance=3] How many pixels next to points and lines
 * [`getFeaturesAt()`](#vectortilelayer-getfeaturesat) finds them.
 * @extends GridLayerOptions
 */

const defaultStyle = {
	stroke: true,
	color: '#3388ff',
	weight: 3,
	opacity: 1,
	lineCap: 'round',
	lineJoin: 'round',
	dashArray: null,
	dashOffset: null,
	fill: true,
	fillColor: null,
	fillOpacity: 0.2,
	fillRule: 'evenodd',
	radius: 4,
	zIndex: 0
};

const dashSeparatorRe = /[\s,]+/;

/**
 * A tile layer drawing the features of [vector tiles](https://github.com/mapbox/vector-tile-spec)
 * (Mapbox Vector Tiles, MVT) on canvases, styled by a function of the features: points, lines
 * and polygons, without labels or style specifications. The tiles are loaded from a URL template
 * (with `{x}`, `{y}` and `{z}`, see `TileLayer`) or with a `loadTile` function, e.g. from a
 * [PMTiles](https://github.com/protomaps/PMTiles) archive. [`setStyle()`](#vectortilelayer-setstyle)
 * and [`repaint()`](#vectortilelayer-repaint) draw the tiles again without loading them, and
 * [`getFeaturesAt()`](#vectortilelayer-getfeaturesat) finds the features at a point.
 *
 * An optional module: `import {VectorTileLayer} from 'maplair/vector-tiles'`, decoding the tiles
 * with [pbf](https://github.com/mapbox/pbf).
 *
 * @example
 * ```js
 * import {VectorTileLayer} from 'maplair/vector-tiles';
 * import {PMTiles} from 'pmtiles';
 *
 * const archive = new PMTiles('https://example.com/regions.pmtiles');
 * const regions = new VectorTileLayer(null, {
 * 	async loadTile({x, y, z}, signal) {
 * 		return (await archive.getZxy(z, x, y, signal))?.data;
 * 	},
 * 	maxDataZoom: 10,
 * 	style: feature => feature.layer === 'regions' && {color: '#333', weight: 1, fillColor: feature.properties.color, fillOpacity: 0.5}
 * }).addTo(map);
 *
 * map.on('click', (e) => {
 * 	const [feature] = regions.getFeaturesAt(e.containerPoint);
 * 	if (feature) { map.openPopup(feature.properties.name, e.latlng); }
 * });
 * ```
 */
export class VectorTileLayer extends GridLayer {

	static defaultOptions = {
		style: undefined,
		maxDataZoom: undefined,
		fetchOptions: null,
		loadTile: null,
		tolerance: 3
	};

	/**
	 * Creates a vector tile layer given a URL template (or `null` with the `loadTile` option).
	 * @param {string|null} url
	 * @param {VectorTileLayerOptions & Record<string, unknown>} [options] The options, and the
	 * values of custom keys of the URL template.
	 */
	constructor(url, options) {
		super(options);
		Util.setOptions(this, options);
		this._url = url;
		// the drawing state of the tiles, by tile element
		this._tileStates = new WeakMap();
		// the loading or loaded data of the tiles of the source, shared by overzoomed tiles
		this._data = new Map();
		this.on('tileunload', this._onTileUnload, this);
		this.callInitHooks(VectorTileLayer);
	}

	/**
	 * Returns the map events the layer listens to, see `Layer`.
	 * @returns {Record<string, Function>}
	 */
	getEvents() {
		const events = super.getEvents();
		events.pixelratiochange = this.repaint;
		return events;
	}

	/**
	 * Changes the [style](#vectortilelayeroptions-style) and draws the tiles again, without
	 * loading them.
	 * @param {VectorTileStyle|VectorTileStyleFunction} style
	 * @returns {this}
	 */
	setStyle(style) {
		this.options.style = style;
		return this.repaint();
	}

	/**
	 * Draws the loaded tiles again, without loading them, e.g. after a change of what the
	 * style function depends on.
	 * @returns {this}
	 */
	repaint() {
		for (const tile of Object.values(this._tiles ?? {})) {
			for (const el of [tile.el, tile.stale]) {
				const state = el && this._tileStates.get(el);
				if (state?.features) { this._drawTile(el, state); }
			}
		}
		return this;
	}

	/**
	 * Loads all the tiles again, see [`GridLayer.redraw()`](#gridlayer-redraw).
	 * @returns {this}
	 */
	redraw() {
		// the tiles still shown until replaced keep their data, the new tiles load it again
		this._data.clear();
		return super.redraw();
	}

	/**
	 * Returns the drawn features at the given point (relative to the map container), topmost
	 * first: the polygons containing it, and the lines and points within
	 * [`tolerance`](#vectortilelayeroptions-tolerance) pixels.
	 * @param {PointExpression} point
	 * @returns {VectorTileFeature[]}
	 */
	getFeaturesAt(point) {
		const map = this._map,
		z = this._tileZoom;
		if (!map || z === undefined) { return []; }

		const pixel = map.project(map.containerPointToLatLng(point), z),
		size = this.getTileSize(),
		coords = pixel.unscaleBy(size).floor();
		coords.z = z;
		const tile = this._tiles[this._tileCoordsToKey(coords)],
		state = tile && this._tileStates.get(tile.el);
		if (!state?.drawn) { return []; }

		// the point within the tile, from 0 to 1
		const tx = pixel.x / size.x - coords.x,
		ty = pixel.y / size.y - coords.y,
		result = [];

		for (let i = state.drawn.length - 1; i >= 0; i--) {
			const {feature, style} = state.drawn[i],
			// tile coordinates of the feature per pixel
			unit = feature.extent / (size.x * state.k),
			x = (tx + state.ox) / state.k * feature.extent,
			y = (ty + state.oy) / state.k * feature.extent;
			if (hitFeature(feature, style, x, y, unit, this.options.tolerance)) {
				result.push(feature);
			}
		}
		return result;
	}

	/**
	 * Called only internally, creates the canvas of a tile and draws its features once loaded.
	 * @param {Point} coords
	 * @param {(error: any, tile: HTMLElement) => void} done
	 * @returns {HTMLCanvasElement}
	 */
	createTile(coords, done) {
		const tile = document.createElement('canvas'),
		{maxDataZoom} = this.options,
		dz = maxDataZoom === undefined ? coords.z : Math.min(coords.z, maxDataZoom),
		k = 2 ** (coords.z - dz),
		x = Math.floor(coords.x / k),
		y = Math.floor(coords.y / k),
		key = `${x}:${y}:${dz}`;

		// an overzoomed tile shows the part (ox, oy) of the k×k parts of the source tile
		const state = {k, ox: coords.x - x * k, oy: coords.y - y * k, z: coords.z, key, features: null, drawn: null};
		this._tileStates.set(tile, state);

		let entry = this._data.get(key);
		if (!entry) {
			const controller = new AbortController();
			entry = {controller, users: 0, features: this._loadFeatures({x, y, z: dz}, controller.signal)};
			this._data.set(key, entry);
			// a failed tile is loaded again when needed again
			entry.features.catch(() => { if (this._data.get(key) === entry) { this._data.delete(key); } });
		}
		entry.users++;
		state.entry = entry;

		entry.features.then((features) => {
			if (state.entry !== entry) { return; }
			state.features = features;
			this._drawTile(tile, state);
			done(null, tile);
		}, (error) => {
			if (state.entry === entry && !entry.controller.signal.aborted) { done(error, tile); }
		});

		return tile;
	}

	// Loads and decodes the features of a tile of the source.
	async _loadFeatures(coords, signal) {
		let data;
		if (this.options.loadTile) {
			data = await this.options.loadTile(coords, signal);
		} else {
			const url = Util.template(this._url, Object.assign(Object.create(this.options), coords)),
			response = await fetch(url, {signal, ...this.options.fetchOptions});
			if (!response.ok) {
				throw new Error(`Failed to load the tile ${url}: HTTP ${response.status}`);
			}
			data = await response.arrayBuffer();
		}
		if (data == null) { return []; }
		if (data instanceof Blob) { data = await data.arrayBuffer(); }
		let bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data);
		if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
			const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
			bytes = new Uint8Array(await new Response(stream).arrayBuffer());
		}
		return decodeMVT(bytes);
	}

	_onTileUnload({tile}) {
		const state = this._tileStates.get(tile),
		entry = state?.entry;
		if (!entry) { return; }
		state.entry = undefined;
		if (--entry.users > 0) { return; }
		// no other tile needs the data: stop loading it, and load it again when needed again
		if (this._data.get(state.key) === entry) { this._data.delete(state.key); }
		entry.controller.abort();
	}

	_getStyle(feature, zoom) {
		const style = this.options.style,
		result = typeof style === 'function' ? style(feature, zoom) : style ?? {};
		return result ? {...defaultStyle, ...result} : undefined;
	}

	_drawTile(tile, state) {
		const size = this.getTileSize(),
		ratio = window.devicePixelRatio || 1,
		width = Math.round(size.x * ratio),
		height = Math.round(size.y * ratio);
		if (tile.width !== width || tile.height !== height) {
			tile.width = width;
			tile.height = height;
		} else {
			tile.getContext('2d').clearRect(0, 0, width, height);
		}
		const ctx = tile.getContext('2d');

		const drawn = [];
		for (const feature of state.features) {
			const style = this._getStyle(feature, state.z);
			if (style) { drawn.push({feature, style}); }
		}
		if (drawn.some(d => d.style.zIndex)) {
			drawn.sort((a, b) => a.style.zIndex - b.style.zIndex);
		}
		state.drawn = drawn;

		for (const {feature, style} of drawn) {
			// from tile coordinates of the feature to canvas pixels
			const sx = width * state.k / feature.extent,
			sy = height * state.k / feature.extent,
			dx = -state.ox * width,
			dy = -state.oy * height;

			ctx.beginPath();
			for (const part of feature.geometry) {
				if (feature.type === 1) {
					const r = style.radius * ratio;
					for (let i = 0; i < part.length; i += 2) {
						const x = part[i] * sx + dx, y = part[i + 1] * sy + dy;
						ctx.moveTo(x + r, y);
						ctx.arc(x, y, r, 0, Math.PI * 2);
					}
				} else {
					ctx.moveTo(part[0] * sx + dx, part[1] * sy + dy);
					for (let i = 2; i < part.length; i += 2) {
						ctx.lineTo(part[i] * sx + dx, part[i + 1] * sy + dy);
					}
					if (feature.type === 3) { ctx.closePath(); }
				}
			}
			fillStroke(ctx, style, feature.type, ratio);
		}
	}
}

function fillStroke(ctx, style, type, ratio) {
	if (style.fill && type !== 2) {
		ctx.globalAlpha = style.fillOpacity;
		ctx.fillStyle = style.fillColor ?? style.color;
		ctx.fill(style.fillRule || 'evenodd');
	}
	if (style.stroke && +style.weight !== 0) {
		const dashArray = typeof style.dashArray === 'string' ? style.dashArray.split(dashSeparatorRe).map(Number) : style.dashArray;
		ctx.setLineDash((dashArray ?? []).map(d => d * ratio));
		ctx.lineDashOffset = Number(style.dashOffset ?? 0) * ratio;
		ctx.globalAlpha = style.opacity;
		ctx.lineWidth = style.weight * ratio;
		ctx.strokeStyle = style.color;
		ctx.lineCap = style.lineCap;
		ctx.lineJoin = style.lineJoin;
		ctx.stroke();
	}
}

// Whether the point (x, y) hits the feature, in tile coordinates, with `unit` tile coordinates per pixel.
function hitFeature(feature, style, x, y, unit, tolerance) {
	const stroke = style.stroke && +style.weight !== 0 ? style.weight / 2 : 0;
	if (feature.type === 1) {
		const r = (style.radius + stroke + tolerance) * unit;
		return feature.geometry.some((part) => {
			for (let i = 0; i < part.length; i += 2) {
				if ((part[i] - x) ** 2 + (part[i + 1] - y) ** 2 <= r * r) { return true; }
			}
			return false;
		});
	}
	if (feature.type === 3 && style.fill && containsPoint(feature.geometry, x, y, style.fillRule)) {
		return true;
	}
	const d = (stroke + (feature.type === 2 ? tolerance : 0)) * unit;
	return d > 0 && (feature.type === 2 || style.stroke) && nearLines(feature.geometry, x, y, d, feature.type === 3);
}

// Whether the rings contain the point, by the even-odd or nonzero rule.
function containsPoint(rings, x, y, fillRule) {
	let crossings = 0, winding = 0;
	for (const ring of rings) {
		const n = ring.length;
		for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
			const x1 = ring[j], y1 = ring[j + 1], x2 = ring[i], y2 = ring[i + 1];
			if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) {
				crossings++;
				winding += y2 > y1 ? 1 : -1;
			}
		}
	}
	return fillRule === 'nonzero' ? winding !== 0 : crossings % 2 === 1;
}

// Whether the point is within the distance `d` of the lines (or closed rings).
function nearLines(lines, x, y, d, closed) {
	const p = new Point(x, y), d2 = d * d;
	for (const line of lines) {
		const n = line.length;
		for (let i = closed ? 0 : 2, j = closed ? n - 2 : 0; i < n; j = i, i += 2) {
			if (segmentDistanceSq(p, line[j], line[j + 1], line[i], line[i + 1]) <= d2) { return true; }
		}
	}
	return false;
}

function segmentDistanceSq(p, x1, y1, x2, y2) {
	let dx = x2 - x1, dy = y2 - y1, x = x1, y = y1;
	if (dx !== 0 || dy !== 0) {
		const t = Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.y - y1) * dy) / (dx * dx + dy * dy)));
		x += dx * t;
		y += dy * t;
	}
	dx = p.x - x;
	dy = p.y - y;
	return dx * dx + dy * dy;
}
