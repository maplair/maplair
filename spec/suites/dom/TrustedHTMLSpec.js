import {expect, vi} from 'vite-plus/test';
import {AttributionControl, FullscreenControl, LocateControl, MaplairMap, SearchControl, TileLayer} from 'maplair';
import {RotateControl} from 'maplair/map-rotation';
import UIEventSimulator from 'ui-event-simulator';
import {createContainer, removeMapContainer} from '../SpecHelper.js';

describe('Trusted Types', () => {
	let container, map;

	beforeEach(() => {
		container = createContainer();
	});

	afterEach(() => {
		removeMapContainer(map, container);
		vi.restoreAllMocks();
	});

	// records the HTML set with innerHTML and insertAdjacentHTML, which pages enforcing Trusted Types only allow as
	// `TrustedHTML`
	function recordHTML() {
		const html = [],
		{set} = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML'),
		{insertAdjacentHTML} = Element.prototype;
		vi.spyOn(Element.prototype, 'innerHTML', 'set').mockImplementation(function (value) {
			html.push(value);
			set.call(this, value);
		});
		vi.spyOn(Element.prototype, 'insertAdjacentHTML').mockImplementation(function (position, value) {
			html.push(value);
			insertAdjacentHTML.call(this, position, value);
		});
		return html;
	}

	it('sets only TrustedHTML as HTML in the controls', () => {
		const policy = trustedTypes.createPolicy('maplair-spec', {createHTML: s => s});
		const html = recordHTML();
		map = new MaplairMap(container).setView([0, 0], 2);
		new TileLayer('', {attribution: policy.createHTML('&copy; <a href="https://osm.org">OSM</a>')}).addTo(map);
		map.attributionControl.addAttribution('Plain text');
		new LocateControl().addTo(map);
		new FullscreenControl().addTo(map);
		new RotateControl().addTo(map);
		new SearchControl({geocoder: () => Promise.resolve([])}).addTo(map);
		UIEventSimulator.fire('keydown', container, {key: '?'});

		expect(html.length).to.be.greaterThan(5);
		for (const value of html) {
			if (value !== 'Plain text') { expect(value).to.be.instanceOf(TrustedHTML); }
		}
		expect(map.attributionControl.getContainer().textContent).to.contain('OSM');
		expect(map.zoomControl.getContainer().querySelector('svg')).to.be.ok;
	});

	it('doesn\'t pass other HTML through the policy of Maplair', () => {
		recordHTML();
		const control = new AttributionControl({prefix: '<b>prefix</b>'});
		map = new MaplairMap(container, {attributionControl: false}).setView([0, 0], 2);
		control.addTo(map);
		expect(Element.prototype.insertAdjacentHTML.mock.calls[0][1]).to.equal('<b>prefix</b>');
	});
});
