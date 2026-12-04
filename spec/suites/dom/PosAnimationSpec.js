import {expect, vi} from 'vite-plus/test';
import {PosAnimation} from '../../../src/dom/PosAnimation.js';
import * as DomUtil from '../../../src/dom/DomUtil.js';
import {Point} from '../../../src/geometry/Point.js';

describe('PosAnimation', () => {
	let anim, el;

	beforeEach(() => {
		vi.useFakeTimers({toFake: ['Date', 'requestAnimationFrame', 'cancelAnimationFrame']});
		anim = new PosAnimation();
		el = document.createElement('div');
		DomUtil.setPosition(el, new Point(0, 0));
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('moves the element to the target and fires end once', () => {
		const end = vi.fn();
		anim.on('end', end);
		anim.run(el, new Point(100, 0), 0.1);
		vi.advanceTimersByTime(200);
		expect(DomUtil.getPosition(el)).to.eql(new Point(100, 0));
		expect(end).toHaveBeenCalledOnce();
	});

	it('keeps a run started from the final step of the previous one', () => {
		let replaced = false;
		anim.on('step', () => {
			if (!replaced && DomUtil.getPosition(el).x === 100) {
				replaced = true;
				anim.run(el, new Point(200, 0), 0.1);
			}
		});
		anim.run(el, new Point(100, 0), 0.1);
		vi.advanceTimersByTime(300);
		expect(DomUtil.getPosition(el)).to.eql(new Point(200, 0));
	});

	it('does not recurse when stopped from a step listener', () => {
		const step = vi.fn(() => anim.stop()), end = vi.fn();
		anim.on({step, end});
		anim.run(el, new Point(100, 0), 1);
		vi.advanceTimersByTime(20);
		expect(step).toHaveBeenCalledTimes(2);
		expect(end).toHaveBeenCalledOnce();
	});

	it('fires end once when stopped after the duration elapsed', () => {
		const end = vi.fn();
		anim.on('end', end);
		anim.run(el, new Point(100, 0), 0.1);
		vi.setSystemTime(Date.now() + 200);
		anim.stop();
		expect(DomUtil.getPosition(el)).to.eql(new Point(100, 0));
		expect(end).toHaveBeenCalledOnce();
	});
});
