import type { decodeMVT } from './MVT.js';
import type { GridLayerOptions } from './GridLayer.js';
import type { TileCoords } from './TileLayer.js';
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
    static defaultOptions: Partial<VectorTileLayerOptions>;
    /**
     * Creates a vector tile layer given a URL template (or `null` with the `loadTile` option).
     * @param {string|null} url
     * @param {VectorTileLayerOptions & Record<string, unknown>} [options] The options, and the
     * values of custom keys of the URL template.
     */
    constructor(url: string | null, options?: VectorTileLayerOptions & Record<string, unknown>);
    /**
     * Changes the [style](#vectortilelayeroptions-style) and draws the tiles again, without
     * loading them.
     * @param {VectorTileStyle|VectorTileStyleFunction} style
     * @returns {this}
     */
    setStyle(style: VectorTileStyle | VectorTileStyleFunction): this;
    /**
     * Draws the loaded tiles again, without loading them, e.g. after a change of what the
     * style function depends on.
     * @returns {this}
     */
    repaint(): this;
    /**
     * Loads all the tiles again, see [`GridLayer.redraw()`](#gridlayer-redraw).
     * @returns {this}
     */
    redraw(): this;
    /**
     * Returns the drawn features at the given point (relative to the map container), topmost
     * first: the polygons containing it, and the lines and points within
     * [`tolerance`](#vectortilelayeroptions-tolerance) pixels.
     * @param {PointExpression} point
     * @returns {VectorTileFeature[]}
     */
    getFeaturesAt(point: PointExpression): VectorTileFeature[];
    /**
     * Called only internally, creates the canvas of a tile and draws its features once loaded.
     * @param {Point} coords
     * @param {(error: any, tile: HTMLElement) => void} done
     * @returns {HTMLCanvasElement}
     */
    createTile(coords: Point, done: (error: any, tile: HTMLElement) => void): HTMLCanvasElement;
    /** The options of the VectorTileLayer, see [the options](#vectortilelayeroptions). */
    options: VectorTileLayerOptions;
}
/**
 * The style of a feature of a `VectorTileLayer`: the options of a `Path` (`stroke`, `color`,
 * `weight`, `opacity`, `lineCap`, `lineJoin`, `dashArray`, `dashOffset`, `fill`,
 * `fillColor`, `fillOpacity`, `fillRule`), and:
 */
export type VectorTileStyle = PathOptions & {
    radius?: number;
    zIndex?: number;
};
/**
 * A function returning the style of a feature, or `null`/`undefined`/`false` to not draw it.
 */
export type VectorTileStyleFunction = (feature: VectorTileFeature, zoom: number) => VectorTileStyle | null | undefined | false;
/**
 * Options of `VectorTileLayer`.
 */
export interface VectorTileLayerOptions extends GridLayerOptions {
    /**
     * The style of the features: the
     * same for all, or a function of the feature (with its `layer` name and `properties`), not
     * drawing it for `null`/`undefined`/`false`. By default, all features are drawn in the
     * default style of paths.
     */
    style?: VectorTileStyle|VectorTileStyleFunction;
    /**
     * The maximum zoom of the tiles of the source. Above it, the
     * features of the tile at `maxDataZoom` are drawn (overzoomed), sharp at any zoom.
     */
    maxDataZoom?: number;
    /**
     * The options of the
     * [`fetch()`](https://developer.mozilla.org/docs/Web/API/Window/fetch) of the tiles from the
     * URL template, e.g. `{headers: {Authorization: 'Bearer …'}}`.
     * @default null
     */
    fetchOptions?: RequestInit|null;
    /**
     * If set, the tiles are loaded by this function
     * instead of from the URL template, e.g. from a [PMTiles](https://github.com/protomaps/PMTiles)
     * archive, see the `loadTile` option of `TileLayer`. It resolves to the data of the tile (an
     * `ArrayBuffer`, typed array or `Blob`, also gzipped), or to `null`/`undefined` for an empty tile.
     * @default null
     */
    loadTile?: TileLoader|null;
    /**
     * How many pixels next to points and lines
     * [`getFeaturesAt()`](#vectortilelayer-getfeaturesat) finds them.
     * @default 3
     */
    tolerance?: number;
}
import { GridLayer } from './GridLayer.js';
import type { PointExpression } from '../../geometry/Point.js';
import type { VectorTileFeature } from './MVT.js';
import { Point } from '../../geometry/Point.js';
import type { PathOptions } from '../vector/Path.js';
import type { TileLoader } from './TileLayer.js';
