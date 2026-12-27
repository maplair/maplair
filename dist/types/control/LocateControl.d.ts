import type { I18n } from '../core/I18n.js';
import type { builtinHTML, setHTML } from '../dom/TrustedHTML.js';
import type { ControlOptions } from './Control.js';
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
    static defaultOptions: Partial<LocateControlOptions>;
    /**
     * Creates a locate control.
     * @param {...LocateControlOptions} args The options.
     */
    constructor(options?: LocateControlOptions);
    /**
     * Starts showing the user's position, following it with the `follow` option.
     * @returns {this}
     */
    start(): this;
    /**
     * Stops showing the user's position.
     * @returns {this}
     */
    stop(): this;
    /**
     * Returns whether the user's position is shown.
     * @returns {boolean}
     */
    isActive(): boolean;
    /**
     * Returns whether the map follows the user's position.
     * @returns {boolean}
     */
    isFollowing(): boolean;
    /** The options of the LocateControl, see [the options](#locatecontroloptions). */
    options: LocateControlOptions;
}
/**
 * Options of `LocateControl`.
 */
export interface LocateControlOptions extends ControlOptions {
    /**
     * The position of the control (one of the map
     * corners). Possible values are `'topleft'`, `'topright'`, `'bottomleft'` or
     * `'bottomright'`.
     * @default 'topleft'
     */
    position?: string;
    /**
     * The HTML content of the button, by default a location icon.
     */
    text?: string;
    /**
     * The options of [`map.locate()`](#map-locate),
     * by default watching the position with high accuracy. `setView` is ignored, see `follow`.
     */
    locateOptions?: LocateOptions;
    /**
     * The maximum zoom when showing the position.
     * @default 16
     */
    maxZoom?: number;
    /**
     * Whether the map follows the position until the user
     * drags the map; clicking the button again then follows it again.
     * @default true
     */
    follow?: boolean;
    /**
     * The style of the dot at the position.
     */
    markerStyle?: CircleMarkerOptions;
    /**
     * The style of the circle showing the accuracy of
     * the position.
     */
    circleStyle?: PathOptions;
}
import { Control } from './Control.js';
import { LayerGroup } from '../layer/LayerGroup.js';
import type { LocationEvent } from '../core/Events.js';
import { Circle } from '../layer/vector/Circle.js';
import { CircleMarker } from '../layer/vector/CircleMarker.js';
import type { MaplairErrorEvent } from '../core/Events.js';
import type { LocateOptions } from '../map/Map.js';
import type { CircleMarkerOptions } from '../layer/vector/CircleMarker.js';
import type { PathOptions } from '../layer/vector/Path.js';
