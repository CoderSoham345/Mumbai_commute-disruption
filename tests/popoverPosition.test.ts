import test from 'node:test';
import assert from 'node:assert/strict';
import { popoverPosition } from '../src/utils/popoverPosition';

const popover = { width: 240, height: 60 };
const pinAt = (left: number, top: number) => ({ left, top, width: 20, height: 10 });

for (const viewport of [360, 380, 400]) {
  const map = { left: 42, top: 300, width: viewport - 84, height: 520 };

  test(`popover stays inside the map at ${viewport}px, wherever the pin is`, () => {
    for (let x = map.left; x <= map.left + map.width - 20; x += 4) {
      const { left } = popoverPosition(pinAt(x, 500), popover, map);
      assert.ok(left >= 8, `left edge at ${x}: ${left}`);
      assert.ok(left + popover.width <= map.width - 8, `right edge at ${x}: ${left}`);
    }
  });
}

const wideMap = { left: 100, top: 50, width: 800, height: 500 };

test('popover is centered under a pin that has room around it', () => {
  assert.deepEqual(popoverPosition(pinAt(500, 200), popover, wideMap), { left: 290, top: 168 });
});

test('popover moves above a pin near the bottom', () => {
  assert.equal(popoverPosition(pinAt(500, 520), popover, wideMap).top, 402);
});

test('popover never starts above the map', () => {
  const shortMap = { ...wideMap, height: 80 };
  assert.equal(popoverPosition(pinAt(500, 90), popover, shortMap).top, 8);
});
