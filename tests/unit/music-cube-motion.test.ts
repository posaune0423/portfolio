import assert from "node:assert/strict";

import { test } from "vite-plus/test";

import { getGridPose, getReturnIndex, getReturnSpin } from "../../src/lib/music-cube-motion";

test("Back follows the selected cube during zoom, the active track after a change, and stops only once", () => {
  const selection = { cursorIndex: 13, transportIndex: 4 };
  assert.equal(getReturnIndex({ ...selection, viewMode: "transition" }, 0), 13);
  assert.equal(getReturnIndex({ ...selection, viewMode: "player" }, 12), 12);
  assert.equal(getReturnIndex({ ...selection, viewMode: "returning" }, 12), null);
  assert.equal(getReturnIndex({ ...selection, viewMode: "grid" }, 12), null);
});

test("Back preserves the live spin velocity before easing to the nearest upright face", () => {
  for (const turns of [0.08, 0.49, 0.51, 2.85, 3.999]) {
    const { angle, firstControl } = getReturnSpin(turns);
    assert.ok(Math.abs(angle) <= 180);
    assert.ok(Math.abs((turns * 360 - angle) % 360) < 1e-6);
    const degreesPerMs = (-angle * 3 * firstControl) / 900;
    assert.ok(Math.abs(degreesPerMs - 360 / 14000) < 1e-8);
  }
  assert.equal(getReturnSpin(2).angle, 0);
});

test("grid pose keeps the perspective origin, depth and cursor lift in scaled grid coordinates", () => {
  const pose = getGridPose({
    camera: { left: 20, top: 100, width: 280, height: 200 },
    dock: { left: 96, top: 240, width: 128, height: 128 },
    origin: 0.32,
    zoom: 0.8,
    offsetX: -39,
    offsetY: 48,
    size: 64,
    lift: -6,
    scale: 0.5,
  });
  assert.deepEqual([pose.x, pose.y, pose.pivot], [0, -140, 36]);
  assert.ok(Math.abs(pose.localX + 31.2) < 1e-6);
  assert.ok(Math.abs(pose.localY - 33.6) < 1e-6);
  assert.equal(pose.z, 25.6);
  assert.equal(pose.depthScale, 0.4);
  assert.equal(pose.faceScale, 0.2);
});
