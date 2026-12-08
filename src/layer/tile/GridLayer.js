import {Layer} from '../Layer.js';
import * as Util from '../../core/Util.js';
import * as DomUtil from '../../dom/DomUtil.js';
import {Point} from '../../geometry/Point.js';
import {Bounds} from '../../geometry/Bounds.js';
import {LatLngBounds} from '../../geo/LatLngBounds.js';
/** @import {LatLngBoundsExpression} from '../../geo/LatLngBounds.js' */
/** @import {MaplairMap} from '../../map/Map.js' */
/** @import {MaplairEvent, TileEvent, TileErrorEvent} from '../../core/Events.js' */
/** @import {LayerOptions} from '../Layer.js' */

/**
 * Options of `GridLayer`.
 * @typedef {object} GridLayerOptions
 * @property {number|Point} [tileSize=256] Width and height of tiles in the grid. Use a
 * number if width and height are equal, or `Point(width, height)` otherwise.
 * @property {number} [opacity=1] Opacity of the tiles. Can be used in the `createTile()`
 * function.
 * @property {string|null} [placeholder=null] A CSS
 * [`background`](https://developer.mozilla.org/docs/Web/CSS/background) shown in place
 * of tiles while they are loading, e.g. `'#ddd'` or
 * `'url(loading.svg) center no-repeat #eee'`. Tiles with a placeholder appear without
 * fading in.
 * @property {boolean} [updateWhenIdle=false] Load new tiles only when panning ends.
 * @property {boolean} [updateWhenZooming=true] By default, a smooth zoom animation
 * (during a [pinch zoom](#map-pinchzoom) or a [`flyTo()`](#map-flyto)) will update grid
 * layers every integer zoom level. Setting this option to `false` will update the grid
 * layer only when the smooth animation ends.
 * @property {number} [updateInterval=200] Tiles will not update more than once every
 * `updateInterval` milliseconds when panning.
 * @property {number} [zIndex=1] The explicit zIndex of the tile layer.
 * @property {LatLngBoundsExpression|null} [bounds=null] If set, tiles will only be
 * loaded inside the set `LatLngBounds`.
 * @property {number} [minZoom=0] The minimum zoom level down to which this layer will
 * be displayed (inclusive).
 * @property {number} [maxZoom] The maximum zoom level up to which this layer will be
 * displayed (inclusive).
 * @property {number} [maxNativeZoom] Maximum zoom number the tile source has available.
 * If it is specified, the tiles on all zoom levels higher than `maxNativeZoom` will be
 * loaded from `maxNativeZoom` level and auto-scaled.
 * @property {number} [minNativeZoom] Minimum zoom number the tile source has available.
 * If it is specified, the tiles on all zoom levels lower than `minNativeZoom` will be
 * loaded from `minNativeZoom` level and auto-scaled. Each zoom level below `minNativeZoom`
 * loads 4 times as many tiles, so set `minZoom` to limit how far out the layer is shown.
 * @property {boolean} [ceilZoom=false] Whether to load the tiles of the next zoom level
 * at fractional zooms (e.g. 3 at zoom 2.2) instead of the nearest one, so that tiles are
 * never scaled up, which keeps them sharp but loads up to four times as many.
 * @property {boolean} [noWrap=false] Whether the layer is wrapped around the
 * antimeridian. If `true`, the GridLayer will only be displayed once at low zoom
 * levels. Has no effect when the [map CRS](#maplairmapoptions-crs) doesn't wrap around.
 * Can be used in combination with [`bounds`](#gridlayeroptions-bounds) to prevent
 * requesting tiles outside the CRS limits.
 * @property {string} [pane='tilePane'] `Map pane` where the grid layer will be added.
 * @property {string} [className=''] A custom class name to assign to the tile layer.
 * Empty by default.
 * @property {boolean} [pixelated=false] Whether to scale the tiles with
 * nearest-neighbour interpolation (`image-rendering: pixelated`) instead of smoothing
 * them, so that their pixels stay crisp, e.g. while zooming or beyond `maxNativeZoom`.
 * Useful for raster data, pixel art or scientific imagery.
 * @property {string|null} [blendMode=null] How the grid layer blends with the layers below it in its
 * pane, a CSS [`mix-blend-mode`](https://developer.mozilla.org/docs/Web/CSS/mix-blend-mode),
 * e.g. `'multiply'` to darken a colored overlay with the relief of a basemap.
 * @property {number} [keepBuffer=2] When panning the map, keep this many rows and
 * columns of tiles before unloading them.
 * @extends LayerOptions
 */

/**
 * The callback of asynchronous `createTile()`, to be called with an error (or `null`)
 * and the tile when the tile has finished loading and drawing.
 * @typedef {(error: any, tile: HTMLElement) => void} TileDoneCallback
 */

/**
 * Generic class for handling a tiled grid of HTML elements, and the base class of all
 * tile layers. To show map tiles from a URL, use `TileLayer` (or `WMSTileLayer`).
 * Extend `GridLayer` to create a tiled grid of your own elements like `<canvas>`,
 * `<img>` or `<div>`; it handles creating and animating them for you.
 *
 * Layers extending `GridLayer` shall reimplement the [`createTile()`](#gridlayer-createtile)
 * method.
 *
 * @example
 * ### Synchronous usage
 *
 * To create a custom layer, extend GridLayer and implement the `createTile()` method,
 * which will be passed a `Point` object with the `x`, `y`, and `z` (zoom level)
 * coordinates to draw your tile.
 *
 * ```js
 * class CanvasLayer extends GridLayer {
 *     createTile(coords) {
 *         // create a <canvas> element for drawing
 *         const tile = DomUtil.create('canvas', 'maplair-tile');
 *
 *         // setup tile width and height according to the options
 *         const size = this.getTileSize();
 *         tile.width = size.x;
 *         tile.height = size.y;
 *
 *         // get a canvas context and draw something on it using coords.x, coords.y and coords.z
 *         const ctx = tile.getContext('2d');
 *
 *         // return the tile so it can be rendered on screen
 *         return tile;
 *     }
 * }
 * ```
 *
 * @example
 * ### Asynchronous usage
 *
 * Tile creation can also be asynchronous, this is useful when using a third-party
 * drawing library. Once the tile is finished drawing it can be passed to the `done()`
 * callback.
 *
 * ```js
 * class CanvasLayer extends GridLayer {
 *     createTile(coords, done) {
 *         const error;
 *
 *         // create a <canvas> element for drawing
 *         const tile = DomUtil.create('canvas', 'maplair-tile');
 *
 *         // setup tile width and height according to the options
 *         const size = this.getTileSize();
 *         tile.width = size.x;
 *         tile.height = size.y;
 *
 *         // draw something asynchronously and pass the tile to the done() callback
 *         setTimeout(function() {
 *             done(error, tile);
 *         }, 1000);
 *
 *         return tile;
 *     }
 * }
 * ```
 *
 * @fires loading {MaplairEvent} Fired when the grid layer starts loading tiles.
 * @fires tileunload {TileEvent} Fired when a tile is removed (e.g. when a tile goes off
 * the screen).
 * @fires tileloadstart {TileEvent} Fired when a tile is requested and starts loading.
 * Register the listener before adding the layer to the map to receive events for the initial tiles.
 * @fires tileerror {TileErrorEvent} Fired when there is an error loading a tile.
 * @fires tileload {TileEvent} Fired when a tile loads.
 * @fires load {MaplairEvent} Fired when the grid layer loaded all visible tiles.
 */
export class GridLayer extends Layer {

	static defaultOptions = {
		tileSize: 256,
		opacity: 1,
		placeholder: null,
		updateWhenIdle: false,
		updateWhenZooming: true,
		updateInterval: 200,
		zIndex: 1,
		bounds: null,
		minZoom: 0,
		maxZoom: undefined,
		maxNativeZoom: undefined,
		minNativeZoom: undefined,
		ceilZoom: false,
		noWrap: false,
		pane: 'tilePane',
		className: '',
		pixelated: false,
		blendMode: null,
		keepBuffer: 2
	};

	/**
	 * Creates a new instance of GridLayer with the supplied options.
	 * @param {GridLayerOptions} [options]
	 */
	constructor(options) {
		super();
		Util.setOptions(this, options);

		this.callInitHooks(GridLayer);
	}

	/**
	 * Creates the container of the tiles and loads the tiles.
	 * @overload
	 * @param {MaplairMap} map
	 * @returns {void}
	 */
	onAdd() {
		this._initContainer();

		this._levels = {};
		this._tiles = {};

		this._resetView(); // implicit _update() call
	}

	/**
	 * Registers the zoom limits of the layer on the map.
	 * @param {MaplairMap} map
	 */
	beforeAdd(map) {
		map._addZoomLimit(this);
	}

	/**
	 * Removes the tiles from the map.
	 * @param {MaplairMap} map
	 */
	onRemove(map) {
		this._removeAllTiles();
		this._container.remove();
		map._removeZoomLimit(this);
		this._container = null;
		this._tileZoom = undefined;
		// the removed tiles won't finish loading, and adding the layer back has to fire `loading` again
		this._loading = false;
		cancelAnimationFrame(this._fadePruneFrame);
		this._fadePruneFrame = 0;
	}

	/**
	 * Brings the tile layer to the top of all tile layers.
	 * @returns {this}
	 */
	bringToFront() {
		if (this._map) {
			DomUtil.toFront(this._container);
			this._setAutoZIndex(Math.max);
		}
		return this;
	}

	/**
	 * Brings the tile layer to the bottom of all tile layers.
	 * @returns {this}
	 */
	bringToBack() {
		if (this._map) {
			DomUtil.toBack(this._container);
			this._setAutoZIndex(Math.min);
		}
		return this;
	}

	/**
	 * Returns the HTML element that contains the tiles for this layer.
	 * @returns {HTMLElement}
	 */
	getContainer() {
		return this._container;
	}

	/**
	 * Changes the [opacity](#gridlayeroptions-opacity) of the grid layer.
	 * @param {number} opacity
	 * @returns {this}
	 */
	setOpacity(opacity) {
		this.options.opacity = opacity;
		this._updateOpacity();
		return this;
	}

	/**
	 * Changes the [blend mode](#gridlayeroptions-blendmode) of the grid layer.
	 * @param {string|null} blendMode
	 * @returns {this}
	 */
	setBlendMode(blendMode) {
		this.options.blendMode = blendMode;
		this._updateBlendMode();
		return this;
	}

	/**
	 * Changes the [zIndex](#gridlayeroptions-zindex) of the grid layer.
	 * @param {number} zIndex
	 * @returns {this}
	 */
	setZIndex(zIndex) {
		this.options.zIndex = zIndex;
		this._updateZIndex();

		return this;
	}

	/**
	 * Returns `true` if any tile in the grid layer has not finished loading.
	 * @returns {boolean}
	 */
	isLoading() {
		return !!this._loading;
	}

	/**
	 * Requests all the tiles again, e.g. of live data, the same as [`redraw`](#gridlayer-redraw).
	 * Note that the browser may answer requests of the same URL from its cache.
	 * @returns {this}
	 */
	refresh() {
		return this.redraw();
	}

	/**
	 * Causes the layer to request all the tiles again. The old tiles stay on screen until
	 * the new ones replace them.
	 * @returns {this}
	 */
	redraw() {
		if (this._map) {
			const tileZoom = this._getTileZoom(this._map.getZoom()),
			stale = {};

			for (const [key, tile] of Object.entries(this._tiles)) {
				// on repeated redraws, the tile that's on screen is the stale one until the newer tile loads
				if (tile.stale) {
					stale[key] = {el: tile.stale, coords: tile.coords};
					tile.stale = undefined;
				} else if (tile.loaded && tile.coords.z === tileZoom) {
					stale[key] = tile;
					delete this._tiles[key];
				}
			}
			this._removeAllTiles();

			if (tileZoom !== this._tileZoom) {
				this._tileZoom = tileZoom;
				this._updateLevels();
			}
			this._update();

			for (const [key, {el, coords}] of Object.entries(stale)) {
				const tile = this._tiles[key];
				if (tile && !tile.active) {
					tile.stale = el;
				} else {
					el.remove();
					this.fire('tileunload', {tile: el, coords});
				}
			}
		}
		return this;
	}

	/**
	 * Returns the map events the layer listens to, see `Layer`.
	 * @returns {Record<string, Function>}
	 */
	getEvents() {
		const events = {
			viewprereset: this._invalidateAll,
			viewreset: this._resetView,
			zoom: this._resetView,
			moveend: this._onMoveEnd,
			worldcopyjump: this._onWorldCopyJump,
			zoomanim: this._animateZoom
		};

		if (!this.options.updateWhenIdle) {
			// update tiles on move, but not more often than once per given interval
			if (!this._onMove) {
				this._onMove = Util.throttle(this._onMoveEnd, this.options.updateInterval, this);
			}

			events.move = this._onMove;
		}

		return events;
	}

	/**
	 * Called only internally, must be overridden by classes extending `GridLayer`.
	 * Returns the `HTMLElement` corresponding to the given `coords`. If the `done` callback
	 * is specified, it must be called when the tile has finished loading and drawing.
	 * @group Extension methods
	 * @overload
	 * @param {Point} coords The `x`, `y` and `z` (zoom level) coordinates of the tile.
	 * @param {TileDoneCallback} [done]
	 * @returns {HTMLElement}
	 */
	// without parameters: `createTile.length` tells whether a subclass creates tiles
	// asynchronously, see `_addTile()`
	createTile() {
		return document.createElement('div');
	}

	/**
	 * Normalizes the [tileSize option](#gridlayeroptions-tilesize) into a point. Used by
	 * the `createTile()` method.
	 * @returns {Point}
	 */
	getTileSize() {
		const s = this.options.tileSize;
		return s instanceof Point ? s : new Point(s, s);
	}

	_updateZIndex() {
		if (this._container && this.options.zIndex != null) {
			this._container.style.zIndex = `${this.options.zIndex}`;
		}
	}

	_setAutoZIndex(compare) {
		// go through all other layers of the same pane, set zIndex to max + 1 (front) or min - 1 (back)

		const layers = this.getPane().children;
		let edgeZIndex = -compare(-Infinity, Infinity); // -Infinity for max, Infinity for min

		for (const layer of layers) {
			const zIndex = layer.style.zIndex;

			if (layer !== this._container && zIndex) {
				edgeZIndex = compare(edgeZIndex, +zIndex);
			}
		}

		if (isFinite(edgeZIndex)) {
			this.options.zIndex = edgeZIndex + compare(-1, 1);
			this._updateZIndex();
		}
	}

	_updateOpacity() {
		if (!this._map) { return; }

		this._container.style.opacity = `${this.options.opacity}`;
	}

	_updateBlendMode() {
		if (this._container) {
			this._container.style.mixBlendMode = this.options.blendMode ?? '';
		}
	}

	_onOpaqueTile() {}

	_initContainer() {
		if (this._container) { return; }

		this._container = DomUtil.create('div', `maplair-layer maplair-zoom-animated ${this.options.className ?? ''}`);
		this._container.classList.toggle('maplair-pixelated', !!this.options.pixelated);
		this._updateZIndex();
		this._updateBlendMode();

		if (this.options.opacity < 1) {
			this._updateOpacity();
		}

		this.getPane().append(this._container);
	}

	_updateLevels() {

		const zoom = this._tileZoom,
		maxZoom = this.options.maxZoom;

		if (zoom === undefined) { return undefined; }

		for (let z of Object.keys(this._levels)) {
			z = Number(z);
			if (this._levels[z].el.children.length || z === zoom) {
				this._levels[z].el.style.zIndex = `${maxZoom - Math.abs(zoom - z)}`;
				this._onUpdateLevel(z);
			} else {
				this._removeLevel(z);
			}
		}

		let level = this._levels[zoom];
		const map = this._map;

		if (!level) {
			level = this._levels[zoom] = {};

			level.el = DomUtil.create('div', 'maplair-tile-container maplair-zoom-animated', this._container);
			level.el.style.zIndex = `${maxZoom}`;

			level.origin = map.project(map.unproject(map.getPixelOrigin()), zoom).round();
			level.zoom = zoom;

			this._setZoomTransform(level, map.getCenter(), map.getZoom());

			this._onCreateLevel(level);
		}

		this._level = level;

		return level;
	}

	_removeLevel(z) {
		this._levels[z].el.remove();
		this._removeTilesAtZoom(z);
		this._onRemoveLevel(z);
		delete this._levels[z];
	}

	_onUpdateLevel() {}

	_onRemoveLevel() {}

	_onCreateLevel() {}

	_pruneTiles() {
		if (!this._map) {
			return;
		}

		if (this._getTileZoom(this._map.getZoom()) === undefined) {
			this._removeAllTiles();
			return;
		}

		for (const tile of Object.values(this._tiles)) {
			tile.retain = tile.current;
		}

		for (const tile of Object.values(this._tiles)) {
			if (tile.current && !tile.active) {
				const coords = tile.coords;
				if (!this._retainParent(coords.x, coords.y, coords.z, coords.z - 5)) {
					this._retainChildren(coords.x, coords.y, coords.z, coords.z + 2);
				}
			}
		}

		for (const [key, tile] of Object.entries(this._tiles)) {
			if (!tile.retain) {
				this._removeTile(key);
			}
		}

		for (const [z, level] of Object.entries(this._levels)) {
			if (!level.el.children.length && level !== this._level) { this._removeLevel(Number(z)); }
		}
	}

	_removeTilesAtZoom(zoom) {
		for (const [key, tile] of Object.entries(this._tiles)) {
			if (tile.coords.z === zoom) {
				this._removeTile(key);
			}
		}
	}

	_removeAllTiles() {
		for (const key of Object.keys(this._tiles)) {
			this._removeTile(key);
		}
	}

	_invalidateAll(e) {
		// a zoom without animation keeps the old levels until new tiles load, like the end of an animated one,
		// unless the view jumps somewhere else
		const map = this._map;
		if (e?.zoom !== undefined && e.zoom !== map.getZoom() && map.getBounds().contains(e.center)) { return; }

		for (const z of Object.keys(this._levels)) {
			this._levels[z].el.remove();
			this._onRemoveLevel(Number(z));
			delete this._levels[z];
		}
		this._removeAllTiles();

		this._tileZoom = undefined;
	}

	_retainParent(x, y, z, minZoom) {
		for (z--; z >= minZoom; z--) {
			x = Math.floor(x / 2);
			y = Math.floor(y / 2);
			if (this._retain(x, y, z)) { return true; }
		}
		return false;
	}

	_retainChildren(x, y, z, maxZoom) {
		for (let i = 2 * x; i < 2 * x + 2; i++) {
			for (let j = 2 * y; j < 2 * y + 2; j++) {
				if (!this._retain(i, j, z + 1) && z + 1 < maxZoom) {
					this._retainChildren(i, j, z + 1, maxZoom);
				}
			}
		}
	}

	// retains the tile if it's loaded; returns true if it's active, so there's no need to look further
	_retain(x, y, z) {
		const tile = this._tiles[this._tileCoordsToKey({x, y, z})];
		if (tile?.loaded) { tile.retain = true; }
		return tile?.active;
	}

	_resetView(e) {
		const animating = e && (e.pinch || e.flyTo || e.continuous);
		this._setView(this._map.getCenter(), this._map.getZoom(), animating, animating);
	}

	_animateZoom(e) {
		const map = this._map, center = map.getCenter(), zoom = map.getZoom(), scale = map.getZoomScale(e.zoom, zoom);

		this._setView(e.center, e.zoom, true, e.noUpdate);

		// the levels stay put and the container zooms as a whole, since a level created just now would only
		// transition after a forced style recalc, which covers every pending style change on the page
		this._setZoomTransforms(center, zoom);
		DomUtil.setTransform(this._container, map._getNewPixelOrigin(center, zoom).multiplyBy(scale)
			.subtract(map._getNewPixelOrigin(e.center, e.zoom)), scale);
	}

	// The zoom of the tiles for the map zoom `zoom`, or undefined outside of the
	// `minZoom` and `maxZoom` of the layer, also between levels.
	_getTileZoom(zoom) {
		const {minZoom, maxZoom = Infinity} = this.options;
		if (zoom < minZoom || zoom > maxZoom) { return undefined; }
		return this._clampZoom(this.options.ceilZoom ? Math.ceil(zoom) : Math.round(zoom));
	}

	_clampZoom(zoom) {
		const options = this.options;

		if (undefined !== options.minNativeZoom && zoom < options.minNativeZoom) {
			return options.minNativeZoom;
		}

		if (undefined !== options.maxNativeZoom && options.maxNativeZoom < zoom) {
			return options.maxNativeZoom;
		}

		return zoom;
	}

	_setView(center, zoom, noPrune, noUpdate) {
		// during a zoom, tiles are current for its target, so old tiles still on screen around it would be pruned;
		// pruning waits for the view to settle: a zoom without noPrune, or the moveend after the zoom
		this._noPrune = !!noPrune;

		const tileZoom = this._getTileZoom(zoom);

		const tileZoomChanged = this.options.updateWhenZooming && (tileZoom !== this._tileZoom);

		if (!noUpdate || tileZoomChanged) {

			this._tileZoom = tileZoom;

			this._abortLoading?.();

			this._updateLevels();
			this._resetGrid();

			if (tileZoom !== undefined) {
				this._update(center);
			}

			if (!noPrune) {
				this._pruneTiles();
			}
		}

		this._setZoomTransforms(center, zoom);
	}

	_setZoomTransforms(center, zoom) {
		if (this._container.style.transform) { this._container.style.transform = ''; }
		for (const level of Object.values(this._levels)) {
			this._setZoomTransform(level, center, zoom);
		}
	}

	_setZoomTransform(level, center, zoom) {
		const scale = this._map.getZoomScale(zoom, level.zoom),
		translate = level.origin.multiplyBy(scale).subtract(this._map._getNewPixelOrigin(center, zoom));

		// a scaled level is resampled anyway, and rounding where its origin lands would make its tiles away from the
		// origin jitter against the zoom motion
		if (scale === 1) { this._map._snapLayerPoint(translate); }

		DomUtil.setTransform(level.el, translate, scale);
	}

	_resetGrid() {
		const map = this._map,
		crs = map.options.crs,
		tileSize = this._tileSize = this.getTileSize(),
		tileZoom = this._tileZoom;

		const bounds = this._map.getPixelWorldBounds(this._tileZoom);
		if (bounds) {
			this._globalTileRange = this._pxBoundsToTileRange(bounds);
		}

		this._wrapX = crs.wrapLng && !this.options.noWrap && [
			Math.floor(map.project([0, crs.wrapLng[0]], tileZoom).x / tileSize.x),
			Math.ceil(map.project([0, crs.wrapLng[1]], tileZoom).x / tileSize.x)
		];
		this._wrapY = crs.wrapLat && !this.options.noWrap && [
			Math.floor(map.project([crs.wrapLat[0], 0], tileZoom).y / tileSize.y),
			Math.ceil(map.project([crs.wrapLat[1], 0], tileZoom).y / tileSize.y)
		];
	}

	/** @param {MaplairEvent} [e] */
	_onMoveEnd(e) {
		const map = this._map;
		if (!map || map._animatingZoom) { return; }

		// a zoom animation that ends at the same zoom (e.g. a pinch snapping back) fires no zoom event
		if (this._container.style.transform) { this._setZoomTransforms(map.getCenter(), map.getZoom()); }

		this._update();

		// also called on move, throttled
		if (e?.type === 'moveend' && this._noPrune) {
			this._noPrune = false;
			this._pruneTiles();
		}
	}

	_onWorldCopyJump({worlds}) {
		// noWrap tiles cannot be reused in another world copy.
		if (!this._wrapX) { return; }

		const tileSize = this.getTileSize(),
		tiles = {};

		for (const tile of Object.values(this._tiles)) {
			const {coords, el} = tile,
			dx = worlds * this._map.getPixelWorldBounds(coords.z).getSize().x;

			// tiles can't be shifted by a fraction of a column, so leave those to be reloaded
			if (dx % tileSize.x === 0) {
				coords.x -= dx / tileSize.x;
				const pos = DomUtil.getPosition(el).subtract([dx, 0]);
				DomUtil.setPosition(el, pos, true);
				if (tile.stale) { DomUtil.setPosition(tile.stale, pos, true); }
			}
			tiles[this._tileCoordsToKey(coords)] = tile;
		}

		this._tiles = tiles;
	}

	_getTiledPixelBounds(center) {
		const map = this._map,
		mapZoom = map._animatingZoom ? map._animateToZoom : map.getZoom(),
		scale = map.getZoomScale(mapZoom, this._tileZoom),
		pixelCenter = map.project(center, this._tileZoom).floor(),
		halfSize = map.getSize().divideBy(scale * 2);

		return new Bounds(pixelCenter.subtract(halfSize), pixelCenter.add(halfSize));
	}

	// Private method to load tiles in the grid's active zoom level according to map bounds
	_update(center) {
		const map = this._map;
		if (!map) { return; }
		const zoom = this._clampZoom(map._animatingZoom ? map._animateToZoom : map.getZoom());

		if (center === undefined) { center = map.getCenter(); }
		if (this._tileZoom === undefined) { return; }	// if out of minzoom/maxzoom

		const pixelBounds = this._getTiledPixelBounds(center),
		tileRange = this._pxBoundsToTileRange(pixelBounds),
		tileCenter = tileRange.getCenter(),
		queue = [],
		margin = this.options.keepBuffer,
		noPruneRange = new Bounds(tileRange.getBottomLeft().subtract([margin, -margin]),
			tileRange.getTopRight().add([margin, -margin]));

		// Sanity check: panic if the tile range contains Infinity somewhere.
		if (!(isFinite(tileRange.min.x) &&
		      isFinite(tileRange.min.y) &&
		      isFinite(tileRange.max.x) &&
		      isFinite(tileRange.max.y))) { throw new Error('Attempted to load an infinite number of tiles'); }

		for (const tile of Object.values(this._tiles)) {
			const c = tile.coords;
			if (c.z !== this._tileZoom || !noPruneRange.contains(new Point(c.x, c.y))) {
				tile.current = false;
			}
		}

		// _update just loads more tiles. If the tile zoom level differs too much
		// from the map's, let _setView reset levels and prune old tiles.
		if (Math.abs(zoom - this._tileZoom) > 1) { this._setView(center, zoom, this._noPrune); return; }

		// create a queue of coordinates to load tiles from
		for (let j = tileRange.min.y; j <= tileRange.max.y; j++) {
			for (let i = tileRange.min.x; i <= tileRange.max.x; i++) {
				const coords = new Point(i, j);
				coords.z = this._tileZoom;

				if (!this._isValidTile(coords)) { continue; }

				const tile = this._tiles[this._tileCoordsToKey(coords)];
				if (tile) {
					tile.current = true;
				} else {
					queue.push(coords);
				}
			}
		}

		// sort tile queue to load tiles in order of their distance to center
		queue.sort((a, b) => a.distanceTo(tileCenter) - b.distanceTo(tileCenter));

		if (queue.length) {
			// if it's the first batch of tiles to load
			if (!this._loading) {
				this._loading = true;
				this.fire('loading');
				this._map._onLayerLoading();
			}

			// create DOM fragment to append tiles in one batch
			const fragment = document.createDocumentFragment();

			for (const q of queue) {
				this._addTile(q, fragment);
			}

			this._level.el.append(fragment);
		}
	}

	_isValidTile(coords) {
		const crs = this._map.options.crs;

		if (!crs.infinite) {
			// don't load tile if it's out of bounds and not wrapped
			const bounds = this._globalTileRange;
			if ((!crs.wrapLng && (coords.x < bounds.min.x || coords.x > bounds.max.x)) ||
			    (!crs.wrapLat && (coords.y < bounds.min.y || coords.y > bounds.max.y))) { return false; }
		}

		if (!this.options.bounds) { return true; }

		// don't load tile if it doesn't intersect the bounds in options
		const tileBounds = this._tileCoordsToBounds(coords);
		return LatLngBounds.from(this.options.bounds).overlaps(tileBounds);
	}

	_tileCoordsToNwSe(coords) {
		const map = this._map,
		tileSize = this.getTileSize(),
		nwPoint = coords.scaleBy(tileSize),
		sePoint = nwPoint.add(tileSize),
		nw = map.unproject(nwPoint, coords.z),
		se = map.unproject(sePoint, coords.z);
		return [nw, se];
	}

	// converts tile coordinates to its geographical bounds
	_tileCoordsToBounds(coords) {
		const bp = this._tileCoordsToNwSe(coords);
		let bounds = new LatLngBounds(bp[0], bp[1]);

		if (!this.options.noWrap) {
			bounds = this._map.wrapLatLngBounds(bounds);
		}
		return bounds;
	}
	// converts tile coordinates to key for the tile cache
	_tileCoordsToKey(coords) {
		return `${coords.x}:${coords.y}:${coords.z}`;
	}

	_removeTile(key) {
		const tile = this._tiles[key];
		if (!tile) { return; }

		tile.el.remove();
		this._removeStaleTile(tile);

		delete this._tiles[key];

		this.fire('tileunload', {
			tile: tile.el,
			coords: tile.coords
		});
	}

	// removes the tile that a redraw left under this one
	_removeStaleTile(tile) {
		const el = tile.stale;
		if (!el) { return; }
		tile.stale = undefined;
		el.remove();
		this.fire('tileunload', {tile: el, coords: tile.coords});
	}

	_initTile(tile) {
		tile.classList.add('maplair-tile');

		const tileSize = this.getTileSize();
		tile.style.width = `${tileSize.x}px`;
		tile.style.height = `${tileSize.y}px`;

		if (this.options.placeholder) {
			tile.style.background = this.options.placeholder;
		}
	}

	_addTile(coords, container) {
		const tilePos = this._getTilePos(coords),
		key = this._tileCoordsToKey(coords);

		const tile = this.createTile(this._wrapCoords(coords), this._tileReady.bind(this, coords));

		this._initTile(tile);

		// if createTile is defined with a second argument ("done" callback),
		// we know that tile is async and will be ready later; otherwise
		if (this.createTile.length < 2) {
			// mark tile as ready, but delay one frame for opacity animation to happen
			requestAnimationFrame(this._tileReady.bind(this, coords, null, tile));
		}

		// 2D, so tiles raster into the level's layer: as separate layers they get compositor edge antialiasing,
		// and the overlapping edge ramps show as light seams under plus-lighter blending
		DomUtil.setPosition(tile, tilePos, true);

		// save tile in cache
		this._tiles[key] = {
			el: tile,
			coords,
			current: true
		};

		container.append(tile);
		this.fire('tileloadstart', {
			tile,
			coords
		});
	}

	_tileReady(coords, err, tile) {
		if (err) {
			this.fire('tileerror', {
				error: err,
				tile,
				coords
			});
		}

		const key = this._tileCoordsToKey(coords);

		tile = this._tiles[key];
		if (!tile) { return; }

		if (this.options.placeholder) {
			tile.el.style.background = '';
		}
		// fading in with a placeholder would show the map below instead of the placeholder at first
		if (!this._map._fadeAnimated || this.options.placeholder) {
			tile.active = true;
			this._removeStaleTile(tile);
			if (!this._noPrune) { this._pruneTiles(); }
		} else if (!tile.loaded) { // with errorTileUrl, a tile is ready twice (on error and on fallback load)
			// while fading, the tile is a compositor layer of its own where plus-lighter would light up its
			// antialiased edges, so it's blended normally until the fade ends
			tile.el.classList.add('maplair-tile-fading');
			tile.el.animate({opacity: [0, 1]}, 200).onfinish = this._onTileFaded.bind(this, tile);
		}
		tile.loaded = true;

		if (!err) {
			tile.el.classList.add('maplair-tile-loaded');

			this.fire('tileload', {
				tile: tile.el,
				coords
			});
		}

		// a tileload listener may have removed the layer, emptying the tile list
		if (this._map && this._noTilesToLoad()) {
			this._loading = false;
			this.fire('load');

			this._map?._scheduleIdleCheck(); // unless removed by a load listener
		}
	}

	_onTileFaded(tile) {
		tile.el.classList.remove('maplair-tile-fading');
		// the tile's key may have changed after a world copy jump, so look it up again
		if (this._tiles[this._tileCoordsToKey(tile.coords)] !== tile) { return; }

		tile.active = true;
		this._removeStaleTile(tile);
		this._onOpaqueTile(tile);

		// one prune for all the tiles that finish fading in the same frame
		if (this._noPrune || this._fadePruneFrame) { return; }
		this._fadePruneFrame = requestAnimationFrame(() => {
			this._fadePruneFrame = 0;
			if (!this._noPrune) { this._pruneTiles(); }
		});
	}

	_getTilePos(coords) {
		return coords.scaleBy(this.getTileSize()).subtract(this._level.origin);
	}

	_wrapCoords(coords) {
		const newCoords = new Point(
			this._wrapX ? Util.wrapNum(coords.x, this._wrapX) : coords.x,
			this._wrapY ? Util.wrapNum(coords.y, this._wrapY) : coords.y);
		newCoords.z = coords.z;
		return newCoords;
	}

	_pxBoundsToTileRange(bounds) {
		const tileSize = this.getTileSize();
		return new Bounds(
			bounds.min.unscaleBy(tileSize).floor(),
			bounds.max.unscaleBy(tileSize).ceil().subtract([1, 1]));
	}

	_noTilesToLoad() {
		return Object.values(this._tiles).every(t => t.loaded);
	}
}
