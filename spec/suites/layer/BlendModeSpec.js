import {expect} from 'vite-plus/test';
import {GridLayer, ImageOverlay, MaplairMap} from 'maplair';
import {createContainer, removeMapContainer} from '../SpecHelper.js';

describe('blendMode option', () => {
	let container, map;
	const bounds = [[-10, -10], [10, 10]];
	const image = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

	beforeEach(() => {
		container = createContainer();
		map = new MaplairMap(container, {fadeAnimation: false, zoomAnimation: false});
		map.setView([0, 0], 3);
	});

	afterEach(() => {
		removeMapContainer(map, container);
	});

	function blendMode(el) {
		return getComputedStyle(el).mixBlendMode;
	}

	it('blends a grid layer', () => {
		const grid = new GridLayer({blendMode: 'multiply'}).addTo(map);
		expect(blendMode(grid.getContainer())).to.equal('multiply');
	});

	it('does not blend by default', () => {
		const grid = new GridLayer().addTo(map);
		expect(blendMode(grid.getContainer())).to.equal('normal');
		const overlay = new ImageOverlay(image, bounds).addTo(map);
		expect(blendMode(overlay._clip)).to.equal('normal');
	});

	it('changes the blend mode of a grid layer with setBlendMode()', () => {
		const grid = new GridLayer().setBlendMode('screen').addTo(map);
		expect(blendMode(grid.getContainer())).to.equal('screen');
		grid.setBlendMode('multiply');
		expect(blendMode(grid.getContainer())).to.equal('multiply');
		grid.setBlendMode(null);
		expect(blendMode(grid.getContainer())).to.equal('normal');
	});

	it('blends an image overlay, including the clip element in the pane', () => {
		const overlay = new ImageOverlay(image, bounds, {blendMode: 'multiply'}).addTo(map);
		expect(overlay._clip.parentElement).to.equal(map.getPane('overlayPane'));
		expect(blendMode(overlay._clip)).to.equal('multiply');
		overlay.setBlendMode('darken');
		expect(blendMode(overlay._clip)).to.equal('darken');
	});
});
