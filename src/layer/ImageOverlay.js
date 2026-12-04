import {Layer} from './Layer.js';
import * as Util from '../core/Util.js';
import {LatLngBounds} from '../geo/LatLngBounds.js';
import {Point} from '../geometry/Point.js';
import * as DomUtil from '../dom/DomUtil.js';

/** @import {InteractiveLayerOptions} from './Layer.js' */
/** @import {LatLng} from '../geo/LatLng.js' */
/** @import {LatLngBoundsExpression} from '../geo/LatLngBounds.js' */
/** @import {MaplairMap} from '../map/Map.js' */
/** @import {EventListener, MaplairEvent} from '../core/Events.js' */

/**
 * Options of `ImageOverlay`.
 * @typedef {object} ImageOverlayOptions
 * @property {number} [opacity=1] The opacity of the image overlay.
 * @property {string} [alt=''] Text for the `alt` attribute of the image (useful for
 * accessibility).
 * @property {boolean} [interactive=false] If `true`, the image overlay will emit
 * [pointer events](#interactivelayeroptions) when clicked or hovered.
 * @property {boolean|string} [crossOrigin=false] Whether the crossOrigin attribute
 * will be added to the image. If a String is provided, the image will have its
 * crossOrigin attribute set to the String provided. This is needed if you want to
 * access image pixel data. Refer to
 * [CORS Settings](https://developer.mozilla.org/en-US/docs/Web/HTML/CORS_settings_attributes)
 * for valid String values.
 * @property {string} [errorOverlayUrl=''] URL to the overlay image to show in place
 * of the overlay that failed to load.
 * @property {number} [zIndex=1] The explicit
 * [zIndex](https://developer.mozilla.org/docs/Web/CSS/CSS_Positioning/Understanding_z_index)
 * of the overlay layer.
 * @property {string} [className=''] A custom class name to assign to the image. Empty
 * by default.
 * @property {boolean} [pixelated=false] Whether to scale the image with
 * nearest-neighbour interpolation (`image-rendering: pixelated`) instead of smoothing
 * it, so that its pixels stay crisp when zoomed in. Useful for raster data, pixel art
 * or scientific imagery.
 * @property {string|null} [blendMode=null] How the overlay blends with the layers below it in its
 * pane, a CSS [`mix-blend-mode`](https://developer.mozilla.org/docs/Web/CSS/mix-blend-mode),
 * e.g. `'multiply'` to darken a colored overlay with the relief of a basemap.
 * @property {string} [decoding='auto'] Tells the browser whether to decode the image
 * in a synchronous fashion, as per the
 * [`decoding` HTML attribute](https://developer.mozilla.org/en-US/docs/Web/API/HTMLImageElement/decoding).
 * If the image overlay is flickering when being added/removed, set this option to
 * `'sync'`.
 * @property {'high'|'low'|'auto'} [fetchPriority='auto'] The priority of loading the
 * image relative to other images of the page, as per the
 * [`fetchpriority` HTML attribute](https://developer.mozilla.org/en-US/docs/Web/API/HTMLImageElement/fetchPriority),
 * e.g. `'high'` for a large overlay that is the main content of the page.
 * @property {number} [padding=0.5] How much to extend the clip area around the map
 * view (relative to its size), e.g. 0.5 would be 50% of map view in each direction.
 * Higher values show less of the overlay's clipped edges when panning or zooming out,
 * but use more memory, which can crash mobile browsers with many overlays.
 * @extends InteractiveLayerOptions
 */

/**
 * Used to load and display a single image over specific bounds of the map. Extends `Layer`.
 *
 * @example
 * ```js
 * const imageUrl = 'https://maps.lib.utexas.edu/maps/historical/newark_nj_1922.jpg',
 * 	imageBounds = [[40.712216, -74.22655], [40.773941, -74.12544]];
 * new ImageOverlay(imageUrl, imageBounds).addTo(map);
 * ```
 *
 * @fires load {MaplairEvent} Fired when the ImageOverlay layer has loaded its image.
 * @fires error {MaplairEvent} Fired when the ImageOverlay layer fails to load its image.
 */
export class ImageOverlay extends Layer {

	static defaultOptions = {
		opacity: 1,
		alt: '',
		interactive: false,
		crossOrigin: false,
		errorOverlayUrl: '',
		zIndex: 1,
		className: '',
		pixelated: false,
		blendMode: null,
		decoding: 'auto',
		fetchPriority: 'auto',
		padding: 0.5
	};

	/**
	 * Instantiates an image overlay object given the URL of the image (or an image
	 * element) and the geographical bounds it is tied to.
	 * @param {string|HTMLImageElement} url
	 * @param {LatLngBoundsExpression} bounds
	 * @param {ImageOverlayOptions} [options]
	 */
	constructor(url, bounds, options) { // (String, LatLngBounds, Object)
		super();
		this._url = url;
		this._bounds = new LatLngBounds(bounds);

		Util.setOptions(this, options);

		this.callInitHooks(ImageOverlay);
	}

	/**
	 * Adds the image to the map.
	 * @type {(map: MaplairMap) => void}
	 */
	onAdd() {
		if (!this._image) {
			this._initImage();

			// clips the element to the view, so the browser never composites an element far larger than the screen
			this._clip = DomUtil.create('div', 'maplair-image-layer-clip maplair-zoom-animated');
			this._clip.append(this._image);
			this._updateZIndex();
			this._updateBlendMode();

			if (this.options.opacity < 1) {
				this._updateOpacity();
			}
		}

		if (this.options.interactive) {
			this._image.classList.add('maplair-interactive');
			this.addInteractiveTarget(this._image);
		}
		this._image.classList.toggle('maplair-pixelated', !!this.options.pixelated);

		this.getPane().append(this._clip);
		this._reset();
	}

	/**
	 * Removes the image from the map.
	 * @type {(map: MaplairMap) => void}
	 */
	onRemove() {
		this._clip.remove();
		if (this.options.interactive) {
			this.removeInteractiveTarget(this._image);
		}
	}

	_updateInteractive() {
		this._image.classList.toggle('maplair-interactive', this.options.interactive);
		if (this.options.interactive) {
			this.addInteractiveTarget(this._image);
		} else {
			this.removeInteractiveTarget(this._image);
		}
	}

	/**
	 * Sets the opacity of the overlay.
	 * @param {number} opacity
	 * @returns {this}
	 */
	setOpacity(opacity) {
		this.options.opacity = opacity;

		if (this._image) {
			this._updateOpacity();
		}
		return this;
	}

	/**
	 * Changes the [blend mode](#imageoverlayoptions-blendmode) of the overlay.
	 * @param {string|null} blendMode
	 * @returns {this}
	 */
	setBlendMode(blendMode) {
		this.options.blendMode = blendMode;
		this._updateBlendMode();
		return this;
	}

	_updateBlendMode() {
		if (this._clip) {
			this._clip.style.mixBlendMode = this.options.blendMode ?? '';
		}
	}

	/**
	 * Sets the opacity of the overlay from the given style options, e.g. by
	 * `FeatureGroup.setStyle()`.
	 * @param {{opacity?: number}} styleOpts
	 * @returns {this}
	 */
	setStyle(styleOpts) {
		if (styleOpts.opacity != null) {
			this.setOpacity(styleOpts.opacity);
		}
		return this;
	}

	/**
	 * Brings the layer to the top of all overlays.
	 * @returns {this}
	 */
	bringToFront() {
		if (this._map) {
			DomUtil.toFront(this._clip);
		}
		return this;
	}

	/**
	 * Brings the layer to the bottom of all overlays.
	 * @returns {this}
	 */
	bringToBack() {
		if (this._map) {
			DomUtil.toBack(this._clip);
		}
		return this;
	}

	/**
	 * Changes the URL of the image.
	 * @param {string} url
	 * @returns {this}
	 */
	setUrl(url) {
		this._url = url;

		if (this._image) {
			this._image.src = url;
		}
		return this;
	}

	/**
	 * Update the bounds that this ImageOverlay covers.
	 * @param {LatLngBoundsExpression} bounds
	 * @returns {this}
	 */
	setBounds(bounds) {
		this._bounds = new LatLngBounds(bounds);

		if (this._map) {
			this._reset();
		}
		return this;
	}

	/**
	 * Returns the map events the overlay listens to.
	 * @returns {Record<string, EventListener>}
	 */
	getEvents() {
		return {
			zoom: this._reset,
			viewreset: this._reset,
			moveend: this._reset,
			zoomanim: this._animateZoom
		};
	}

	/**
	 * Changes the [zIndex](#imageoverlay-zindex) of the image overlay.
	 * @param {number} value
	 * @returns {this}
	 */
	setZIndex(value) {
		this.options.zIndex = value;
		this._updateZIndex();
		return this;
	}

	/**
	 * Get the bounds that this ImageOverlay covers.
	 * @returns {LatLngBounds}
	 */
	getBounds() {
		return this._bounds;
	}

	/**
	 * Returns the instance of
	 * [`HTMLImageElement`](https://developer.mozilla.org/docs/Web/API/HTMLImageElement)
	 * used by this overlay (`HTMLVideoElement` for `VideoOverlay`, `SVGElement` for
	 * `SVGOverlay`).
	 * @returns {HTMLElement|SVGElement}
	 */
	getElement() {
		return this._image;
	}

	_initImage() {
		const wasElementSupplied = this._url instanceof HTMLImageElement;
		const img = this._image = wasElementSupplied ? this._url : DomUtil.create('img');

		img.classList.add('maplair-image-layer');
		if (this.options.className) { img.classList.add(...Util.splitWords(this.options.className)); }

		img.onload = this.fire.bind(this, 'load');
		img.onerror = this._overlayOnError.bind(this);

		if (this.options.crossOrigin || this.options.crossOrigin === '') {
			img.crossOrigin = this.options.crossOrigin === true ? '' : this.options.crossOrigin;
		}

		img.decoding = this.options.decoding;
		if (this.options.fetchPriority !== 'auto') { img.fetchPriority = this.options.fetchPriority; }

		if (wasElementSupplied) {
			this._url = img.src;
			return;
		}

		img.src = this._url;
		img.alt = this.options.alt;
	}

	_animateZoom(e) {
		const scale = this._map.getZoomScale(e.zoom),
		offset = this._map._latLngToNewLayerPoint(this._bounds.getNorthWest(), e.zoom, e.center);

		// the element's offset within the clip is the clip corner's offset from the overlay's corner, reversed
		DomUtil.setTransform(this._clip, offset.subtract(DomUtil.getPosition(this._image).multiplyBy(scale)), scale);
	}

	_reset() {
		const image = this._image,
		clip = this._clip,
		map = this._map,
		min = map._snapLayerPoint(map.latLngToLayerPoint(this._bounds.getNorthWest())),
		max = map._snapLayerPoint(map.latLngToLayerPoint(this._bounds.getSouthEast())),
		// the bounding box of the (possibly rotated) view, extended by the padding
		pixelBounds = map.getPixelBounds(),
		viewSize = pixelBounds.getSize(),
		padding = this.options.padding,
		viewMin = pixelBounds.min.subtract(map.getPixelOrigin()).subtract(viewSize.multiplyBy(padding)).round(),
		viewMax = viewMin.add(viewSize.multiplyBy(1 + 2 * padding)).round(),
		clipMin = new Point(Math.max(min.x, viewMin.x), Math.max(min.y, viewMin.y)),
		clipMax = new Point(Math.min(max.x, viewMax.x), Math.min(max.y, viewMax.y));

		DomUtil.setPosition(clip, clipMin);
		clip.style.width  = `${Math.max(0, clipMax.x - clipMin.x)}px`;
		clip.style.height = `${Math.max(0, clipMax.y - clipMin.y)}px`;

		DomUtil.setPosition(image, min.subtract(clipMin), true);
		image.style.width  = `${max.x - min.x}px`;
		image.style.height = `${max.y - min.y}px`;
	}

	_updateOpacity() {
		this._image.style.opacity = `${this.options.opacity}`;
	}

	_updateZIndex() {
		if (this._clip && this.options.zIndex != null) {
			this._clip.style.zIndex = `${this.options.zIndex}`;
		}
	}

	_overlayOnError() {
		this.fire('error');

		const errorUrl = this.options.errorOverlayUrl;
		if (errorUrl && this._url !== errorUrl) {
			this._url = errorUrl;
			this._image.src = errorUrl;
		}
	}

	/**
	 * Returns the center of the ImageOverlay.
	 * @returns {LatLng}
	 */
	getCenter() {
		return this._bounds.getCenter();
	}

	// like on paths, popups open where the overlay was clicked, so another click moves them
	_togglesPopupOnClick() {
		return false;
	}
}
