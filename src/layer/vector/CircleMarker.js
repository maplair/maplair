import {Path} from './Path.js';
import * as Util from '../../core/Util.js';
import {LatLng} from '../../geo/LatLng.js';
import {Bounds} from '../../geometry/Bounds.js';
import {pointToGeoJSON} from '../GeoJSONUtil.js';
/** @import {MaplairMap} from '../../map/Map.js' */
/** @import {Feature} from 'geojson' */
/** @import {LatLngExpression} from '../../geo/LatLng.js' */
/** @import {MaplairEvent} from '../../core/Events.js' */
/** @import {PathOptions} from './Path.js' */


/**
 * Options of `CircleMarker`.
 * @typedef {object} CircleMarkerOptions
 * @property {boolean} [fill=true] Whether to fill the circle with color.
 * @property {number} [radius=10] Radius of the circle marker, in CSS pixels.
 * @extends PathOptions
 */

/**
 * The event object of `move` of circle markers.
 * @typedef {object} CircleMarkerMoveEvent
 * @property {LatLng} oldLatLng The previous position of the circle marker.
 * @property {LatLng} latlng The new position of the circle marker.
 * @extends MaplairEvent
 */

/**
 * A circle of a fixed size with radius specified in CSS pixels. Extends `Path`.
 *
 * @fires move {CircleMarkerMoveEvent} Fired when the marker is moved via
 * [`setLatLng`](#circlemarker-setlatlng). Old and new coordinates are included in
 * event arguments as `oldLatLng`, `latlng`.
 */
export class CircleMarker extends Path {

	static defaultOptions = {
		fill: true,
		radius: 10
	};

	/**
	 * Instantiates a circle marker object given a geographical point, and an optional
	 * options object.
	 * @param {LatLngExpression} latlng
	 * @param {CircleMarkerOptions} [options]
	 */
	constructor(latlng, options) {
		super();
		Util.setOptions(this, options);
		this._latlng = new LatLng(latlng);
		this.setRadius(this.options.radius);

		this.callInitHooks(CircleMarker);
	}

	/**
	 * @param {MaplairMap} map
	 */
	beforeAdd(map) {
		super.beforeAdd(map);
		// before the marker is drawn, see `DisplaceHandler`
		map._displaceHandler?._beforeMarkerAdd(this);
	}

	/**
	 * Sets the position of a circle marker to a new location.
	 * @param {LatLngExpression} latlng
	 * @returns {this}
	 */
	setLatLng(latlng) {
		const oldLatLng = this._latlng;
		this._latlng = new LatLng(latlng);
		this.redraw();

		return this.fire('move', {oldLatLng, latlng: this._latlng});
	}

	/**
	 * Returns the current geographical position of the circle marker.
	 * @returns {LatLng}
	 */
	getLatLng() {
		return this._latlng;
	}

	/**
	 * Sets the radius of a circle marker. Units are in CSS pixels.
	 * @param {number} radius
	 * @returns {this}
	 */
	setRadius(radius) {
		const r = Util.toNumber(radius);
		if (isNaN(r)) { throw new Error(`Invalid radius: ${radius}`); }
		/** @type {number} */
		this._radius = this.options.radius = r;
		return this.redraw();
	}

	/**
	 * Returns the current radius of the circle. Units are in CSS pixels.
	 * @returns {number}
	 */
	getRadius() {
		return this._radius;
	}

	/**
	 * Changes the appearance of the circle marker, also its `radius`.
	 * @param {CircleMarkerOptions} options
	 * @returns {this}
	 */
	setStyle(options) {
		super.setStyle(options);
		// GeoJSON.resetStyle restores the layer options before applying the style.
		const radius = this.options.radius;
		if (radius !== undefined && radius !== this._radius) {
			this.setRadius(radius);
		}
		return this;
	}

	_project() {
		// snapped to whole pixels: subpixel precision is invisible on markers but slows down rendering many of them
		this._point = this._renderer._latLngToLayerPoint(this._latlng)._round();
		this._pxRadius = this._radius;
		this._updateBounds();
	}

	_updateBounds() {
		const r = this._pxRadius,
		r2 = this._pxRadiusY ?? r,
		w = this._clickTolerance(),
		p = [r + w, r2 + w];
		this._pxBounds = new Bounds(this._point.subtract(p), this._point.add(p));
	}

	_update() {
		if (this._map) {
			this._updatePath();
		}
	}

	_updatePath() {
		this._renderer._updateCircle(this);
	}

	_empty() {
		return this._pxRadius && !this._renderer._bounds.intersects(this._pxBounds);
	}

	// Needed by the `Canvas` renderer for interactivity
	_containsPoint(p) {
		// Canvas paints with a minimum radius of one pixel on each axis.
		const w = this._clickTolerance(),
		rx = Math.max(this._pxRadius, 1) + w,
		ry = Math.max(this._pxRadiusY ?? this._pxRadius, 1) + w,
		{x, y} = p.subtract(this._point);
		return (x * ry) ** 2 + (y * rx) ** 2 <= (rx * ry) ** 2;
	}

	/**
	 * Coordinates values are rounded with [`formatNum`](#util-formatnum) to the
	 * given `precision`. Returns a [`GeoJSON`](https://en.wikipedia.org/wiki/GeoJSON)
	 * representation of the circle marker (as a GeoJSON `Point` Feature).
	 * @param {number|false} [precision]
	 * @returns {Feature}
	 */
	toGeoJSON(precision) {
		return pointToGeoJSON(this, precision);
	}
}
