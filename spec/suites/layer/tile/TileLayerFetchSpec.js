import {expect, vi} from 'vite-plus/test';
import {MaplairMap, TileLayer} from 'maplair';
import {createContainer, removeMapContainer} from '../../SpecHelper.js';

const tileUrlRe = /^https:\/\/tiles\.example\.com\/2\/\d\/\d\.gif$/;
const blobUrlRe = /^blob:/;

describe('TileLayer: fetchOptions', () => {
	let container, map, requests;
	// a transparent 1×1 GIF
	const gif = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), c => c.charCodeAt(0));
	const url = 'https://tiles.example.com/{z}/{x}/{y}.gif';

	beforeEach(() => {
		container = createContainer();
		map = new MaplairMap(container, {fadeAnimation: false, zoomAnimation: false});
		map.setView([0, 0], 2);
		requests = [];
	});

	afterEach(() => {
		removeMapContainer(map, container);
		vi.restoreAllMocks();
	});

	// Mocks `fetch()`: `respond(request)` returns a Response, or `undefined` to never respond.
	function mockFetch(respond = () => new Response(gif, {headers: {'Content-Type': 'image/gif'}})) {
		vi.spyOn(window, 'fetch').mockImplementation((input, init) => {
			const request = {url: input, init};
			requests.push(request);
			const response = respond(request);
			if (response) {
				return Promise.resolve(response);
			}
			return new Promise((resolve, reject) => {
				init.signal.addEventListener('abort', () => reject(init.signal.reason));
			});
		});
	}

	function nextEvent(layer, type) {
		return new Promise((resolve) => {
			layer.once(type, resolve);
		});
	}

	it('loads the tiles with fetch() and the given options', async () => {
		mockFetch();
		const layer = new TileLayer(url, {fetchOptions: {headers: {Authorization: 'Bearer secret'}}});
		const load = nextEvent(layer, 'load');
		layer.addTo(map);
		await load;

		const tiles = Object.values(layer._tiles);
		expect(tiles.length).to.be.greaterThan(0);
		expect(requests).to.have.length(tiles.length);
		for (const {url: requestUrl, init} of requests) {
			expect(requestUrl).to.match(tileUrlRe);
			expect(init.headers).to.eql({Authorization: 'Bearer secret'});
			expect(init.referrerPolicy).to.equal('strict-origin-when-cross-origin');
			expect(init.signal).to.be.instanceOf(AbortSignal);
		}
		for (const tile of tiles) {
			expect(tile.el.src).to.match(blobUrlRe);
			expect(tile.el.naturalWidth).to.equal(1);
		}
	});

	it('revokes the object URLs once loaded', async () => {
		mockFetch();
		const revoke = vi.spyOn(URL, 'revokeObjectURL');
		const layer = new TileLayer(url, {fetchOptions: {}});
		const load = nextEvent(layer, 'load');
		layer.addTo(map);
		await load;
		expect(revoke).toHaveBeenCalledTimes(requests.length);
	});

	it('does not use fetch() by default', () => {
		mockFetch();
		new TileLayer(url).addTo(map);
		expect(requests).to.have.length(0);
	});

	it('fires tileerror for failed requests and shows errorTileUrl', async () => {
		mockFetch(() => new Response('Unauthorized', {status: 401}));
		const errorTileUrl = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
		const layer = new TileLayer(url, {fetchOptions: {}, errorTileUrl});
		const tileerror = nextEvent(layer, 'tileerror');
		layer.addTo(map);
		const e = await tileerror;
		expect(e.error.message).to.contain('HTTP 401');
		expect(e.tile.src).to.equal(errorTileUrl);
	});

	it('aborts the requests when removing the layer', () => {
		mockFetch(() => undefined);
		const layer = new TileLayer(url, {fetchOptions: {}}).addTo(map);
		const tileerror = vi.fn();
		layer.on('tileerror', tileerror);
		expect(requests.length).to.be.greaterThan(0);
		layer.remove();
		for (const {init} of requests) {
			expect(init.signal.aborted).to.be.true;
		}
		expect(tileerror).not.toHaveBeenCalled();
	});

	it('aborts the requests of tiles no longer needed after zooming', () => {
		mockFetch(() => undefined);
		new TileLayer(url, {fetchOptions: {}}).addTo(map);
		const before = [...requests];

		map.setZoom(5);
		expect(requests.length).to.be.greaterThan(before.length);
		for (const {init} of before) {
			expect(init.signal.aborted).to.be.true;
		}
		for (const {init} of requests.slice(before.length)) {
			expect(init.signal.aborted).to.be.false;
		}
	});

	it('fires tileabort for requests aborted during a zoom animation', async () => {
		map.remove();
		map = new MaplairMap(container, {fadeAnimation: false, zoomAnimation: true});
		map.setView([0, 0], 2);
		mockFetch(() => undefined);
		const layer = new TileLayer(url, {fetchOptions: {}}).addTo(map);
		const tileabort = vi.fn();
		layer.on('tileabort', tileabort);
		const before = [...requests];

		const zoomend = new Promise((resolve) => {
			map.once('zoomend', resolve);
		});
		map.setZoom(3, {animate: true});
		await zoomend;
		expect(tileabort).toHaveBeenCalledTimes(before.length);
		for (const {init} of before) {
			expect(init.signal.aborted).to.be.true;
		}
	});
});

describe('TileLayer: loadTile', () => {
	let container, map, calls;
	const gif = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), c => c.charCodeAt(0));

	beforeEach(() => {
		container = createContainer();
		map = new MaplairMap(container, {fadeAnimation: false, zoomAnimation: false});
		map.setView([0, 0], 2);
		calls = [];
	});

	afterEach(() => {
		removeMapContainer(map, container);
		vi.restoreAllMocks();
	});

	// `respond(coords)` returns the tile data, or `undefined` to never resolve.
	function loader(respond = () => gif.buffer) {
		return (coords, signal) => {
			calls.push({coords, signal});
			const data = respond(coords);
			if (data !== undefined) {
				return Promise.resolve(data);
			}
			return new Promise((resolve, reject) => {
				signal.addEventListener('abort', () => reject(signal.reason));
			});
		};
	}

	function nextEvent(layer, type) {
		return new Promise((resolve) => {
			layer.once(type, resolve);
		});
	}

	it('loads the tiles with the function, without a URL', async () => {
		const fetchSpy = vi.spyOn(window, 'fetch');
		const layer = new TileLayer(null, {loadTile: loader()});
		const load = nextEvent(layer, 'load');
		layer.addTo(map);
		await load;

		const tiles = Object.values(layer._tiles);
		expect(tiles.length).to.be.greaterThan(0);
		expect(calls).to.have.length(tiles.length);
		for (const {coords, signal} of calls) {
			expect(coords.z).to.equal(2);
			expect(Object.keys(coords).sort()).to.eql(['x', 'y', 'z']);
			expect(signal).to.be.instanceOf(AbortSignal);
		}
		for (const tile of tiles) {
			expect(tile.el.src).to.match(blobUrlRe);
			expect(tile.el.naturalWidth).to.equal(1);
		}
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it('accepts a Blob and typed arrays', async () => {
		let i = 0;
		const layer = new TileLayer(null, {loadTile: loader(() => (i++ % 2 ? new Blob([gif]) : gif))});
		const load = nextEvent(layer, 'load');
		layer.addTo(map);
		await load;
		for (const tile of Object.values(layer._tiles)) {
			expect(tile.el.naturalWidth).to.equal(1);
		}
	});

	it('passes the coordinates as in the URL template', () => {
		new TileLayer(null, {loadTile: loader(() => undefined), zoomOffset: 1, tms: true}).addTo(map);
		const url = new TileLayer('{z}/{x}/{y}', {zoomOffset: 1, tms: true}).addTo(map);
		const urls = Object.values(url._tiles).map(t => t.el.getAttribute('src')).sort();
		expect(calls.map(({coords: {x, y, z}}) => `${z}/${x}/${y}`).sort()).to.eql(urls);
	});

	it('leaves empty tiles for null and undefined data', async () => {
		const tileerror = vi.fn();
		const layer = new TileLayer(null, {loadTile: () => Promise.resolve(null)});
		layer.on('tileerror', tileerror);
		const load = nextEvent(layer, 'load');
		layer.addTo(map);
		await load;
		for (const tile of Object.values(layer._tiles)) {
			expect(tile.loaded).to.be.ok;
			expect(tile.el.hasAttribute('src')).to.be.false;
		}
		expect(tileerror).not.toHaveBeenCalled();
	});

	it('fires tileerror when the function rejects', async () => {
		const layer = new TileLayer(null, {loadTile: () => Promise.reject(new Error('no tile'))});
		const tileerror = nextEvent(layer, 'tileerror');
		layer.addTo(map);
		const e = await tileerror;
		expect(e.error.message).to.equal('no tile');
	});

	it('aborts the loading of tiles no longer needed', () => {
		const layer = new TileLayer(null, {loadTile: loader(() => undefined)}).addTo(map);
		const before = [...calls];
		map.setZoom(5);
		expect(calls.length).to.be.greaterThan(before.length);
		for (const {signal} of before) {
			expect(signal.aborted).to.be.true;
		}
		layer.remove();
		for (const {signal} of calls) {
			expect(signal.aborted).to.be.true;
		}
	});
});
