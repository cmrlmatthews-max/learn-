/*
  ARE Cube: rotation math for the 3D cube. Pure functions, no DOM.
  A rotation is a row-major 3x3 array of 9 numbers. The axes match CSS:
  x to the right, y down, z toward the viewer.
*/

export const FACES = ['front', 'right', 'back', 'left', 'top', 'bottom'];

// Outward normal of each face, in cube space.
export const NORMALS = [
  [0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0], [0, -1, 0], [0, 1, 0]
];

const RAD = Math.PI / 180;

export const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function rotX(deg) {
  const c = Math.cos(deg * RAD);
  const s = Math.sin(deg * RAD);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

export function rotY(deg) {
  const c = Math.cos(deg * RAD);
  const s = Math.sin(deg * RAD);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

export function mul(a, b) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    }
  }
  return o;
}

export function apply(m, v) {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2]
  ];
}

/* The face whose normal points most toward the viewer. */
export function facingFace(m) {
  let best = 0;
  let bestZ = -Infinity;
  NORMALS.forEach((n, i) => {
    const z = apply(m, n)[2];
    if (z > bestZ + 1e-9) { bestZ = z; best = i; }
  });
  return best;
}

/* The upright orientation that shows each face: text reads level. */
export function canonical(face) {
  switch (face) {
    case 0: return IDENTITY.slice();
    case 1: return rotY(-90);
    case 2: return rotY(-180);
    case 3: return rotY(90);
    case 4: return rotX(-90);
    default: return rotX(90);
  }
}

/* Turn the cube by a screen-space rotation: yaw degrees about y, then pitch about x. */
export function turn(m, yawDeg, pitchDeg) {
  return mul(rotX(pitchDeg), mul(rotY(yawDeg), m));
}

/* The face that sits in the given direction from this face. A quarter turn brings it to the front. */
export function neighbor(face, dir) {
  const base = canonical(face);
  let next;
  if (dir === 'left') next = turn(base, 90, 0);
  else if (dir === 'right') next = turn(base, -90, 0);
  else if (dir === 'up') next = turn(base, 0, -90);
  else next = turn(base, 0, 90);
  return facingFace(next);
}

/* ---------- Quaternions, for a smooth turn to the snap target ---------- */

export function toQuat(m) {
  const t = m[0] + m[4] + m[8];
  let w, x, y, z;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    w = 0.25 * s; x = (m[7] - m[5]) / s; y = (m[2] - m[6]) / s; z = (m[3] - m[1]) / s;
  } else if (m[0] > m[4] && m[0] > m[8]) {
    const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2;
    w = (m[7] - m[5]) / s; x = 0.25 * s; y = (m[1] + m[3]) / s; z = (m[2] + m[6]) / s;
  } else if (m[4] > m[8]) {
    const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2;
    w = (m[2] - m[6]) / s; x = (m[1] + m[3]) / s; y = 0.25 * s; z = (m[5] + m[7]) / s;
  } else {
    const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2;
    w = (m[3] - m[1]) / s; x = (m[2] + m[6]) / s; y = (m[5] + m[7]) / s; z = 0.25 * s;
  }
  const n = Math.hypot(w, x, y, z) || 1;
  return [w / n, x / n, y / n, z / n];
}

export function fromQuat(q) {
  const [w, x, y, z] = q;
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)
  ];
}

export function slerp(a, b, t) {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  let bb = b;
  if (dot < 0) { dot = -dot; bb = b.map((v) => -v); }
  if (dot > 0.9995) {
    const l = a.map((v, i) => v + t * (bb[i] - v));
    const n = Math.hypot(l[0], l[1], l[2], l[3]);
    return l.map((v) => v / n);
  }
  const th = Math.acos(dot);
  const s = Math.sin(th);
  const wa = Math.sin((1 - t) * th) / s;
  const wb = Math.sin(t * th) / s;
  return a.map((v, i) => wa * v + wb * bb[i]);
}

export function interpolate(a, b, t) {
  return fromQuat(slerp(toQuat(a), toQuat(b), t));
}

/* CSS matrix3d takes columns first. */
export function toMatrix3d(m) {
  const f = (v) => (Math.abs(v) < 1e-9 ? 0 : +v.toFixed(6));
  return 'matrix3d(' + [
    f(m[0]), f(m[3]), f(m[6]), 0,
    f(m[1]), f(m[4]), f(m[7]), 0,
    f(m[2]), f(m[5]), f(m[8]), 0,
    0, 0, 0, 1
  ].join(',') + ')';
}

export function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
