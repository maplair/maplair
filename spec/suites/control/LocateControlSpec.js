import {expect, vi} from 'vite-plus/test';
import {LocateControl, MaplairMap} from 'maplair';
import UIEventSimulator from 'ui-event-simulator';
import {createContainer, removeMapContainer} from '../SpecHelper.js';

describe('LocateControl', () => {
	let container, map, geolocation;

	beforeEach(() => {
		container = createContainer('400px', '400px');
		map = new MaplairMap(container, {fadeAnimation: false, zoomAnimation: false, markerZoomAnimation: false});
		map.setView([0, 0], 2);
		geolocation = mockGeolocation();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		removeMapContainer(map, container);
	});

	// Mocks the Geolocation API: `geolocation.position(lat, lng, accuracy)` and
	// `geolocation.error(code)` report to the current watcher.
	function mockGeolocation() {
		const mock = {
			watches: 0,
			cleared: 0,
			position(latitude, longitude, accuracy = 50) {
				mock.onSuccess({coords: {latitude, longitude, accuracy}, timestamp: Date.now()});
			},
			error(code) {
				mock.onError({code, message: ''});
			},
			watchPosition(onSuccess, onError, options) {
				Object.assign(mock, {onSuccess, onError, options});
				return ++mock.watches;
			},
			clearWatch() {
				mock.cleared++;
			}
		};
		vi.spyOn(navigator, 'geolocation', 'get').mockReturnValue(mock);
		return mock;
	}

	function button() {
		return container.querySelector('.maplair-control-locate-button');
	}

	function message() {
		return container.querySelector('.maplair-control-locate-message').textContent;
	}

	it('watches the position on click and shows it with its accuracy', () => {
		const control = new LocateControl().addTo(map);
		expect(button().getAttribute('aria-pressed')).to.equal('false');
		expect(button().getAttribute('aria-label')).to.equal('Show my location');

		UIEventSimulator.fire('click', button());
		expect(geolocation.watches).to.equal(1);
		expect(geolocation.options.enableHighAccuracy).to.be.true;
		expect(control.isActive()).to.be.true;
		expect(button().getAttribute('aria-pressed')).to.equal('true');
		expect(button().parentElement.classList.contains('maplair-control-locate-waiting')).to.be.true;

		geolocation.position(47.26, 11.39, 100);
		expect(map.getCenter()).to.be.nearLatLng([47.26, 11.39]);
		expect(map.getZoom()).to.be.within(10, 16);
		expect(button().parentElement.classList.contains('maplair-control-locate-waiting')).to.be.false;
		const layers = Object.values(control._layer._layers);
		expect(layers).to.have.length(2);
		expect(layers[0].getRadius()).to.equal(100);
		expect(layers[1].getLatLng()).to.be.nearLatLng([47.26, 11.39]);
	});

	it('limits the zoom to maxZoom', () => {
		new LocateControl({maxZoom: 12}).addTo(map);
		UIEventSimulator.fire('click', button());
		geolocation.position(47.26, 11.39, 1);
		expect(map.getZoom()).to.equal(12);
	});

	it('follows the position until the map is dragged', () => {
		const control = new LocateControl().addTo(map);
		UIEventSimulator.fire('click', button());
		geolocation.position(47.26, 11.39);
		const zoom = map.getZoom();

		geolocation.position(47.3, 11.4);
		expect(map.getCenter()).to.be.nearLatLng([47.3, 11.4]);
		expect(map.getZoom()).to.equal(zoom);
		expect(control.isFollowing()).to.be.true;

		map.fire('dragstart');
		expect(control.isFollowing()).to.be.false;
		map.setView([0, 0], 3);
		geolocation.position(47.31, 11.41);
		expect(map.getCenter()).to.be.nearLatLng([0, 0]);
		expect(control._marker.getLatLng()).to.be.nearLatLng([47.31, 11.41]);

		// clicking again shows and follows the position again
		UIEventSimulator.fire('click', button());
		expect(control.isActive()).to.be.true;
		expect(control.isFollowing()).to.be.true;
		expect(map.getCenter()).to.be.nearLatLng([47.31, 11.41]);
		expect(geolocation.watches).to.equal(1);
	});

	it('stops on a click while following', () => {
		const control = new LocateControl().addTo(map);
		UIEventSimulator.fire('click', button());
		geolocation.position(47.26, 11.39);
		UIEventSimulator.fire('click', button());
		expect(control.isActive()).to.be.false;
		expect(geolocation.cleared).to.equal(1);
		expect(map.hasLayer(control._layer)).to.be.false;
		expect(button().getAttribute('aria-pressed')).to.equal('false');
	});

	it('shows a message on errors and stops', () => {
		const control = new LocateControl().addTo(map);
		UIEventSimulator.fire('click', button());
		geolocation.error(1);
		expect(control.isActive()).to.be.false;
		expect(message()).to.equal('Access to your location was denied');
		expect(button().parentElement.classList.contains('maplair-control-locate-error')).to.be.true;

		UIEventSimulator.fire('click', button());
		expect(message()).to.equal('');
		geolocation.error(3);
		expect(message()).to.equal('Your location could not be found in time');
	});

	it('stops watching when removed', () => {
		const control = new LocateControl().addTo(map);
		UIEventSimulator.fire('click', button());
		geolocation.position(47.26, 11.39);
		control.remove();
		expect(geolocation.cleared).to.equal(1);
		expect(map.hasLayer(control._layer)).to.be.false;
		expect(() => geolocation.position(47.3, 11.4)).not.to.throw();
	});

	it('does not move the map without follow', () => {
		new LocateControl({follow: false}).addTo(map);
		UIEventSimulator.fire('click', button());
		geolocation.position(47.26, 11.39);
		const center = map.getCenter();
		geolocation.position(47.4, 11.6);
		expect(map.getCenter()).to.be.nearLatLng(center);
	});
});
