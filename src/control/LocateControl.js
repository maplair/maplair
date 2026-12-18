import {Control} from './Control.js';
import * as DomUtil from '../dom/DomUtil.js';
import * as DomEvent from '../dom/DomEvent.js';
import {I18n} from '../core/I18n.js';
import {Circle} from '../layer/vector/Circle.js';
import {CircleMarker} from '../layer/vector/CircleMarker.js';
import {LayerGroup} from '../layer/LayerGroup.js';
import {builtinHTML, setHTML} from '../dom/TrustedHTML.js';
/** @import {ControlOptions} from './Control.js' */
/** @import {LocateOptions} from '../map/Map.js' */
/** @import {LocationEvent, MaplairErrorEvent} from '../core/Events.js' */
/** @import {PathOptions} from '../layer/vector/Path.js' */
/** @import {CircleMarkerOptions} from '../layer/vector/CircleMarker.js' */

const locateIcon = /* @__PURE__ */ builtinHTML('<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M7 0h2v2.07A6 6 0 0 1 13.93 7H16v2h-2.07A6 6 0 0 1 9 13.93V16H7v-2.07A6 6 0 0 1 2.07 9H0V7h2.07A6 6 0 0 1 7 2.07zm1 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8m0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4"/></svg>');

/**
 * Options of `LocateControl`.
 * @typedef {object} LocateControlOptions
 * @property {string} [position='topleft'] The position of the control (one of the map
 * corners). Possible values are `'topleft'`, `'topright'`, `'bottomleft'` or
 * `'bottomright'`.
 * @property {string} [text] The HTML content of the button, by default a location icon.
 * @property {LocateOptions} [locateOptions] The options of [`map.locate()`](#map-locate),
 * by default watching the position with high accuracy. `setView` is ignored, see `follow`.
 * @property {number} [maxZoom=16] The maximum zoom when showing the position.
 * @property {boolean} [follow=true] Whether the map follows the position until the user
 * drags the map; clicking the button again then follows it again.
 * @property {CircleMarkerOptions} [markerStyle] The style of the dot at the position.
 * @property {PathOptions} [circleStyle] The style of the circle showing the accuracy of
 * the position.
 * @extends ControlOptions
 */

/**
 * A control with a button showing the user's position on the map, using the
 * [Geolocation API](https://developer.mozilla.org/docs/Web/API/Geolocation_API) through
 * [`map.locate()`](#map-locate): a dot at the position and a circle of its accuracy. The map
 * follows the position until the user drags it; clicking the button then shows the position
 * again, clicking it while following stops showing the position. Errors (e.g. when the user
 * denies access to the location) are shown below the button. The browser asks for permission
 * on the first click, and only on secure origins (HTTPS).
 *
 * @example
 * ```js
 * new LocateControl({maxZoom: 14}).addTo(map);
 * ```
 */
export class LocateControl extends Control {

	static defaultOptions = {
		position: 'topleft',
		text: locateIcon,
		locateOptions: {watch: true, enableHighAccuracy: true},
		maxZoom: 16,
		follow: true,
		markerStyle: {
			radius: 7,
			weight: 2,
			color: '#fff',
			fillColor: '#3388ff',
			fillOpacity: 1,
			interactive: false
		},
		circleStyle: {
			weight: 1,
			color: '#3388ff',
			fillOpacity: 0.15,
			interactive: false
		}
	};

	/**
	 * Creates a locate control.
	 * @param {...LocateControlOptions} args The options.
	 */
	constructor(...args) {
		super(...args);
		this._active = false;
		this._following = false;
		this.callInitHooks(LocateControl);
	}

	/**
	 * @internal
	 * @returns {HTMLElement}
	 */
	onAdd() {
		const className = 'maplair-control-locate',
		container = DomUtil.create('div', `${className} maplair-bar`),
		button = this._button = DomUtil.create('button', `${className}-button`, container);
		button.type = 'button';
		setHTML(button, this.options.text);
		button.title = I18n.translate('Show my location');
		button.setAttribute('aria-label', button.title);

		this._message = DomUtil.create('div', `${className}-message`, container);
		this._message.role = 'status';

		this._layer = new LayerGroup();

		DomEvent.disableClickPropagation(container);
		DomEvent.on(button, 'click', DomEvent.stop);
		DomEvent.on(button, 'click', this._onClick, this);

		this._update();
		return container;
	}

	/** @internal */
	onRemove() {
		this.stop();
	}

	/**
	 * Starts showing the user's position, following it with the `follow` option.
	 * @returns {this}
	 */
	start() {
		const map = this._map;
		if (!map) { return this; }
		this._following = this.options.follow;
		this._showMessage('');
		if (this._latlng) {
			this._setView();
		}
		if (!this._active) {
			this._active = true;
			map.on({
				locationfound: this._onLocationFound,
				locationerror: this._onLocationError,
				dragstart: this._onDragStart
			}, this);
			this._layer.addTo(map);
			map.locate({...this.options.locateOptions, setView: false});
		}
		this._update();
		return this;
	}

	/**
	 * Stops showing the user's position.
	 * @returns {this}
	 */
	stop() {
		const map = this._map;
		if (this._active && map) {
			map.stopLocate();
			map.off({
				locationfound: this._onLocationFound,
				locationerror: this._onLocationError,
				dragstart: this._onDragStart
			}, this);
		}
		this._layer?.clearLayers().remove();
		this._active = this._following = false;
		this._latlng = this._bounds = undefined;
		if (this._button) { this._update(); }
		return this;
	}

	/**
	 * Returns whether the user's position is shown.
	 * @returns {boolean}
	 */
	isActive() {
		return this._active;
	}

	/**
	 * Returns whether the map follows the user's position.
	 * @returns {boolean}
	 */
	isFollowing() {
		return this._active && this._following;
	}

	_onClick() {
		if (this._active && (this._following || !this.options.follow)) {
			this.stop();
		} else {
			this.start();
		}
	}

	_onDragStart() {
		if (this._following) {
			this._following = false;
			this._update();
		}
	}

	/** @param {LocationEvent} e */
	_onLocationFound(e) {
		const first = !this._latlng;
		this._latlng = e.latlng;
		this._bounds = e.bounds;
		this._showMessage('');

		if (first) {
			this._circle = new Circle(e.latlng, {...this.options.circleStyle, radius: e.accuracy});
			this._marker = new CircleMarker(e.latlng, this.options.markerStyle);
			this._layer.addLayer(this._circle).addLayer(this._marker);
		} else {
			this._circle.setLatLng(e.latlng).setRadius(e.accuracy);
			this._marker.setLatLng(e.latlng);
		}

		if (first || this._following) {
			this._setView(!first);
		}
		this._update();
	}

	/** @param {MaplairErrorEvent & {code?: number}} e */
	_onLocationError(e) {
		const message = e.code === 1 ? I18n.translate('Access to your location was denied') :
			e.code === 3 ? I18n.translate('Your location could not be found in time') :
			I18n.translate('Your location is not available');
		this.stop();
		this._showMessage(message);
	}

	// Shows the position, panning only when following a position already shown.
	_setView(pan) {
		const map = this._map;
		if (pan) {
			map.panTo(this._latlng);
		} else {
			const zoom = Math.min(map.getBoundsZoom(this._bounds), this.options.maxZoom);
			map.setView(this._latlng, zoom);
		}
	}

	_showMessage(message) {
		this._message.textContent = message;
		this._button.parentElement.classList.toggle('maplair-control-locate-error', !!message);
	}

	_update() {
		const container = this._button.parentElement;
		container.classList.toggle('maplair-control-locate-active', this._active);
		container.classList.toggle('maplair-control-locate-following', this.isFollowing());
		container.classList.toggle('maplair-control-locate-waiting', this._active && !this._latlng);
		this._button.setAttribute('aria-pressed', `${this._active}`);
	}
}
