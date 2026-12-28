import test from 'node:test';
import assert from 'node:assert/strict';
import { restingPaperZ } from '../js/book-surface.mjs';
import {
  MAX_CURL_ANGLE,
  computeObliqueCurlAngle,
  dampCurlAngle,
  computeCurlProfile,
  evaluateCurlVertex,
  deformCurlBuffers,
  decideDragRelease,
  computeCornerPeek
} from '../js/book-curl-geometry.js';

const W = 2.65;
const H = 3.65;

test('2D pointer vertical grab and drag offset produce signed oblique crease angles within [-35°, +35°]', () => {
  // Top-right corner pulled down-left -> positive theta (crease tilts up, top corner peels down-left)
  const topPeel = computeObliqueCurlAngle({ grabV: 0.92, currentV: 0.55 });
  assert.ok(topPeel > 0.45 && topPeel <= MAX_CURL_ANGLE + 1e-9, `topPeel=${topPeel}`);

  // Bottom-right corner pulled up-left -> negative theta (crease tilts down, bottom corner peels up-left)
  const bottomPeel = computeObliqueCurlAngle({ grabV: 0.08, currentV: 0.45 });
  assert.ok(bottomPeel < -0.45 && bottomPeel >= -MAX_CURL_ANGLE - 1e-9, `bottomPeel=${bottomPeel}`);

  // Middle horizontal pull -> near-zero vertical crease
  const midPull = computeObliqueCurlAngle({ grabV: 0.5, currentV: 0.5 });
  assert.equal(midPull, 0);

  // Moving finger up/down mid-drag dynamically tilts the crease angle
  const midPulledDown = computeObliqueCurlAngle({ grabV: 0.5, currentV: 0.2 });
  const midPulledUp = computeObliqueCurlAngle({ grabV: 0.5, currentV: 0.8 });
  assert.ok(midPulledDown > 0.2);
  assert.ok(midPulledUp < -0.2);

  // Extreme off-page coordinates stay strictly clamped to [-35°, +35°]
  assert.equal(computeObliqueCurlAngle({ grabV: 5, currentV: -5 }), MAX_CURL_ANGLE);
  assert.equal(computeObliqueCurlAngle({ grabV: -5, currentV: 5 }), -MAX_CURL_ANGLE);

  // Damping smoothly interpolates and clamps
  const damped = dampCurlAngle(0, MAX_CURL_ANGLE, 0.25);
  assert.ok(Math.abs(damped - MAX_CURL_ANGLE * 0.25) < 1e-9);
});

test('spine edge x0 = 0 stays invariantly bound at x = 0 across all progress and oblique angles', () => {
  for (const theta of [-MAX_CURL_ANGLE, -0.3, 0, 0.3, MAX_CURL_ANGLE]) {
    for (let step = 0; step <= 25; step++) {
      const q = step / 25;
      const profile = computeCurlProfile(q, theta, W, H);
      for (const reverse of [false, true]) {
        for (const y0 of [-H / 2, -H / 4, 0, H / 4, H / 2]) {
          const v = evaluateCurlVertex(0, y0, profile, { width: W, height: H, reverse });
          assert.ok(Math.abs(v.x) < 1e-6, `spine tore at q=${q}, theta=${theta}, y0=${y0}: x=${v.x}`);
          assert.ok(Math.abs(v.y - y0) < 1e-6, `spine shifted vertically at q=${q}, y=${v.y}`);
        }
      }
    }
  }
});

test('curl starts flat on origin page, ends flat on destination page, and preserves strict Z clearance', () => {
  for (const reverse of [false, true]) {
    for (const theta of [-MAX_CURL_ANGLE, 0, MAX_CURL_ANGLE]) {
      const startProfile = computeCurlProfile(0, theta, W, H);
      const endProfile = computeCurlProfile(1, theta, W, H);
      for (const x0 of [0, W * 0.5, W]) {
        for (const y0 of [-H / 2, 0, H / 2]) {
          const vStart = evaluateCurlVertex(x0, y0, startProfile, { width: W, height: H, reverse });
          const vEnd = evaluateCurlVertex(x0, y0, endProfile, { width: W, height: H, reverse });
          const expectedStartX = reverse ? -x0 : x0;
          const expectedEndX = reverse ? x0 : -x0;
          assert.ok(Math.abs(vStart.x - expectedStartX) < 1e-6);
          assert.ok(Math.abs(vStart.y - y0) < 1e-6);
          assert.ok(Math.abs(vEnd.x - expectedEndX) < 1e-6);
          assert.ok(Math.abs(vEnd.y - y0) < 1e-6);
        }
      }

      // Every vertex clears both resting pages (0.009 + 0.04*sin(pi*u)) across the entire turn
      for (const q of [0, 0.02, 0.15, 0.35, 0.5, 0.72, 0.9, 0.99, 1]) {
        const profile = computeCurlProfile(q, theta, W, H);
        for (let r = 0; r <= 12; r++) {
          for (let c = 0; c <= 16; c++) {
            const x0 = (c / 16) * W;
            const y0 = H / 2 - (r / 12) * H;
            const v = evaluateCurlVertex(x0, y0, profile, { width: W, height: H, reverse });
            const uRest = Math.min(1, Math.abs(v.x) / W);
            const floorZ = restingPaperZ(uRest, 0.009);
            assert.ok(
              v.z > floorZ + 0.002,
              `interpenetration at q=${q}, theta=${theta}, (${x0},${y0}): z=${v.z} <= ${floorZ}`
            );
          }
        }
      }
    }
  }
});

test('oblique curl lifts grabbed corner diagonally and preserves isometric arc length without tearing', () => {
  const topProfile = computeCurlProfile(0.42, MAX_CURL_ANGLE, W, H);
  const topRight = evaluateCurlVertex(W, H / 2, topProfile, { width: W, height: H });
  const bottomRight = evaluateCurlVertex(W, -H / 2, topProfile, { width: W, height: H });
  // Top-right corner curls diagonally down-left (x much further left and y pulled downward)
  assert.ok(topRight.x < bottomRight.x - 1.2, `topRight.x=${topRight.x}, bottomRight.x=${bottomRight.x}`);
  assert.ok(topRight.y < H / 2 - 0.5, `expected top corner pulled downward, got y=${topRight.y}`);

  const bottomProfile = computeCurlProfile(0.42, -MAX_CURL_ANGLE, W, H);
  const topRight2 = evaluateCurlVertex(W, H / 2, bottomProfile, { width: W, height: H });
  const bottomRight2 = evaluateCurlVertex(W, -H / 2, bottomProfile, { width: W, height: H });
  // Bottom-right corner curls diagonally up-left
  assert.ok(bottomRight2.x < topRight2.x - 1.2);
  assert.ok(bottomRight2.y > -H / 2 + 0.5, `expected bottom corner pulled upward, got y=${bottomRight2.y}`);

  // Isometric arc-length check along horizontal midline when theta = 0
  const midProfile = computeCurlProfile(0.48, 0, W, H);
  const N = 200;
  let arcLength = 0;
  let prev = evaluateCurlVertex(0, 0, midProfile, { width: W, height: H });
  for (let i = 1; i <= N; i++) {
    const curr = evaluateCurlVertex((i / N) * W, 0, midProfile, { width: W, height: H });
    // Ignore tiny resting arch z-variation (<0.04) by measuring 3D distance
    const seg = Math.hypot(curr.x - prev.x, curr.y - prev.y, curr.z - prev.z);
    assert.ok(seg < (W / N) * 1.25, `discontinuity jump at segment ${i}: ${seg}`);
    arcLength += seg;
    prev = curr;
  }
  assert.ok(Math.abs(arcLength - W) < 0.035, `expected arcLength ≈ ${W}, got ${arcLength}`);
});

test('deformCurlBuffers writes unit normals and valid optical shading into zero-GC typed arrays', () => {
  const cols = 44, rows = 32;
  const count = (cols + 1) * (rows + 1);
  const pos = new Float32Array(count * 3);
  const norm = new Float32Array(count * 3);
  const shade = new Float32Array(count * 2);
  const profile = computeCurlProfile(0.5, 0.4, W, H);

  deformCurlBuffers(pos, norm, shade, cols, rows, W, H, profile, false);

  for (let i = 0; i < count; i++) {
    const nx = norm[i * 3], ny = norm[i * 3 + 1], nz = norm[i * 3 + 2];
    const len = Math.hypot(nx, ny, nz);
    assert.ok(Math.abs(len - 1) < 1e-4, `non-unit normal at ${i}: len=${len}`);
    const ao = shade[i * 2], sheen = shade[i * 2 + 1];
    assert.ok(ao > 0.5 && ao <= 1.001, `invalid AO=${ao}`);
    assert.ok(sheen >= 0 && sheen < 0.2, `invalid sheen=${sheen}`);
  }
});

test('drag release physics and interactive corner peek respond accurately', () => {
  assert.equal(decideDragRelease({ fraction: 0.35, velocity: 0 }).commit, true);
  assert.equal(decideDragRelease({ fraction: 0.1, velocity: 0 }).commit, false);
  // Quick forward flick commits even at short travel
  assert.equal(decideDragRelease({ fraction: 0.11, velocity: 0.0012 }).commit, true);
  // Quick backward flick cancels
  assert.equal(decideDragRelease({ fraction: 0.4, velocity: -0.0012 }).commit, false);
  assert.equal(decideDragRelease({ fraction: 0.9, velocity: 0.002, cancel: true }).commit, false);

  const peekTopRight = computeCornerPeek({ bx: W * 0.95, by: H * 0.45, width: W, height: H });
  assert.equal(peekTopRight.active, true);
  assert.equal(peekTopRight.reverse, false);
  assert.ok(peekTopRight.theta > 0.3);
  assert.ok(peekTopRight.progress > 0.02 && peekTopRight.progress < 0.08);

  const peekBottomLeft = computeCornerPeek({ bx: -W * 0.95, by: -H * 0.45, width: W, height: H });
  assert.equal(peekBottomLeft.active, true);
  assert.equal(peekBottomLeft.reverse, true);
  assert.ok(peekBottomLeft.theta < -0.3);

  const centerNoPeek = computeCornerPeek({ bx: 0.2, by: 0, width: W, height: H });
  assert.equal(centerNoPeek.active, false);
});
