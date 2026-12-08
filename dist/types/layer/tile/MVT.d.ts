import type { PbfReader } from 'pbf';
/**
 * Decodes a Mapbox Vector Tile into its features.
 * @param {ArrayBuffer|Uint8Array} data
 * @returns {VectorTileFeature[]}
 */
export function decodeMVT(data: ArrayBuffer | Uint8Array): VectorTileFeature[];
/**
 * A feature of a vector tile, see `VectorTileLayer`.
 */
export interface VectorTileFeature {
    /**
     * The name of the layer of the tile the feature is in.
     */
    layer: string;
    /**
     * The id of the feature, if any.
     */
    id: number|undefined;
    /**
     * The geometry type: `1` points, `2` lines, `3` polygons.
     */
    type: 1|2|3;
    /**
     * The properties.
     */
    properties: Record<string, string|number|boolean|null>;
    /**
     * The points, lines or rings of the feature, each a flat
     * array `[x0, y0, x1, y1, …]` in tile coordinates (from 0 to `extent`, y down).
     */
    geometry: number[][];
    /**
     * The size of the tile in tile coordinates, usually 4096.
     */
    extent: number;
}
