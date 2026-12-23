import {expect, vi} from 'vite-plus/test';
import {MaplairMap} from 'maplair';
import UIEventSimulator from 'ui-event-simulator';
import {createContainer, removeMapContainer, Finger} from '../../SpecHelper.js';

describe('BoxZoomHandler', () => {
	let container, map;
	const shift = {shiftKey: true};
	let finger;

	beforeEach(() => {
		container = createContainer();
		map = new MaplairMap(container, {
			center: [0, 0],
			zoom: 3,
			zoomAnimation: false
		});
		finger = new Finger();
	});

	afterEach(() => {
		removeMapContainer(map, container);
	});


	it('cancel boxZoom by pressing ESC and re-enable click event on the map', async () => {
		// let mapClick = false;
		let clickSpy = vi.fn();
		map.once('click', clickSpy);

		await finger.moveTo(100, 100).down().up();

		// check if click event on the map is fired
		expect(clickSpy).toHaveBeenCalledOnce();


		// fire pointerdown event with shiftKey = true, to start drawing the boxZoom
		finger.moveTo(100, 100).down(shift);

		// fire pointermove event with shiftKey = true, to draw the boxZoom
		finger.moveBy(100, 100, shift);

		const boxStartSpy = vi.fn();
		map.once('boxzoomstart', boxStartSpy);
		const boxEndSpy = vi.fn();
		map.once('boxzoomend', boxEndSpy);

		await finger;

		expect(boxStartSpy).toHaveBeenCalledOnce();
		expect(boxEndSpy).not.toHaveBeenCalled();
		expect(map.getContainer().classList.contains('maplair-crosshair')).to.be.true;
		expect(map.getContainer().querySelectorAll('.maplair-zoom-box').length).to.equal(1);

		// fire keydown event ESC to cancel boxZoom
		UIEventSimulator.fire('keydown', document, {
			code: 'Escape'
		});

		await (new Promise((res) => { setTimeout(res, 1); }));

		expect(map.getContainer().classList.contains('maplair-crosshair')).to.be.false;
		expect(map.getContainer().querySelectorAll('.maplair-zoom-box').length).to.equal(0);

		await finger.up();

		// check if click event on the map is fired
		finger.down().up();

		clickSpy = vi.fn();
		map.once('click', clickSpy);

		await finger;
		expect(clickSpy).toHaveBeenCalledOnce();
		expect(boxEndSpy).not.toHaveBeenCalled();
	});

	it('ignores slight pointer movement during a Shift-click (#5241)', async () => {
		const events = [];
		map.on('boxzoomstart boxzoomend zoom click', e => events.push(e.type));

		await finger.moveTo(100, 100).down(shift).moveBy(1, 1, shift).up(shift);

		expect(events).to.eql(['click']);
		expect(map.getZoom()).to.equal(3);
	});

	it('zooms from level 3 to level 5', async () => {
		expect(map.getZoom()).to.eql(3);
		const boxStartSpy = vi.fn();
		const boxEndSpy = vi.fn();
		const zoomSpy = vi.fn();
		map.on('boxzoomstart', boxStartSpy);
		map.on('boxzoomend', boxEndSpy);
		map.on('zoom', zoomSpy);

		// fire pointerdown event with shiftKey = true, to start drawing the boxZoom
		finger.moveTo(100, 100).down(shift);

		// fire pointermove event with shiftKey = true, to draw the boxZoom
		// fire pointerup event with shiftKey = true, to finish drawing the boxZoom
		finger.moveBy(100, 100, shift).up();

		await finger;

		expect(boxStartSpy).toHaveBeenCalled();
		expect(boxEndSpy).toHaveBeenCalled();
		expect(zoomSpy).toHaveBeenCalled();

		expect(map.getZoom()).to.eql(5);
	});

	it('prevents the default action of the shift-press instead of disabling selection on the page', async () => {
		const prevented = [];
		container.addEventListener('pointerdown', e => prevented.push(e.defaultPrevented));

		finger.moveTo(100, 100).down(shift);
		await finger.moveBy(100, 100, shift);

		expect(document.documentElement.style.userSelect).to.equal('');

		finger.up();
		await finger.moveTo(100, 100).down().up();

		expect(prevented).to.eql([true, false]);
	});

	it('ignores a shift-drag before the map has a view', async () => {
		map.remove();
		map = new MaplairMap(container, {zoom: 3, zoomAnimation: false});
		const boxStartSpy = vi.fn();
		const boxEndSpy = vi.fn();
		map.on('boxzoomstart', boxStartSpy);
		map.on('boxzoomend', boxEndSpy);
		const prevented = [];
		container.addEventListener('pointerdown', e => prevented.push(e.defaultPrevented));

		finger.moveTo(100, 100).down(shift);
		await finger.moveBy(100, 100, shift).up();

		expect(prevented).to.eql([false]);
		expect(boxStartSpy).not.toHaveBeenCalled();
		expect(boxEndSpy).not.toHaveBeenCalled();
		expect(container.querySelectorAll('.maplair-zoom-box').length).to.equal(0);

		map.setView([0, 0]);
		finger.moveTo(100, 100).down(shift);
		await finger.moveBy(100, 100, shift).up();

		expect(boxEndSpy).toHaveBeenCalledOnce();
		expect(map.getZoom()).to.eql(5);
	});

	it('doesn\'t start box zoom if shift key is not pressed', async () => {
		expect(map.getZoom()).to.eql(3);
		const zoomSpy = vi.fn();
		map.on('boxzoomstart', zoomSpy);

		finger.moveTo(100, 100).down();
		finger.moveBy(100, 100).up();

		await finger;

		expect(zoomSpy).not.toHaveBeenCalled();
		expect(map.getZoom()).to.eql(3);
	});

	it('cancels the deferred reset on the next pointerdown', async () => {
		const clearSpy = vi.spyOn(window, 'clearTimeout');

		const clientX = 100;
		const clientY = 100;

		// fire pointerdown event with shiftKey = true, to start drawing the boxZoom
		finger.moveTo(100, 100).down(shift);

		// fire pointermove event with shiftKey = true, to draw the boxZoom
		await finger.moveBy(100, 100, shift);

		// manually fire pointerup event with shiftKey = true and zero async delay,
		// to finish drawing the boxZoom
		// Triggers scheduling a deferredResetState
		UIEventSimulator.fire('pointerup', map._container, {
			pointerId: finger.id,
			shiftKey: true,
			clientX,
			clientY,
		});

		const resetTimeout = map.boxZoom._resetStateTimeout;

		// firing a pointerdown with zero delay cancels the deferred reset
		UIEventSimulator.fire('pointerdown', map._container, {
			pointerId: finger.id,
			shiftKey: true,
			clientX,
			clientY,
		});

		expect(clearSpy).toHaveBeenCalledWith(resetTimeout);
		clearSpy.mockRestore();

		// cleanup pointerdown - because it breaks other tests
		await finger.down().up();
	});

	it('zooms out when dragged box is larger than map', async () => {

		const smallMap = new MaplairMap(createContainer('75px', '75px'), {
			center: [0, 0],
			zoom: 10,
			zoomAnimation: false
		});

		finger.moveTo(50, 50).down(shift);
		finger.moveBy(150, 150, shift).up();

		await finger;

		expect(smallMap.getZoom()).to.eql(9);

		finger.moveTo(50, 50).down(shift);
		finger.moveBy(300, 300, shift).up();

		await finger;

		expect(smallMap.getZoom()).to.eql(7);

		removeMapContainer(smallMap, smallMap.getContainer());
	});

	it('doesn\'t break the map when a tiny box collapses to a point at very high zoom (#6709)', async () => {
		map.setView([50, 100], 50);
		const boxEndSpy = vi.fn();
		map.on('boxzoomend', boxEndSpy);

		finger.moveTo(100, 100).down(shift);
		// like Draggable, start at |dx| + |dy| = 3 even when the Euclidean distance is smaller
		await finger.moveBy(2, 1, shift).moveBy(-1, 0, shift).up();

		expect(boxEndSpy).toHaveBeenCalledOnce();
		expect(map.getZoom()).to.eql(50);
		expect(map.getCenter()).to.be.nearLatLng([50, 100]);
	});

	it('cancels a box being drawn when disabled', async () => {
		const boxEndSpy = vi.fn();
		map.on('boxzoomend', boxEndSpy);

		finger.moveTo(100, 100).down(shift);
		await finger.moveBy(100, 100, shift);
		expect(map.getContainer().querySelectorAll('.maplair-zoom-box').length).to.equal(1);

		map.boxZoom.disable();
		expect(map.getContainer().querySelectorAll('.maplair-zoom-box').length).to.equal(0);
		expect(map.getContainer().classList.contains('maplair-crosshair')).to.be.false;
		expect(map.boxZoom.moved()).to.be.false;

		await finger.up();
		expect(boxEndSpy).not.toHaveBeenCalled();
		expect(map.getZoom()).to.equal(3);
	});

});
