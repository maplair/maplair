import {expect} from 'vite-plus/test';
import {Canvas, CircleMarker, MaplairMap, Marker, Polygon, SVG, ZoomControl} from 'maplair';
import {createContainer, removeMapContainer} from '../SpecHelper.js';

describe('MaplairMap#getLayersAt', () => {
	let container, map;
	const big = [[-20, -20], [-20, 20], [20, 20], [20, -20]];
	const small = [[-5, -5], [-5, 5], [5, 5], [5, -5]];

	beforeEach(() => {
		container = createContainer('400px', '400px');
		map = new MaplairMap(container, {fadeAnimation: false, zoomAnimation: false, zoomControl: false});
		map.setView([0, 0], 3);
	});

	afterEach(() => {
		removeMapContainer(map, container);
	});

	const center = () => map.latLngToContainerPoint([0, 0]);

	it('returns all overlapping canvas paths, topmost first', () => {
		const renderer = new Canvas();
		const a = new Polygon(big, {renderer}).addTo(map);
		const b = new Polygon(small, {renderer}).addTo(map);
		expect(map.getLayersAt(center())).to.eql([b, a]);
		b.bringToBack();
		expect(map.getLayersAt(center())).to.eql([a, b]);
		expect(map.getLayersAt(map.latLngToContainerPoint([15, 15]))).to.eql([a]);
		expect(map.getLayersAt([1, 1])).to.eql([]);
	});

	it('returns all overlapping SVG paths, topmost first', () => {
		const renderer = new SVG();
		const a = new Polygon(big, {renderer}).addTo(map);
		const b = new Polygon(small, {renderer}).addTo(map);
		expect(map.getLayersAt(center())).to.eql([b, a]);
	});

	it('skips non-interactive layers', () => {
		const a = new Polygon(big, {renderer: new Canvas()}).addTo(map);
		new Polygon(small, {renderer: new Canvas(), interactive: false}).addTo(map);
		new Polygon(small, {renderer: new SVG(), interactive: false}).addTo(map);
		expect(map.getLayersAt(center())).to.eql([a]);
	});

	it('orders DOM and canvas layers by their panes', () => {
		map.createPane('top').style.zIndex = '500';
		map.createPane('bottom').style.zIndex = '300';
		const canvasTop = new Polygon(small, {renderer: new Canvas({pane: 'top'})}).addTo(map);
		const svgBottom = new Polygon(big, {renderer: new SVG({pane: 'bottom'})}).addTo(map);
		const canvasOverlay = new CircleMarker([0, 0], {renderer: new Canvas()}).addTo(map);
		const marker = new Marker([0, 0]).addTo(map);
		// above the tip of the marker icon
		expect(map.getLayersAt(center().subtract([0, 5]))).to.eql([marker, canvasTop, canvasOverlay, svgBottom]);
	});

	it('ignores controls over the layers', () => {
		const a = new Polygon([[-80, -170], [-80, 170], [80, 170], [80, -170]], {renderer: new SVG()}).addTo(map);
		new ZoomControl({position: 'topleft'}).addTo(map);
		const zoomIn = container.querySelector('.maplair-control-zoom-in').getBoundingClientRect(),
		rect = container.getBoundingClientRect(),
		point = [zoomIn.left - rect.left + 5, zoomIn.top - rect.top + 5];
		expect(map.getLayersAt(center())).to.eql([a]);
		expect(map.getLayersAt(point)).to.not.include(a);
	});

	it('returns no layers outside of the map', () => {
		new Polygon(big, {renderer: new Canvas()}).addTo(map);
		expect(map.getLayersAt([500, 200])).to.eql([]);
	});
});
