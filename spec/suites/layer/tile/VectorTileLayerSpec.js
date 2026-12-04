import {expect, vi} from 'vite-plus/test';
import {MaplairMap} from 'maplair';
import {VectorTileLayer} from 'maplair/vector-tiles';
import {decodeMVT} from '../../../../src/layer/tile/MVT.js';
import {PbfWriter} from 'pbf';
import {createContainer, removeMapContainer} from '../../SpecHelper.js';

// Encodes a vector tile: `layers` maps layer names to features `{id, type, properties, geometry}`,
// with geometry as arrays of flat [x0, y0, x1, y1, …] parts in tile coordinates.
function encodeMVT(layers, extent = 4096) {
	const pbf = new PbfWriter();
	for (const [name, features] of Object.entries(layers)) {
		pbf.writeMessage(3, (_, pbf) => {
			const keys = [], values = [];
			pbf.writeVarintField(15, 2);
			pbf.writeStringField(1, name);
			for (const feature of features) {
				pbf.writeMessage(2, (_, pbf) => {
					if (feature.id !== undefined) { pbf.writeVarintField(1, feature.id); }
					const tags = [];
					for (const [key, value] of Object.entries(feature.properties ?? {})) {
						if (!keys.includes(key)) { keys.push(key); }
						if (!values.includes(value)) { values.push(value); }
						tags.push(keys.indexOf(key), values.indexOf(value));
					}
					pbf.writePackedVarint(2, tags);
					pbf.writeVarintField(3, feature.type);
					pbf.writePackedVarint(4, encodeGeometry(feature.type, feature.geometry));
				});
			}
			for (const key of keys) { pbf.writeStringField(3, key); }
			for (const value of values) {
				pbf.writeMessage(4, (_, pbf) => {
					if (typeof value === 'string') {
						pbf.writeStringField(1, value);
					} else if (typeof value === 'boolean') {
						pbf.writeBooleanField(7, value);
					} else if (Number.isInteger(value)) {
						pbf.writeSVarintField(6, value);
					} else {
						pbf.writeDoubleField(3, value);
					}
				});
			}
			pbf.writeVarintField(5, extent);
		});
	}
	return pbf.finish();
}

function encodeGeometry(type, parts) {
	const commands = [], zigzag = n => (n << 1) ^ (n >> 31);
	let x = 0, y = 0;
	const moveLine = (part, i) => {
		commands.push(zigzag(part[i] - x), zigzag(part[i + 1] - y));
		x = part[i];
		y = part[i + 1];
	};
	for (const part of parts) {
		if (type === 1) {
			commands.push((1 & 0x7) | ((part.length / 2) << 3));
			for (let i = 0; i < part.length; i += 2) { moveLine(part, i); }
			continue;
		}
		commands.push(1 | (1 << 3));
		moveLine(part, 0);
		commands.push(2 | (((part.length / 2) - 1) << 3));
		for (let i = 2; i < part.length; i += 2) { moveLine(part, i); }
		if (type === 3) { commands.push(7 | (1 << 3)); }
	}
	return commands;
}

// a square ring from (x0, y0) to (x1, y1), clockwise in tile coordinates (y down)
const square = (x0, y0, x1, y1) => [x0, y0, x1, y0, x1, y1, x0, y1];

describe('decodeMVT', () => {
	it('decodes the layers, properties and geometries of the features', () => {
		const data = encodeMVT({
			regions: [{id: 7, type: 3, properties: {name: 'A', level: 3, ok: true, area: 1.5}, geometry: [square(0, 0, 100, 100), square(25, 25, 75, 75)]}],
			stations: [{type: 1, properties: {name: 'S'}, geometry: [[10, 20, 30, 40]]}],
			rivers: [{type: 2, geometry: [[0, 0, 10, 10, 20, 0]]}]
		});
		const features = decodeMVT(data);
		expect(features.map(f => f.layer)).to.eql(['regions', 'stations', 'rivers']);
		expect(features[0]).to.eql({
			layer: 'regions', id: 7, type: 3, extent: 4096,
			properties: {name: 'A', level: 3, ok: true, area: 1.5},
			geometry: [square(0, 0, 100, 100), square(25, 25, 75, 75)]
		});
		expect(features[1].id).to.be.undefined;
		expect(features[1].geometry).to.eql([[10, 20, 30, 40]]);
		expect(features[2].geometry).to.eql([[0, 0, 10, 10, 20, 0]]);
	});

	it('accepts an ArrayBuffer', () => {
		const data = encodeMVT({a: [{type: 1, geometry: [[1, 2]]}]});
		const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
		expect(decodeMVT(buffer)[0].geometry).to.eql([[1, 2]]);
	});
});

describe('VectorTileLayer', () => {
	let container, map, calls;

	beforeEach(() => {
		container = createContainer('256px', '256px');
		map = new MaplairMap(container, {fadeAnimation: false, zoomAnimation: false});
		calls = [];
	});

	afterEach(() => {
		removeMapContainer(map, container);
		vi.restoreAllMocks();
	});

	// one tile, at any coordinates: a polygon over the left half (with a hole), a line and a point in the right half
	const tile = encodeMVT({
		regions: [
			{id: 1, type: 3, properties: {name: 'west'}, geometry: [square(-64, -64, 2048, 4160), square(512, 512, 1024, 1024)]},
			{id: 2, type: 3, properties: {name: 'small'}, geometry: [square(1536, 1536, 1792, 1792)]}
		],
		lines: [{id: 3, type: 2, properties: {}, geometry: [[2048, 3072, 4096, 3072]]}],
		points: [{id: 4, type: 1, properties: {}, geometry: [[3072, 1024]]}]
	});

	function loader(respond = () => tile) {
		return (coords, signal) => {
			calls.push({coords, signal});
			const data = respond(coords);
			if (data !== undefined) { return Promise.resolve(data); }
			return new Promise((resolve, reject) => {
				signal.addEventListener('abort', () => reject(signal.reason));
			});
		};
	}

	function loaded(layer) {
		return new Promise((resolve) => { layer.once('load', resolve); });
	}

	// the container point at the tile coordinates (x, y) (of 4096) of the tile at the top left of the view
	function pointAt(layer, x, y) {
		const tileSize = layer.getTileSize().x;
		return [x / 4096 * tileSize, y / 4096 * tileSize];
	}

	// shows the tile 0/0/0 filling the map, at zoom 0
	async function addLayer(options) {
		map.setView(map.unproject([128, 128], 0), 0);
		const layer = new VectorTileLayer(null, {loadTile: loader(), noWrap: true, ...options});
		const load = loaded(layer);
		layer.addTo(map);
		await load;
		return layer;
	}

	function pixel(layer, x, y) {
		const el = Object.values(layer._tiles)[0].el,
		ratio = el.width / layer.getTileSize().x;
		return [...el.getContext('2d').getImageData(Math.round(x * ratio), Math.round(y * ratio), 1, 1).data];
	}

	it('draws the features with the style function on canvases', async () => {
		const style = vi.fn(feature => feature.layer === 'regions' && {fillColor: '#ff0000', fillOpacity: 1, stroke: false});
		const layer = await addLayer({style});
		const tiles = Object.values(layer._tiles);
		expect(tiles).to.have.length(1);
		expect(tiles[0].el.tagName).to.equal('CANVAS');
		expect(calls[0].coords).to.eql({x: 0, y: 0, z: 0});
		expect(style).toHaveBeenCalledTimes(4);
		expect(style.mock.calls[0][0].properties.name).to.equal('west');
		expect(style.mock.calls[0][1]).to.equal(0);

		expect(pixel(layer, 16, 16)).to.eql([255, 0, 0, 255]);
		// in the hole
		expect(pixel(layer, 48, 48)[3]).to.equal(0);
		// the point is not drawn
		expect(pixel(layer, 192, 64)[3]).to.equal(0);
	});

	it('draws all features in the default style without a style', async () => {
		const layer = await addLayer();
		expect(pixel(layer, 192, 64)[3]).to.be.greaterThan(0);
		expect(pixel(layer, 192, 140)[3]).to.equal(0);
	});

	it('finds the features at a point, topmost first', async () => {
		const layer = await addLayer({style: {stroke: false}});
		const ids = (x, y) => layer.getFeaturesAt(pointAt(layer, x, y)).map(f => f.id);
		expect(ids(100, 100)).to.eql([1]);
		expect(ids(700, 700)).to.eql([]); // the hole
		expect(ids(1600, 1600)).to.eql([2, 1]);
		expect(ids(3000, 3072)).to.eql([3]);
		expect(ids(3000, 3072 + 40)).to.eql([3]); // within the tolerance
		expect(ids(3000, 3072 + 200)).to.eql([]);
		expect(ids(3072, 1024)).to.eql([4]);
		expect(ids(3072 + 64, 1024)).to.eql([4]); // the radius
		expect(ids(3072 + 200, 1024)).to.eql([]);
	});

	it('finds only drawn features', async () => {
		const layer = await addLayer({style: f => f.id !== 2 && {}});
		expect(layer.getFeaturesAt(pointAt(layer, 1600, 1600)).map(f => f.id)).to.eql([1]);
	});

	it('draws features by zIndex', async () => {
		const layer = await addLayer({style: f => f.layer === 'regions' && {stroke: false, fillOpacity: 1, fillColor: f.id === 1 ? '#00ff00' : '#0000ff', zIndex: f.id === 1 ? 1 : 0}});
		expect(pixel(layer, 105, 105)).to.eql([0, 255, 0, 255]);
		expect(layer.getFeaturesAt(pointAt(layer, 1600, 1600)).map(f => f.id)).to.eql([1, 2]);
	});

	it('repaints with setStyle() without loading the tiles again', async () => {
		const layer = await addLayer({style: {stroke: false, fillOpacity: 1, fillColor: '#ff0000'}});
		layer.setStyle({stroke: false, fillOpacity: 1, fillColor: '#0000ff'});
		expect(pixel(layer, 16, 16)).to.eql([0, 0, 255, 255]);
		layer.setStyle(() => null);
		expect(pixel(layer, 16, 16)[3]).to.equal(0);
		expect(layer.getFeaturesAt(pointAt(layer, 100, 100))).to.eql([]);
		expect(calls).to.have.length(1);
	});

	it('overzooms the tiles beyond maxDataZoom', async () => {
		map.setView(map.unproject([256, 256], 2), 2);
		const layer = new VectorTileLayer(null, {loadTile: loader(), maxDataZoom: 1, style: {stroke: false}});
		const load = loaded(layer);
		layer.addTo(map);
		await load;
		const tiles = Object.values(layer._tiles);
		expect(tiles.length).to.equal(4);
		// the tiles of zoom 2 share the tile of zoom 1 containing them
		expect(calls.map(c => c.coords)).to.eql([{x: 0, y: 0, z: 1}]);
		// the point of the tile 1/0/0 at (3072, 1024) is in the tile 2/1/0, at (2048, 2048)
		const point = map.latLngToContainerPoint(map.unproject([3072 / 4096 * 256, 1024 / 4096 * 256], 1));
		expect(layer.getFeaturesAt(point.add([0, 30])).map(f => f.id)).to.eql([]);
		expect(layer.getFeaturesAt(point).map(f => f.id)).to.eql([4]);
	});

	it('loads the tiles from a URL template', async () => {
		vi.spyOn(window, 'fetch').mockImplementation(() => Promise.resolve(new Response(tile)));
		map.setView(map.unproject([128, 128], 0), 0);
		const layer = new VectorTileLayer('https://tiles.example.com/{z}/{x}/{y}.{ext}', {ext: 'mvt', noWrap: true});
		const load = loaded(layer);
		layer.addTo(map);
		await load;
		expect(window.fetch.mock.calls[0][0]).to.equal('https://tiles.example.com/0/0/0.mvt');
		expect(layer.getFeaturesAt(pointAt(layer, 100, 100)).map(f => f.id)).to.eql([1]);
	});

	it('accepts gzipped data, Blobs and empty tiles', async () => {
		const gzipped = new Uint8Array(await new Response(new Blob([tile]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
		const gzippedLayer = await addLayer({loadTile: () => Promise.resolve(gzipped)});
		expect(gzippedLayer.getFeaturesAt(pointAt(gzippedLayer, 100, 100)).map(f => f.id)).to.eql([1]);
		gzippedLayer.remove();
		const blobLayer = await addLayer({loadTile: () => Promise.resolve(new Blob([tile]))});
		expect(blobLayer.getFeaturesAt(pointAt(blobLayer, 100, 100)).map(f => f.id)).to.eql([1]);
		blobLayer.remove();
		const tileerror = vi.fn();
		const layer = new VectorTileLayer(null, {loadTile: () => Promise.resolve(undefined)}).on('tileerror', tileerror);
		const load = loaded(layer);
		layer.addTo(map);
		await load;
		expect(tileerror).not.toHaveBeenCalled();
		expect(layer.getFeaturesAt(pointAt(layer, 100, 100))).to.eql([]);
	});

	it('fires tileerror when loading fails', async () => {
		map.setView([0, 0], 0);
		const layer = new VectorTileLayer(null, {loadTile: () => Promise.reject(new Error('no tile'))});
		const tileerror = new Promise((resolve) => { layer.once('tileerror', resolve); });
		layer.addTo(map);
		expect((await tileerror).error.message).to.equal('no tile');
	});

	it('aborts loading the tiles no longer needed', () => {
		map.setView([0, 0], 2);
		const layer = new VectorTileLayer(null, {loadTile: loader(() => undefined)}).addTo(map);
		const before = [...calls];
		expect(before.length).to.be.greaterThan(0);
		map.setZoom(5);
		for (const {signal} of before) {
			expect(signal.aborted).to.be.true;
		}
		layer.remove();
		for (const {signal} of calls) {
			expect(signal.aborted).to.be.true;
		}
	});

	it('loads the tiles again on redraw()', async () => {
		const layer = await addLayer();
		const load = loaded(layer);
		layer.redraw();
		await load;
		expect(calls).to.have.length(2);
	});
});
