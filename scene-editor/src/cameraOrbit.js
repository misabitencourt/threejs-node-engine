/**
 * Camera view controls.
 * Right-drag orbits around the look-at point. W/S fly along the view direction,
 * A/D along the camera's screen right. Both move the look-at point with the camera.
 *
 * Orbit sign check, camera on +Z looking at the origin (offset 0,0,+r):
 * drag right (dx > 0) increases yaw, x = sin(yaw) * horizontal > 0.
 * drag up (dy < 0) increases pitch, y = sin(pitch) * radius > 0.
 *
 * Fly sign check, camera on +Z looking at the origin:
 * getWorldDirection is (0,0,-1), so W moves toward -Z.
 * Screen right is matrix column 0, (1,0,0), so D moves toward +X.
 */
import * as THREE from 'three';

const SENSITIVITY = 0.005;
const MAX_PITCH = Math.PI / 2 - 0.02;
const FLY_SPEED = 6;

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();

/**
 * @param {number} x
 * @param {number} y
 * @param {{ x: number, y: number, w: number, h: number }} box
 */
function hitBox(x, y, box) {
  return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
}

/**
 * @param {object} camera
 * @param {number[]} lookAt
 * @param {number} dx  screen pixels, right positive
 * @param {number} dy  screen pixels, down positive
 * @returns {boolean}
 */
export function orbitCamera(camera, lookAt, dx, dy) {
  const tx = Number(lookAt?.[0]) || 0;
  const ty = Number(lookAt?.[1]) || 0;
  const tz = Number(lookAt?.[2]) || 0;
  const ox = camera.position.x - tx;
  const oy = camera.position.y - ty;
  const oz = camera.position.z - tz;
  const radius = Math.hypot(ox, oy, oz);
  if (radius < 1e-4) return false;

  const yaw = Math.atan2(ox, oz) + dx * SENSITIVITY;
  const pitch = Math.max(
    -MAX_PITCH,
    Math.min(MAX_PITCH, Math.asin(Math.max(-1, Math.min(1, oy / radius))) - dy * SENSITIVITY),
  );
  const horizontal = Math.cos(pitch) * radius;
  camera.position.set(
    tx + Math.sin(yaw) * horizontal,
    ty + Math.sin(pitch) * radius,
    tz + Math.cos(yaw) * horizontal,
  );
  camera.lookAt(tx, ty, tz);
  return true;
}

/**
 * Translate the camera and its look-at point without changing the view direction.
 * `forward` is +1 for W and -1 for S. `strafe` is +1 for D and -1 for A.
 * @param {object} camera
 * @param {number[]} lookAt
 * @param {number} forward
 * @param {number} strafe
 * @param {number} delta seconds
 * @returns {boolean}
 */
export function flyCamera(camera, lookAt, forward, strafe, delta) {
  if (!forward && !strafe) return false;
  camera.updateMatrixWorld();
  camera.getWorldDirection(_forward);
  _right.setFromMatrixColumn(camera.matrixWorld, 0);
  _move.set(0, 0, 0).addScaledVector(_forward, forward).addScaledVector(_right, strafe);
  if (_move.lengthSq() < 1e-8) return false;
  _move.normalize().multiplyScalar(FLY_SPEED * Math.max(0, Number(delta) || 0));
  camera.position.add(_move);
  lookAt[0] = (Number(lookAt[0]) || 0) + _move.x;
  lookAt[1] = (Number(lookAt[1]) || 0) + _move.y;
  lookAt[2] = (Number(lookAt[2]) || 0) + _move.z;
  camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
  return true;
}

/**
 * @param {object} camera
 * @param {{ position: number[], lookAt: number[] }} stored
 */
function storeCamera(camera, stored) {
  if (!Array.isArray(stored.position)) stored.position = [0, 0, 0];
  stored.position[0] = camera.position.x;
  stored.position[1] = camera.position.y;
  stored.position[2] = camera.position.z;
  if (!Array.isArray(stored.lookAt)) stored.lookAt = [0, 0, 0];
}

/**
 * @param {object} options
 * @param {() => { window: { camera: { position: number[], lookAt: number[] } } }} options.getSettings
 */
export function createCameraOrbit({ getSettings }) {
  let orbiting = false;
  let prevRight = false;

  /**
   * @param {object} ctx
   * @param {{ pointer?: boolean, preview?: { x: number, y: number, w: number, h: number } }} [options]
   */
  function update(ctx, options = {}) {
    const { controls, camera } = ctx;
    const right = controls.mouse.isDown('right');
    const pressed = right && !prevRight;
    prevRight = right;

    if (!options.pointer || !camera) {
      orbiting = false;
      return;
    }

    const stored = getSettings()?.window?.camera;
    if (!stored) return;
    storeCamera(camera, stored);

    if (pressed) {
      const preview = options.preview;
      orbiting = !!preview && hitBox(controls.mouse.x, controls.mouse.y, preview);
    }
    if (!right) orbiting = false;

    if (orbiting) {
      const dx = Number(controls.mouse.dx) || 0;
      const dy = Number(controls.mouse.dy) || 0;
      if ((dx !== 0 || dy !== 0) && orbitCamera(camera, stored.lookAt, dx, dy)) {
        storeCamera(camera, stored);
      }
    }

    const forward = (controls.keyboard.isDown('w') ? 1 : 0) - (controls.keyboard.isDown('s') ? 1 : 0);
    const strafe = (controls.keyboard.isDown('d') ? 1 : 0) - (controls.keyboard.isDown('a') ? 1 : 0);
    const delta = Number(ctx.delta) > 0 ? Number(ctx.delta) : 1 / 60;
    if (flyCamera(camera, stored.lookAt, forward, strafe, delta)) storeCamera(camera, stored);
  }

  return { update };
}
