/*
  ARE Cube: the turning cube. CSS 3D transforms, driven by pointer events.
  Drag turns the cube. On release the cube coasts a little and snaps to the face it lands on.
  Pure rotation math lives in cube-math.mjs.
*/
import * as M from './cube-math.mjs';

const TAP_MOVE = 8;     // px. Less than this is a tap.
const TAP_TIME = 600;   // ms.
const DEG_PER_PX = 0.45;
const COAST_MS = 110;   // how far ahead the release speed projects.

export function createCube(opts) {
  const { stage, cube, faces, reduced, onSettle, onTap } = opts;
  let R = M.canonical(0);
  let face = 0;
  let raf = 0;
  let drag = null;

  const LIGHT = norm([-0.35, -0.55, 0.75]);
  function norm(v) { const n = Math.hypot(v[0], v[1], v[2]); return v.map((x) => x / n); }

  function paint() {
    // A fixed three-quarter view, so the cube reads as a cube and not a flat card.
    cube.style.transform = 'translateZ(calc(var(--s) / -2)) rotateX(-14deg) rotateY(-24deg) ' + M.toMatrix3d(R);
    // A little shading by face angle gives the cube depth.
    M.NORMALS.forEach((n, i) => {
      const w = M.apply(R, n);
      const lit = Math.max(0, w[0] * LIGHT[0] + w[1] * LIGHT[1] + w[2] * LIGHT[2]);
      faces[i].style.setProperty('--shade', (1 - lit).toFixed(3));
    });
  }

  function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

  function settle(f) {
    face = f;
    R = M.canonical(f);
    paint();
    if (onSettle) onSettle(f);
  }

  function tweenTo(f, ms) {
    stop();
    const from = R.slice();
    const to = M.canonical(f);
    if (reduced() || ms <= 0) { settle(f); return; }
    const t0 = performance.now();
    function step(now) {
      const t = Math.min(1, (now - t0) / ms);
      R = M.interpolate(from, to, M.easeOutCubic(t));
      paint();
      if (t < 1) raf = requestAnimationFrame(step);
      else { raf = 0; settle(f); }
    }
    raf = requestAnimationFrame(step);
  }

  function angleTo(f) {
    // Rough size of the turn in degrees, to scale the duration.
    const a = M.toQuat(R);
    const b = M.toQuat(M.canonical(f));
    const d = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);
    return 2 * Math.acos(Math.min(1, d)) * 180 / Math.PI;
  }

  function goTo(f, o) {
    const instant = o && o.instant;
    if (instant) { stop(); settle(f); return; }
    tweenTo(f, Math.min(750, 280 + angleTo(f) * 2.6));
  }

  /* ---------- Pointer ---------- */

  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (drag) return;
    stop();
    drag = {
      id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY,
      t: e.timeStamp, st: e.timeStamp, vx: 0, vy: 0, moved: false,
      target: e.target.closest ? e.target.closest('[data-face]') : null
    };
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });

  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < TAP_MOVE) return;
    drag.moved = true;
    stage.classList.add('is-dragging');
    const dt = Math.max(1, e.timeStamp - drag.t);
    // Smooth the speed so one odd sample does not throw the cube.
    drag.vx = 0.6 * (dx / dt) + 0.4 * drag.vx;
    drag.vy = 0.6 * (dy / dt) + 0.4 * drag.vy;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.t = e.timeStamp;
    R = M.turn(R, dx * DEG_PER_PX, -dy * DEG_PER_PX);
    paint();
  });

  function release(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    stage.classList.remove('is-dragging');
    try { stage.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (!d.moved) {
      if (!cancelled && e.timeStamp - d.st < TAP_TIME && onTap) onTap(d.target ? Number(d.target.getAttribute('data-face')) : face);
      return;
    }
    let vx = e.timeStamp - d.t > 90 ? 0 : d.vx;
    let vy = e.timeStamp - d.t > 90 ? 0 : d.vy;
    if (reduced()) { vx = 0; vy = 0; }
    const clampDeg = (v) => Math.max(-70, Math.min(70, v));
    const ahead = M.turn(R, clampDeg(vx * DEG_PER_PX * COAST_MS), clampDeg(-vy * DEG_PER_PX * COAST_MS));
    const target = cancelled ? M.facingFace(R) : M.facingFace(ahead);
    goTo(target);
  }
  stage.addEventListener('pointerup', (e) => release(e, false));
  stage.addEventListener('pointercancel', (e) => release(e, true));

  // Stop the browser from starting a text selection or image drag inside the cube.
  stage.addEventListener('dragstart', (e) => e.preventDefault());

  return {
    goTo,
    go(dir) { goTo(M.neighbor(face, dir)); },
    face() { return face; },
    // Start tilted, then settle: it shows that the cube turns.
    intro(f) {
      face = f;
      if (reduced()) { settle(f); return; }
      R = M.turn(M.turn(M.canonical(f), -22, 0), 0, 16);
      paint();
      raf = requestAnimationFrame(() => tweenTo(f, 1000));
    },
    set(f) { settle(f); }
  };
}
