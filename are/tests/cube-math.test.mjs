import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/cube-math.mjs';

const close = (a, b, eps = 1e-6) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < eps, `index ${i}: ${v} vs ${b[i]}`));

test('each canonical orientation shows its own face', () => {
  for (let f = 0; f < 6; f++) assert.equal(M.facingFace(M.canonical(f)), f);
});

test('rotation matrices follow the CSS convention', () => {
  // rotateY(-90) brings the right face (+x) to the viewer (+z).
  close(M.apply(M.rotY(-90), [1, 0, 0]), [0, 0, 1]);
  // rotateX(-90) brings the top face (-y) to the viewer.
  close(M.apply(M.rotX(-90), [0, -1, 0]), [0, 0, 1]);
});

test('facingFace picks the nearest face for a small turn', () => {
  assert.equal(M.facingFace(M.turn(M.canonical(0), 30, 0)), 0);
  assert.equal(M.facingFace(M.turn(M.canonical(0), -60, 0)), 1);
  assert.equal(M.facingFace(M.turn(M.canonical(0), 0, -60)), 4);
  assert.equal(M.facingFace(M.turn(M.canonical(0), 0, 60)), 5);
});

test('neighbor goes the way the arrow points', () => {
  assert.equal(M.neighbor(0, 'right'), 1);
  assert.equal(M.neighbor(0, 'left'), 3);
  assert.equal(M.neighbor(0, 'up'), 4);
  assert.equal(M.neighbor(0, 'down'), 5);
  assert.equal(M.neighbor(1, 'right'), 2);
  assert.equal(M.neighbor(4, 'down'), 0);
  assert.equal(M.neighbor(5, 'up'), 0);
});

test('four turns the same way come back to the start', () => {
  let f = 0;
  for (let i = 0; i < 4; i++) f = M.neighbor(f, 'right');
  assert.equal(f, 0);
});

test('quaternion round trip keeps the matrix', () => {
  const m = M.turn(M.turn(M.IDENTITY, 33, 0), 0, -48);
  close(M.fromQuat(M.toQuat(m)), m);
  for (let f = 0; f < 6; f++) close(M.fromQuat(M.toQuat(M.canonical(f))), M.canonical(f));
});

test('interpolate hits both ends and stays a rotation', () => {
  const a = M.canonical(0);
  const b = M.canonical(4);
  close(M.interpolate(a, b, 0), a);
  close(M.interpolate(a, b, 1), b);
  const mid = M.interpolate(a, b, 0.5);
  const det = mid[0] * (mid[4] * mid[8] - mid[5] * mid[7]) - mid[1] * (mid[3] * mid[8] - mid[5] * mid[6]) + mid[2] * (mid[3] * mid[7] - mid[4] * mid[6]);
  assert.ok(Math.abs(det - 1) < 1e-6);
});

test('toMatrix3d writes columns first', () => {
  const s = M.toMatrix3d(M.rotY(-90));
  assert.match(s, /^matrix3d\(/);
  assert.equal(s.split(',').length, 16);
  // For rotY(-90): row0 = [0,0,-1]; column 0 is [0,0,1,0] (m00, m10, m20).
  assert.equal(s, 'matrix3d(0,0,1,0,0,1,0,0,-1,0,0,0,0,0,0,1)');
});
