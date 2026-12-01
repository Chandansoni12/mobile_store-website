import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGridItemLayout,
  computeMorphDelay,
  computeRingItemLayout,
  computeStageMetrics,
  generateCodeMarkPath,
  modIndex,
  shortestDelta,
  stepSpring,
  wrapAngle,
} from './ringMath';

test('wrapAngle normalizes angles into (-PI, PI]', () => {
  assert.ok(Math.abs(wrapAngle(0)) < 1e-9);
  assert.ok(Math.abs(wrapAngle(Math.PI * 2)) < 1e-9);
  assert.ok(Math.abs(wrapAngle(Math.PI * 1.5) - -Math.PI * 0.5) < 1e-9);
  assert.ok(Math.abs(wrapAngle(-Math.PI) - Math.PI) < 1e-9);
});

test('shortestDelta picks minimal signed ring rotation', () => {
  assert.equal(shortestDelta(0, 1, 9), 1);
  assert.equal(shortestDelta(0, 8, 9), -1);
  assert.equal(shortestDelta(8, 0, 9), 1);
  assert.equal(shortestDelta(2, 6, 9), 4);
  assert.equal(shortestDelta(2, 7, 9), -4);
  assert.equal(modIndex(-1, 9), 8);
});

test('front ring item is sharp, largest, and centered while distant neighbors blur and shrink', () => {
  const metrics = computeStageMetrics(1440, 900, 1440);
  const front = computeRingItemLayout(0, 0, metrics);
  const neighbor = computeRingItemLayout(1, 0, metrics);
  const far = computeRingItemLayout(4, 0, metrics);

  assert.equal(Math.round(front.x), 720);
  assert.equal(front.blur, 0);
  assert.ok(front.scale > neighbor.scale);
  assert.ok(neighbor.scale > far.scale);
  assert.ok(neighbor.blur > 0);
  assert.ok(far.blur <= 6.5 && far.blur > neighbor.blur);
  assert.ok(front.zIndex > neighbor.zIndex);
});

test('critically damped spring converges smoothly to goal without overshooting wildly', () => {
  let state = { pos: -1.15, vel: 0 };
  let settled = false;
  for (let i = 0; i < 180; i++) {
    const res = stepSpring(state, 0, 1 / 60);
    state = res.next;
    settled = res.settled;
    if (settled) break;
  }
  assert.equal(settled, true);
  assert.equal(state.pos, 0);
  assert.equal(state.vel, 0);
});

test('grid layout places 9 items in 3x3 rows and columns with zero blur', () => {
  const metrics = computeStageMetrics(1440, 900, 1440);
  const topLeft = computeGridItemLayout(0, metrics);
  const center = computeGridItemLayout(4, metrics);
  const bottomRight = computeGridItemLayout(8, metrics);

  assert.equal(topLeft.row, 0);
  assert.equal(topLeft.col, 0);
  assert.equal(center.row, 1);
  assert.equal(center.col, 1);
  assert.equal(bottomRight.row, 2);
  assert.equal(bottomRight.col, 2);
  assert.equal(center.blur, 0);
  assert.ok(bottomRight.x > center.x && center.x > topLeft.x);
  assert.ok(bottomRight.y > center.y && center.y > topLeft.y);
});

test('morph delay increases with angular distance from front item', () => {
  assert.equal(computeMorphDelay(0, true), 0);
  assert.ok(computeMorphDelay(Math.PI, true) > computeMorphDelay(Math.PI / 4, true));
});

test('code mark SVG path is deterministic and non-empty', () => {
  const p1 = generateCodeMarkPath(7);
  const p2 = generateCodeMarkPath(7);
  assert.equal(p1, p2);
  assert.ok(p1.length > 500);
});

test('mobile hero ring keeps front monolith cleanly below the 56px top bar and above the bottom dock', () => {
  const mobileMetrics = computeStageMetrics(390, 700, 390);
  const front = computeRingItemLayout(0, 0, mobileMetrics);
  const cardTop = front.y - mobileMetrics.modelH * front.scale;
  assert.ok(cardTop >= 60, `Expected cardTop (${cardTop}) >= 60px so header never clips it`);
  assert.ok(front.y <= 600, `Expected cardBottom (${front.y}) <= 600px above bottom dock`);
});
