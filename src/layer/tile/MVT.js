import {PbfReader} from 'pbf';

// Decodes Mapbox Vector Tiles (https://github.com/mapbox/vector-tile-spec), ported from the
// readers of `ol/format/MVT` of OpenLayers (BSD-2-Clause, (c) 2005-present OpenLayers contributors).

/**
 * A feature of a vector tile, see `VectorTileLayer`.
 * @typedef {object} VectorTileFeature
 * @property {string} layer The name of the layer of the tile the feature is in.
 * @property {number|undefined} id The id of the feature, if any.
 * @property {1|2|3} type The geometry type: `1` points, `2` lines, `3` polygons.
 * @property {Record<string, string|number|boolean|null>} properties The properties.
 * @property {number[][]} geometry The points, lines or rings of the feature, each a flat
 * array `[x0, y0, x1, y1, …]` in tile coordinates (from 0 to `extent`, y down).
 * @property {number} extent The size of the tile in tile coordinates, usually 4096.
 */

function layersReader(tag, layers, pbf) {
	if (tag === 3) {
		const layer = {name: '', extent: 4096, keys: [], values: [], features: []},
		end = pbf.readVarint() + pbf.pos;
		pbf.readFields(layerReader, layer, end);
		layers.push(layer);
	}
}

function layerReader(tag, layer, pbf) {
	if (tag === 1) {
		layer.name = pbf.readString();
	} else if (tag === 2) {
		// the features are decoded once the keys and values are known (`readFields()` skips them)
		layer.features.push(pbf.pos);
	} else if (tag === 3) {
		layer.keys.push(pbf.readString());
	} else if (tag === 4) {
		layer.values.push(readValue(pbf));
	} else if (tag === 5) {
		layer.extent = pbf.readVarint();
	}
}

function readValue(pbf) {
	let value = null;
	const end = pbf.readVarint() + pbf.pos;
	while (pbf.pos < end) {
		const tag = pbf.readVarint() >> 3;
		value = tag === 1 ? pbf.readString() :
			tag === 2 ? pbf.readFloat() :
			tag === 3 ? pbf.readDouble() :
			tag === 4 ? pbf.readVarint(true) :
			tag === 5 ? pbf.readVarint() :
			tag === 6 ? pbf.readSVarint() :
			tag === 7 ? pbf.readBoolean() :
			null;
	}
	return value;
}

function featureReader(tag, feature, pbf) {
	if (tag === 1) {
		feature.id = pbf.readVarint();
	} else if (tag === 2) {
		const end = pbf.readVarint() + pbf.pos,
		{keys, values} = feature._layer;
		while (pbf.pos < end) {
			const key = keys[pbf.readVarint()];
			feature.properties[key] = values[pbf.readVarint()];
		}
	} else if (tag === 3) {
		feature.type = pbf.readVarint();
	} else if (tag === 4) {
		feature.geometry = readGeometry(pbf);
	}
}

// Reads the commands of a geometry into flat arrays of points, one per MoveTo command: a line, a
// ring or the points of a (multi) point.
function readGeometry(pbf) {
	const end = pbf.readVarint() + pbf.pos,
	parts = [];
	let part, x = 0, y = 0, cmd = 1, count = 0;

	while (pbf.pos < end) {
		if (!count) {
			const cmdInt = pbf.readVarint();
			cmd = cmdInt & 0x7;
			count = cmdInt >> 3;
			if (cmd === 1) {
				part = [];
				parts.push(part);
			}
		}
		count--;

		if (cmd === 1 || cmd === 2) {
			x += pbf.readSVarint();
			y += pbf.readSVarint();
			part.push(x, y);
		} else if (cmd === 7) {
			// ClosePath: rings are closed when drawn
		} else {
			throw new Error(`Unknown command ${cmd} in vector tile geometry`);
		}
	}
	return parts;
}

/**
 * Decodes a Mapbox Vector Tile into its features.
 * @param {ArrayBuffer|Uint8Array} data
 * @returns {VectorTileFeature[]}
 */
export function decodeMVT(data) {
	const pbf = new PbfReader(data instanceof ArrayBuffer ? new Uint8Array(data) : data),
	layers = pbf.readFields(layersReader, []),
	features = [];

	for (const layer of layers) {
		for (const pos of layer.features) {
			pbf.pos = pos;
			const feature = {layer: layer.name, id: undefined, type: 0, properties: {}, geometry: [], extent: layer.extent, _layer: layer};
			pbf.readMessage(featureReader, feature);
			delete feature._layer;
			features.push(feature);
		}
	}
	return features;
}
