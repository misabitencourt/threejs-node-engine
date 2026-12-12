/**
 * Scene element selection. A selected 2D element gets a blue screen outline
 * and can be dragged. A selected 3D element gets a transparent cube around
 * its world bounds, with red, green, and blue arrows at the bottom pointing
 * along +X, +Y, and +Z. Dragging an arrow moves the object along that axis.
 * Red, green, and blue donuts around the center show rotation about X, Y, and Z.
 * Dragging a donut turns the object about that axis.
 * Clicking the preview picks either.
 */
import * as THREE from 'three';
import { pushAction, redoLastAction, undoLastAction } from './actions.js';
import { hitBox } from './menu.js';
import { editorLayout } from './shell.js';

export const SELECTION_COLOR = 0x3b9eff;
export const SELECTION_BORDER = 2;
export const SELECTION_PAD = 2;
export const SCALE_CORNER_PX = 32;
export const MIN_SCALE_SIZE = 8;

const SIDES = ['top', 'right', 'bottom', 'left'];
const CORNERS = ['nw', 'ne', 'sw', 'se'];
const HANDLE_SIZE = 6;
const DRAG_INFO_MARGIN_X = 12;
const DRAG_INFO_MARGIN_Y = 10;

/**
 * Top-right corner inside the preview area, clear of the top header bar.
 * @param {number} width
 * @param {number} height
 * @returns {[number, number]}
 */
function dragInfoPosition(width, height) {
  const { preview } = editorLayout(width, height);
  return [preview.x + preview.w - DRAG_INFO_MARGIN_X, preview.y + DRAG_INFO_MARGIN_Y];
}

/**
 * Runtime 2D HUD elements mount to the camera and expose screen-pixel position & size.
 * @param {object | null | undefined} entry
 * @returns {boolean}
 */
export function is2DEntry(entry) {
  return (
    !!entry &&
    entry.mount === 'camera' &&
    Array.isArray(entry.position) &&
    Array.isArray(entry.size)
  );
}

/**
 * World object that can be raycast and wrapped. HUD and backgrounds are not.
 * @param {object | null | undefined} entry
 * @returns {boolean}
 */
function is3DEntry(entry) {
  return (
    !!entry?.root?.isObject3D &&
    entry.mount !== 'camera' &&
    entry.mount !== 'background' &&
    entry.mount !== 'audio'
  );
}

/**
 * Whether a 2D runtime entry exposes a writable `.size` property for scaling.
 * @param {object | null | undefined} entry
 * @returns {boolean}
 */
export function is2DResizable(entry) {
  if (!is2DEntry(entry)) return false;
  const desc = Object.getOwnPropertyDescriptor(entry, 'size');
  return typeof desc?.set === 'function';
}

/**
 * Corner hit boxes (`nw`, `ne`, `sw`, `se`) up to 32px inside each corner of `box`
 * (plus the outer selection border pad), leaving a center area for move drags.
 * @param {{ x: number, y: number, w: number, h: number }} box
 * @returns {Record<'nw' | 'ne' | 'sw' | 'se', { x: number, y: number, w: number, h: number }>}
 */
export function scaleCornerBoxes(box) {
  const pad = SELECTION_PAD + SELECTION_BORDER;
  const inW =
    box.w >= 16
      ? Math.min(SCALE_CORNER_PX, Math.floor((box.w - 8) / 2))
      : Math.max(1, Math.floor(box.w / 3));
  const inH =
    box.h >= 16
      ? Math.min(SCALE_CORNER_PX, Math.floor((box.h - 8) / 2))
      : Math.max(1, Math.floor(box.h / 3));

  return {
    nw: { x: box.x - pad, y: box.y - pad, w: pad + inW, h: pad + inH },
    ne: { x: box.x + box.w - inW, y: box.y - pad, w: pad + inW, h: pad + inH },
    sw: { x: box.x - pad, y: box.y + box.h - inH, w: pad + inW, h: pad + inH },
    se: { x: box.x + box.w - inW, y: box.y + box.h - inH, w: pad + inW, h: pad + inH },
  };
}

/**
 * Outer corner handle rectangles (`nw`, `ne`, `sw`, `se`) around the blue border
 * corners (drawn at `boxZ` above scene elements, so they capture corner clicks
 * even if another lower-zIndex element overlaps underneath).
 * @param {{ x: number, y: number, w: number, h: number }} box
 * @returns {Record<'nw' | 'ne' | 'sw' | 'se', { x: number, y: number, w: number, h: number }>}
 */
function scaleHandleBoxes(box) {
  const pad = SELECTION_PAD + SELECTION_BORDER;
  const size = HANDLE_SIZE + pad;
  const outerX = Math.round(box.x) - pad;
  const outerY = Math.round(box.y) - pad;
  const outerW = Math.max(1, Math.round(box.w) + pad * 2);
  const outerH = Math.max(1, Math.round(box.h) + pad * 2);
  const half = Math.floor(size / 2);

  return {
    nw: { x: outerX - half + 1, y: outerY - half + 1, w: size, h: size },
    ne: { x: outerX + outerW - half - 1, y: outerY - half + 1, w: size, h: size },
    sw: { x: outerX - half + 1, y: outerY + outerH - half - 1, w: size, h: size },
    se: { x: outerX + outerW - half - 1, y: outerY + outerH - half - 1, w: size, h: size },
  };
}

/**
 * Return the corner name under `(mx, my)` for `box`, or `null`.
 * @param {number} mx
 * @param {number} my
 * @param {{ x: number, y: number, w: number, h: number }} box
 * @returns {'nw' | 'ne' | 'sw' | 'se' | null}
 */
export function hitScaleCorner(mx, my, box) {
  const corners = scaleCornerBoxes(box);
  for (const name of CORNERS) {
    if (hitBox(mx, my, corners[name])) return /** @type {'nw' | 'ne' | 'sw' | 'se'} */ (name);
  }
  return null;
}

/**
 * Return the corner name if `(mx, my)` hits a visible corner handle of `box`.
 * @param {number} mx
 * @param {number} my
 * @param {{ x: number, y: number, w: number, h: number }} box
 * @returns {'nw' | 'ne' | 'sw' | 'se' | null}
 */
function hitScaleHandle(mx, my, box) {
  const handles = scaleHandleBoxes(box);
  for (const name of CORNERS) {
    if (hitBox(mx, my, handles[name])) return /** @type {'nw' | 'ne' | 'sw' | 'se'} */ (name);
  }
  return null;
}

/**
 * Screen-space bounding box `{ x, y, w, h }` (origin top-left, y down) for a 2D entry.
 * Returns null if the entry is not a 2D object or has invalid dimensions.
 * @param {object | null | undefined} entry
 * @returns {{ x: number, y: number, w: number, h: number } | null}
 */
export function elementScreenBox(entry) {
  if (!is2DEntry(entry)) return null;
  const px = Number(entry.position[0]);
  const py = Number(entry.position[1]);
  const w = Number(entry.size[0]);
  const h = Number(entry.size[1]);
  if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(w) || !Number.isFinite(h)) {
    return null;
  }
  if (w <= 0 || h <= 0) return null;

  const anchorX = Number(entry.root?.center?.x ?? 0);
  const anchorY = Number(entry.root?.center?.y ?? 1);
  return {
    x: px - anchorX * w,
    y: py - (1 - anchorY) * h,
    w,
    h,
  };
}

/**
 * Return the index in `state` of the topmost visible 2D element at `(mx, my)`, or `-1`.
 * Higher `zIndex` wins; ties break toward later elements in `state`.
 * @param {number} mx
 * @param {number} my
 * @param {object[]} state
 * @param {(object | null | undefined)[]} entries
 * @returns {number}
 */
export function pick2DElementIndex(mx, my, state, entries) {
  let bestIndex = -1;
  let bestZ = -Infinity;

  const count = Math.min(state.length, entries.length);
  for (let i = 0; i < count; i++) {
    const def = state[i];
    const entry = entries[i];
    if (!def || !entry || entry.visible === false) continue;
    const box = elementScreenBox(entry);
    if (!box || !hitBox(mx, my, box)) continue;
    const z = Number(entry.zIndex ?? def.zIndex ?? 0) || 0;
    if (z >= bestZ) {
      bestZ = z;
      bestIndex = i;
    }
  }
  return bestIndex;
}

const raycaster = new THREE.Raycaster();
const boundsBox = new THREE.Box3();
const boundsSize = new THREE.Vector3();
const boundsCenter = new THREE.Vector3();
const CUBE_OPACITY = 0.22;
const AXIS_COLORS = {
  x: 0xff2b2b,
  y: 0x2bd14a,
  z: 0x2b6bff,
};

/** @type {THREE.Mesh | null} */
let boundsCube = null;
/** @type {THREE.Group | null} */
let axisGizmo = null;
/** @type {THREE.Group | null} */
let rotateGizmo = null;

/**
 * Unit arrow along +Y. The gizmo scales it and rotates it onto each axis.
 * @param {number} color
 * @param {'x' | 'y' | 'z'} axis
 */
function createAxisArrow(color, axis) {
  const material = new THREE.MeshBasicMaterial({
    color,
    depthTest: false,
    depthWrite: false,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), material);
  shaft.position.y = 0.36;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 10), material);
  head.position.y = 0.86;
  const pick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 1, 8),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    }),
  );
  pick.position.y = 0.5;
  pick.userData.axis = axis;
  const arrow = new THREE.Group();
  arrow.userData.axis = axis;
  arrow.add(shaft, head, pick);
  for (const part of [shaft, head, pick]) {
    part.frustumCulled = false;
    part.renderOrder = 20;
    part.userData.axis = axis;
  }
  return arrow;
}

/**
 * Unit donut in the XY plane, so its hole points along +Z.
 * Rotated copies circle the other two axes.
 * @param {number} color
 * @param {'x' | 'y' | 'z'} axis
 */
function createRotationRing(color, axis) {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.028, 12, 48),
    new THREE.MeshBasicMaterial({
      color,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const pick = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.09, 8, 24),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const group = new THREE.Group();
  group.userData.axis = axis;
  group.add(ring, pick);
  for (const part of [ring, pick]) {
    part.frustumCulled = false;
    part.renderOrder = 18;
    part.userData.axis = axis;
  }
  return group;
}

function ensureSelectionHelpers(scene) {
  if (!boundsCube) {
    boundsCube = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({
        color: SELECTION_COLOR,
        transparent: true,
        opacity: CUBE_OPACITY,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    boundsCube.name = 'selection-bounds';
    boundsCube.frustumCulled = false;
    boundsCube.renderOrder = 10;
  }
  if (!axisGizmo) {
    axisGizmo = new THREE.Group();
    axisGizmo.name = 'selection-axes';
    const axes = [
      { name: 'x', color: AXIS_COLORS.x, rotation: [0, 0, -Math.PI / 2] },
      { name: 'y', color: AXIS_COLORS.y, rotation: [0, 0, 0] },
      { name: 'z', color: AXIS_COLORS.z, rotation: [Math.PI / 2, 0, 0] },
    ];
    for (const axis of axes) {
      const arrow = createAxisArrow(axis.color, axis.name);
      arrow.rotation.set(axis.rotation[0], axis.rotation[1], axis.rotation[2]);
      axisGizmo.add(arrow);
    }
  }
  if (!rotateGizmo) {
    rotateGizmo = new THREE.Group();
    rotateGizmo.name = 'selection-rotate';
    const rings = [
      { name: 'x', color: AXIS_COLORS.x, rotation: [0, Math.PI / 2, 0] },
      { name: 'y', color: AXIS_COLORS.y, rotation: [Math.PI / 2, 0, 0] },
      { name: 'z', color: AXIS_COLORS.z, rotation: [0, 0, 0] },
    ];
    for (const ring of rings) {
      const donut = createRotationRing(ring.color, ring.name);
      donut.rotation.set(ring.rotation[0], ring.rotation[1], ring.rotation[2]);
      rotateGizmo.add(donut);
    }
  }
  if (boundsCube.parent !== scene) scene.add(boundsCube);
  if (axisGizmo.parent !== scene) scene.add(axisGizmo);
  if (rotateGizmo.parent !== scene) scene.add(rotateGizmo);
}

function hideSelectionHelpers() {
  if (boundsCube) boundsCube.visible = false;
  if (axisGizmo) axisGizmo.visible = false;
  if (rotateGizmo) rotateGizmo.visible = false;
}

/**
 * Transparent world-axis cube around `entry`, with RGB axis arrows
 * at the bottom and RGB rotation donuts around the center.
 * @param {object | null | undefined} scene
 * @param {object | null | undefined} entry
 */
function syncBoundsCube(scene, entry) {
  if (!scene) return;
  ensureSelectionHelpers(scene);

  if (!is3DEntry(entry) || entry.visible === false) {
    hideSelectionHelpers();
    return;
  }

  boundsBox.setFromObject(entry.root);
  if (boundsBox.isEmpty()) {
    hideSelectionHelpers();
    return;
  }

  boundsBox.getSize(boundsSize);
  boundsBox.getCenter(boundsCenter);
  const pad = Math.max(0.05, Math.max(boundsSize.x, boundsSize.y, boundsSize.z) * 0.02);
  boundsCube.visible = true;
  boundsCube.position.copy(boundsCenter);
  boundsCube.scale.set(
    Math.max(0.05, boundsSize.x) + pad,
    Math.max(0.05, boundsSize.y) + pad,
    Math.max(0.05, boundsSize.z) + pad,
  );

  const reach = Math.max(boundsSize.x, boundsSize.y, boundsSize.z);
  axisGizmo.visible = true;
  axisGizmo.position.set(boundsCenter.x, boundsBox.min.y, boundsCenter.z);
  axisGizmo.scale.setScalar(Math.max(0.7, reach * 0.55));

  rotateGizmo.visible = true;
  rotateGizmo.position.copy(boundsCenter);
  rotateGizmo.scale.setScalar(Math.max(0.55, reach * 0.72));
}

/**
 * Closest visible 3D element under the preview cursor, or `-1`.
 * Uses the preview camera (not the full-window aspect the HUD keeps).
 * @param {object} ctx
 * @param {number} mx
 * @param {number} my
 * @param {{ x: number, y: number, w: number, h: number }} preview
 * @param {object[]} state
 * @param {(object | null | undefined)[]} entries
 * @returns {number}
 */
/**
 * Point the shared raycaster through the preview pixel. Restores the camera
 * aspect the HUD uses.
 * @param {object} camera
 * @param {number} mx
 * @param {number} my
 * @param {{ x: number, y: number, w: number, h: number }} preview
 */
function aimRaycaster(camera, mx, my, preview) {
  const prevAspect = camera.aspect;
  camera.aspect = preview.w / Math.max(1, preview.h);
  camera.updateProjectionMatrix();
  try {
    raycaster.setFromCamera(
      {
        x: ((mx - preview.x) / preview.w) * 2 - 1,
        y: -((my - preview.y) / preview.h) * 2 + 1,
      },
      camera,
    );
  } finally {
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
  }
}

/**
 * World axis the arrow points along. The gizmo is not rotated with the object.
 * @param {'x' | 'y' | 'z'} axis
 * @param {THREE.Vector3} target
 */
function axisVector(axis, target) {
  if (axis === 'x') return target.set(1, 0, 0);
  if (axis === 'y') return target.set(0, 1, 0);
  return target.set(0, 0, 1);
}

const _camPos = new THREE.Vector3();
const _view = new THREE.Vector3();
const _side = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _fallback = new THREE.Vector3();
const _hit = new THREE.Vector3();

/**
 * Plane that contains `axisDir` through `origin` and faces the camera, so a
 * mouse ray can be measured along that axis.
 * @param {THREE.Vector3} axisDir
 * @param {THREE.Vector3} origin
 * @param {THREE.Vector3} cameraPosition
 */
function axisDragPlane(axisDir, origin, cameraPosition) {
  _view.subVectors(cameraPosition, origin);
  _side.crossVectors(axisDir, _view);
  if (_side.lengthSq() < 1e-8) {
    _side.crossVectors(axisDir, _fallback.set(0, 1, 0));
    if (_side.lengthSq() < 1e-8) _side.crossVectors(axisDir, _fallback.set(1, 0, 0));
  }
  _normal.crossVectors(_side, axisDir).normalize();
  return new THREE.Plane().setFromNormalAndCoplanarPoint(_normal, origin);
}

/**
 * @param {object | null | undefined} def
 * @param {THREE.Object3D} root
 * @returns {[number, number, number]}
 */
function positionOf(def, root) {
  const p = def?.position;
  if (Array.isArray(p) && p.length >= 3) {
    const x = Number(p[0]);
    const y = Number(p[1]);
    const z = Number(p[2]);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) return [x, y, z];
  }
  return [root.position.x, root.position.y, root.position.z];
}

/**
 * @param {object} ctx
 * @param {number} mx
 * @param {number} my
 * @param {{ x: number, y: number, w: number, h: number }} preview
 * @returns {'x' | 'y' | 'z' | null}
 */
/**
 * Closest arrow or donut under the ray already aimed by the caller.
 * @param {THREE.Object3D | null} root
 * @returns {{ axis: 'x' | 'y' | 'z', distance: number } | null}
 */
function closestHandleHit(root) {
  if (!root?.visible) return null;
  root.updateMatrixWorld(true);
  /** @type {{ axis: 'x' | 'y' | 'z', distance: number } | null} */
  let best = null;
  for (const hit of raycaster.intersectObject(root, true)) {
    let object = hit.object;
    while (object && object !== root) {
      const axis = object.userData?.axis;
      if (axis === 'x' || axis === 'y' || axis === 'z') {
        if (!best || hit.distance < best.distance) best = { axis, distance: hit.distance };
        break;
      }
      object = object.parent;
    }
  }
  return best;
}

/**
 * The front-most move arrow or rotation donut under the cursor.
 * @param {object} ctx
 * @param {number} mx
 * @param {number} my
 * @param {{ x: number, y: number, w: number, h: number }} preview
 * @returns {{ kind: 'move' | 'rotate', axis: 'x' | 'y' | 'z' } | null}
 */
function pickTransformHandle(ctx, mx, my, preview) {
  const camera = ctx.camera;
  if (!camera || preview.w < 1 || preview.h < 1) return null;
  aimRaycaster(camera, mx, my, preview);
  const move = closestHandleHit(axisGizmo);
  const rotate = closestHandleHit(rotateGizmo);
  if (move && (!rotate || move.distance <= rotate.distance)) return { kind: 'move', axis: move.axis };
  if (rotate) return { kind: 'rotate', axis: rotate.axis };
  return null;
}

const _basisU = new THREE.Vector3();
const _basisV = new THREE.Vector3();
const _turn = new THREE.Quaternion();

/**
 * Right-handed basis on the plane normal to `axis`. `u × v = axis`.
 * @param {THREE.Vector3} axis
 * @param {THREE.Vector3} u
 * @param {THREE.Vector3} v
 */
function ringBasis(axis, u, v) {
  const ref = Math.abs(axis.y) < 0.9 ? _fallback.set(0, 1, 0) : _fallback.set(1, 0, 0);
  u.crossVectors(ref, axis).normalize();
  v.crossVectors(axis, u).normalize();
}

/**
 * Signed angle of `point` around `center` in the ring basis. Increases with
 * a positive Euler turn about that axis.
 * @param {THREE.Vector3} point
 * @param {THREE.Vector3} center
 * @param {THREE.Vector3} u
 * @param {THREE.Vector3} v
 */
function ringAngle(point, center, u, v) {
  _view.subVectors(point, center);
  return Math.atan2(_view.dot(v), _view.dot(u));
}

/**
 * @param {object | null | undefined} def
 * @param {THREE.Object3D} root
 * @returns {[number, number, number]}
 */
function rotationOf(def, root) {
  const r = def?.rotation;
  if (Array.isArray(r) && r.length >= 3) {
    const x = Number(r[0]);
    const y = Number(r[1]);
    const z = Number(r[2]);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) return [x, y, z];
  }
  return [root.rotation.x, root.rotation.y, root.rotation.z];
}

function pick3DElementIndex(ctx, mx, my, preview, state, entries) {
  const camera = ctx.camera;
  if (!camera || preview.w < 1 || preview.h < 1) return -1;

  aimRaycaster(camera, mx, my, preview);

  let bestIndex = -1;
  let bestDistance = Infinity;
  const count = Math.min(state.length, entries.length);
  for (let i = 0; i < count; i++) {
    const entry = entries[i];
    if (!state[i] || !is3DEntry(entry) || entry.visible === false) continue;
    const hit = raycaster.intersectObject(entry.root, true)[0];
    if (!hit || hit.distance >= bestDistance) continue;
    bestDistance = hit.distance;
    bestIndex = i;
  }
  return bestIndex;
}

/**
 * Element definitions for the 4 edges of the blue selection rectangle and the
 * top-right drag readout.
 * @param {number} [windowWidth]
 * @param {number} [windowHeight]
 */
export function selectionElementDefs(windowWidth = 1280, windowHeight = 720) {
  return [
    ...SIDES.map((side) => ({
      id: `selection-box-${side}`,
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: SELECTION_COLOR,
      position: [0, 0],
      size: [1, 1],
      zIndex: 19,
      visible: false,
    })),
    ...CORNERS.map((corner) => ({
      id: `selection-handle-${corner}`,
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: SELECTION_COLOR,
      position: [0, 0],
      size: [HANDLE_SIZE, HANDLE_SIZE],
      zIndex: 19,
      visible: false,
    })),
    {
      id: 'selection-drag-info',
      type: '2dtext',
      text: ' ',
      position: dragInfoPosition(windowWidth, windowHeight),
      fontSize: 13,
      padding: 6,
      color: '#e7e9ee',
      background: '#23272f',
      anchor: [1, 1],
      zIndex: 22,
      visible: false,
    },
  ];
}

/**
 * @param {object} options
 * @param {() => object[]} options.getElements
 * @param {() => (object | null | undefined)[]} options.getEntries
 * @param {() => number} options.getSelectedIndex
 * @param {(index: number) => void} options.onSelect
 */
export function createSelection({ getElements, getEntries, getSelectedIndex, onSelect }) {
  let prevLeft = false;
  /**
   * @type {{
   *   mode: 'move' | 'scale' | 'axis' | 'rotate',
   *   axis?: 'x' | 'y' | 'z',
   *   corner?: 'nw' | 'ne' | 'sw' | 'se',
   *   index: number,
   *   def: object,
   *   entry: object,
   *   startMouseX: number,
   *   startMouseY: number,
   *   startPosX: number,
   *   startPosY: number,
   *   startW: number,
   *   startH: number,
   *   startBox: { x: number, y: number, w: number, h: number },
   *   anchorX: number,
   *   anchorY: number,
   *   hasSizeDef: boolean,
   *   startSizeDef: unknown,
   *   startRootX: number,
   *   startRootY: number,
   *   startRootZ: number,
   *   startDefX: number,
   *   startDefY: number,
   *   startDefZ: number,
   *   plane: THREE.Plane,
   *   startHit: THREE.Vector3,
   *   center: THREE.Vector3,
   *   basisU: THREE.Vector3,
   *   basisV: THREE.Vector3,
   *   startRot: [number, number, number],
   *   startQuat: THREE.Quaternion,
   *   hadRotation: boolean,
   *   angle: number,
   *   turned: number,
   *   moved: boolean,
   * } | null}
   */
  let drag = null;

  /**
   * @param {object[]} elements
   * @param {string} id
   */
  function byId(elements, id) {
    return elements.find((entry) => entry.def?.id === id);
  }

  /**
   * @param {object[]} elements
   * @param {{ x: number, y: number, w: number, h: number } | null} box
   * @param {number} zIndex
   * @param {boolean} [showHandles=false]
   */
  function syncOutline(elements, box, zIndex, showHandles = false) {
    const edges = {
      top: byId(elements, 'selection-box-top'),
      right: byId(elements, 'selection-box-right'),
      bottom: byId(elements, 'selection-box-bottom'),
      left: byId(elements, 'selection-box-left'),
    };
    const handles = {
      nw: byId(elements, 'selection-handle-nw'),
      ne: byId(elements, 'selection-handle-ne'),
      sw: byId(elements, 'selection-handle-sw'),
      se: byId(elements, 'selection-handle-se'),
    };

    if (!box) {
      for (const edge of Object.values(edges)) {
        if (edge) edge.visible = false;
      }
      for (const handle of Object.values(handles)) {
        if (handle) handle.visible = false;
      }
      return;
    }

    const outerX = Math.round(box.x) - SELECTION_PAD - SELECTION_BORDER;
    const outerY = Math.round(box.y) - SELECTION_PAD - SELECTION_BORDER;
    const outerW = Math.max(1, Math.round(box.w) + (SELECTION_PAD + SELECTION_BORDER) * 2);
    const outerH = Math.max(1, Math.round(box.h) + (SELECTION_PAD + SELECTION_BORDER) * 2);
    const innerH = Math.max(1, outerH - SELECTION_BORDER * 2);

    const rects = {
      top: { x: outerX, y: outerY, w: outerW, h: SELECTION_BORDER },
      bottom: { x: outerX, y: outerY + outerH - SELECTION_BORDER, w: outerW, h: SELECTION_BORDER },
      left: { x: outerX, y: outerY + SELECTION_BORDER, w: SELECTION_BORDER, h: innerH },
      right: {
        x: outerX + outerW - SELECTION_BORDER,
        y: outerY + SELECTION_BORDER,
        w: SELECTION_BORDER,
        h: innerH,
      },
    };

    for (const side of SIDES) {
      const edge = edges[side];
      if (!edge) continue;
      const rect = rects[side];
      edge.visible = true;
      edge.zIndex = zIndex;
      edge.position = [rect.x, rect.y];
      edge.size = [rect.w, rect.h];
    }

    const halfHandle = Math.floor(HANDLE_SIZE / 2);
    const handlePositions = {
      nw: [outerX - halfHandle + 1, outerY - halfHandle + 1],
      ne: [outerX + outerW - halfHandle - 1, outerY - halfHandle + 1],
      sw: [outerX - halfHandle + 1, outerY + outerH - halfHandle - 1],
      se: [outerX + outerW - halfHandle - 1, outerY + outerH - halfHandle - 1],
    };

    for (const corner of CORNERS) {
      const handle = handles[corner];
      if (!handle) continue;
      handle.visible = showHandles;
      if (!showHandles) continue;
      handle.zIndex = zIndex;
      handle.position = handlePositions[corner];
      handle.size = [HANDLE_SIZE, HANDLE_SIZE];
    }
  }

  /**
   * @param {'move' | 'scale'} mode
   * @param {number} index
   * @param {object} def
   * @param {object} entry
   * @param {number} mx
   * @param {number} my
   * @param {'nw' | 'ne' | 'sw' | 'se'} [corner]
   */
  function startDrag(mode, index, def, entry, mx, my, corner) {
    const box = elementScreenBox(entry);
    if (!box) return;
    drag = {
      mode,
      corner,
      index,
      def,
      entry,
      startMouseX: mx,
      startMouseY: my,
      startPosX: Number(entry.position[0]),
      startPosY: Number(entry.position[1]),
      startW: Number(entry.size[0]),
      startH: Number(entry.size[1]),
      startBox: box,
      anchorX: Number(entry.root?.center?.x ?? 0),
      anchorY: Number(entry.root?.center?.y ?? 1),
      hasSizeDef: Object.prototype.hasOwnProperty.call(def, 'size'),
      startSizeDef: Array.isArray(def.size) ? [...def.size] : def.size,
      moved: false,
    };
  }

  /**
   * @param {NonNullable<typeof drag>} active
   * @param {number} dx
   * @param {number} dy
   */
  function applyScaleDrag(active, dx, dy) {
    const { startBox, corner, anchorX, anchorY } = active;
    const startLeft = startBox.x;
    const startTop = startBox.y;
    const startRight = startBox.x + startBox.w;
    const startBottom = startBox.y + startBox.h;

    let left = startLeft;
    let top = startTop;
    let right = startRight;
    let bottom = startBottom;

    if (corner === 'nw' || corner === 'sw') {
      left = Math.min(startRight - MIN_SCALE_SIZE, startLeft + dx);
    }
    if (corner === 'ne' || corner === 'se') {
      right = Math.max(startLeft + MIN_SCALE_SIZE, startRight + dx);
    }
    if (corner === 'nw' || corner === 'ne') {
      top = Math.min(startBottom - MIN_SCALE_SIZE, startTop + dy);
    }
    if (corner === 'sw' || corner === 'se') {
      bottom = Math.max(startTop + MIN_SCALE_SIZE, startBottom + dy);
    }

    const nextW = Math.max(MIN_SCALE_SIZE, right - left);
    const nextH = Math.max(MIN_SCALE_SIZE, bottom - top);
    const nextPx = left + anchorX * nextW;
    const nextPy = top + (1 - anchorY) * nextH;

    active.entry.size = [nextW, nextH];
    active.entry.position = [nextPx, nextPy];
    active.def.size = [nextW, nextH];
    active.def.position = [nextPx, nextPy];
  }

  /**
   * @param {object} ctx
   * @param {{ x: number, y: number, w: number, h: number }} preview
   * @param {number} index
   * @param {object} def
   * @param {object} entry
   * @param {number} mx
   * @param {number} my
   * @param {'x' | 'y' | 'z'} axis
   * @returns {boolean}
   */
  function startAxisDrag(ctx, preview, index, def, entry, mx, my, axis) {
    const camera = ctx.camera;
    const root = entry?.root;
    if (!camera || !root || !axisGizmo) return false;
    const dir = axisVector(axis, _axis);
    const origin = axisGizmo.position.clone();
    const plane = axisDragPlane(dir, origin, camera.getWorldPosition(_camPos));
    aimRaycaster(camera, mx, my, preview);
    if (!raycaster.ray.intersectPlane(plane, _hit)) return false;
    const [dx, dy, dz] = positionOf(def, root);
    drag = {
      mode: 'axis',
      axis,
      index,
      def,
      entry,
      startMouseX: mx,
      startMouseY: my,
      startPosX: 0,
      startPosY: 0,
      startW: 0,
      startH: 0,
      startBox: { x: 0, y: 0, w: 0, h: 0 },
      anchorX: 0,
      anchorY: 0,
      hasSizeDef: false,
      startSizeDef: undefined,
      startRootX: root.position.x,
      startRootY: root.position.y,
      startRootZ: root.position.z,
      startDefX: dx,
      startDefY: dy,
      startDefZ: dz,
      plane,
      startHit: _hit.clone(),
      moved: false,
    };
    return true;
  }

  /**
   * Slide the object along the arrow. The same world delta is added to the
   * mesh and to `def.position`, even when the mesh origin is not the def center.
   * @param {object} ctx
   * @param {{ x: number, y: number, w: number, h: number }} preview
   * @param {NonNullable<typeof drag>} active
   * @param {number} mx
   * @param {number} my
   */
  function applyAxisDrag(ctx, preview, active, mx, my) {
    const camera = ctx.camera;
    const root = active.entry?.root;
    if (!camera || !root || !active.axis) return;
    aimRaycaster(camera, mx, my, preview);
    if (!raycaster.ray.intersectPlane(active.plane, _hit)) return;
    const dir = axisVector(active.axis, _axis);
    const delta = _hit.clone().sub(active.startHit).dot(dir);
    if (delta === 0 && !active.moved) return;
    active.moved = true;
    root.position.set(
      active.startRootX + dir.x * delta,
      active.startRootY + dir.y * delta,
      active.startRootZ + dir.z * delta,
    );
    const next = [
      active.startDefX + dir.x * delta,
      active.startDefY + dir.y * delta,
      active.startDefZ + dir.z * delta,
    ];
    active.def.position = next;
    if (active.entry.def && active.entry.def !== active.def) {
      active.entry.def.position = next.slice();
    }
  }

  /**
   * @param {object} ctx
   * @param {{ x: number, y: number, w: number, h: number }} preview
   * @param {number} index
   * @param {object} def
   * @param {object} entry
   * @param {number} mx
   * @param {number} my
   * @param {'x' | 'y' | 'z'} axis
   * @returns {boolean}
   */
  function startRotateDrag(ctx, preview, index, def, entry, mx, my, axis) {
    const camera = ctx.camera;
    const root = entry?.root;
    if (!camera || !root || !rotateGizmo) return false;
    const dir = axisVector(axis, new THREE.Vector3());
    const center = rotateGizmo.position.clone();
    const basisU = new THREE.Vector3();
    const basisV = new THREE.Vector3();
    ringBasis(dir, basisU, basisV);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(dir, center);
    aimRaycaster(camera, mx, my, preview);
    if (!raycaster.ray.intersectPlane(plane, _hit)) return false;
    const [rx, ry, rz] = rotationOf(def, root);
    const startQuat = root.quaternion.clone();
    drag = {
      mode: 'rotate',
      axis,
      index,
      def,
      entry,
      startMouseX: mx,
      startMouseY: my,
      startPosX: 0,
      startPosY: 0,
      startW: 0,
      startH: 0,
      startBox: { x: 0, y: 0, w: 0, h: 0 },
      anchorX: 0,
      anchorY: 0,
      hasSizeDef: false,
      startSizeDef: undefined,
      startRootX: 0,
      startRootY: 0,
      startRootZ: 0,
      startDefX: 0,
      startDefY: 0,
      startDefZ: 0,
      plane,
      startHit: _hit.clone(),
      center,
      basisU,
      basisV,
      startRot: [rx, ry, rz],
      startQuat,
      hadRotation: Array.isArray(def.rotation),
      angle: ringAngle(_hit, center, basisU, basisV),
      turned: 0,
      moved: false,
    };
    return true;
  }

  /**
   * Turn the object about the donut axis. The angle is the drag around the
   * ring, added to that Euler component.
   * @param {object} ctx
   * @param {{ x: number, y: number, w: number, h: number }} preview
   * @param {NonNullable<typeof drag>} active
   * @param {number} mx
   * @param {number} my
   */
  function applyRotateDrag(ctx, preview, active, mx, my) {
    const camera = ctx.camera;
    const root = active.entry?.root;
    if (!camera || !root || !active.axis || !active.center) return;
    aimRaycaster(camera, mx, my, preview);
    if (!raycaster.ray.intersectPlane(active.plane, _hit)) return;
    const current = ringAngle(_hit, active.center, active.basisU, active.basisV);
    let step = current - active.angle;
    step = Math.atan2(Math.sin(step), Math.cos(step));
    if (step === 0 && !active.moved) return;
    active.angle = current;
    active.turned += step;
    active.moved = true;
    const dir = axisVector(active.axis, _axis);
    root.quaternion.copy(active.startQuat);
    root.quaternion.premultiply(_turn.setFromAxisAngle(dir, active.turned));
    const next = [root.rotation.x, root.rotation.y, root.rotation.z];
    active.def.rotation = next;
    if (active.entry.def && active.entry.def !== active.def) {
      active.entry.def.rotation = next.slice();
    }
  }

  /**
   * @param {object} def
   * @param {object} entry
   * @param {[number, number, number]} rotation
   * @param {boolean} hadRotation
   */
  function restoreRotation(def, entry, rotation, hadRotation) {
    entry.root.rotation.set(rotation[0], rotation[1], rotation[2]);
    if (hadRotation) {
      def.rotation = rotation.slice();
      if (entry.def && entry.def !== def) entry.def.rotation = rotation.slice();
    } else {
      delete def.rotation;
      if (entry.def && entry.def !== def) delete entry.def.rotation;
    }
  }

  /**
   * One finished mouse gesture becomes the latest undo entry.
   * @param {NonNullable<typeof drag>} active
   */
  /**
   * @param {number[] | undefined} value
   * @param {number} count
   */
  function copyVec(value, count) {
    const src = Array.isArray(value) ? value : [];
    return Array.from({ length: count }, (_, i) => Number(src[i]) || 0);
  }

  function commitDrag(active) {
    const list = getElements?.();
    if (!list || list[active.index] !== active.def) return;
    const def = active.def;
    const entry = active.entry;
    if (active.mode === 'move') {
      pushAction(list, {
        mode: 'move',
        def,
        before: { position: [active.startPosX, active.startPosY] },
        after: { position: copyVec(def.position, 2) },
      });
      return;
    }
    if (active.mode === 'scale') {
      pushAction(list, {
        mode: 'scale',
        def,
        before: {
          position: [active.startPosX, active.startPosY],
          size: [active.startW, active.startH],
          hasSizeDef: active.hasSizeDef,
          sizeDef: Array.isArray(active.startSizeDef) ? [...active.startSizeDef] : active.startSizeDef,
        },
        after: {
          position: copyVec(def.position, 2),
          size: copyVec(entry?.size, 2),
          hasSizeDef: true,
          sizeDef: copyVec(def.size, 2),
        },
      });
      return;
    }
    if (active.mode === 'axis') {
      const root = entry?.root?.position;
      pushAction(list, {
        mode: 'axis',
        def,
        before: {
          position: [active.startDefX, active.startDefY, active.startDefZ],
          root: [active.startRootX, active.startRootY, active.startRootZ],
        },
        after: {
          position: copyVec(def.position, 3),
          root: root ? [root.x, root.y, root.z] : copyVec(def.position, 3),
        },
      });
      return;
    }
    if (active.mode === 'rotate') {
      const rot = entry?.root?.rotation;
      pushAction(list, {
        mode: 'rotate',
        def,
        before: {
          rotation: active.startRot.slice(),
          hadRotation: active.hadRotation,
        },
        after: {
          rotation: rot ? [rot.x, rot.y, rot.z] : copyVec(def.rotation, 3),
          hadRotation: true,
        },
      });
    }
  }

  /**
   * @param {typeof drag} active
   */
  function finishDrag(active) {
    if (active?.moved) commitDrag(active);
  }

  function cancelDrag() {
    if (!drag) return;
    if (drag.mode === 'rotate') {
      if (drag.moved && drag.entry.root) {
        const state = getElements?.() ?? [];
        const entries = getEntries?.() ?? [];
        if (state[drag.index] === drag.def && entries[drag.index] === drag.entry) {
          restoreRotation(drag.def, drag.entry, drag.startRot, drag.hadRotation);
        }
      }
      drag = null;
      return;
    }
    if (drag.mode === 'axis') {
      if (drag.moved) {
        const state = getElements?.() ?? [];
        const entries = getEntries?.() ?? [];
        if (state[drag.index] === drag.def && entries[drag.index] === drag.entry && drag.entry.root) {
          drag.entry.root.position.set(drag.startRootX, drag.startRootY, drag.startRootZ);
          const restored = [drag.startDefX, drag.startDefY, drag.startDefZ];
          drag.def.position = restored;
          if (drag.entry.def && drag.entry.def !== drag.def) {
            drag.entry.def.position = restored.slice();
          }
        }
      }
      drag = null;
      return;
    }
    if (drag.moved) {
      const state = getElements?.() ?? [];
      const entries = getEntries?.() ?? [];
      if (state[drag.index] === drag.def && entries[drag.index] === drag.entry) {
        if (drag.mode === 'scale') {
          drag.entry.size = [drag.startW, drag.startH];
          if (drag.hasSizeDef) {
            drag.def.size = Array.isArray(drag.startSizeDef)
              ? [...drag.startSizeDef]
              : drag.startSizeDef;
          } else {
            delete drag.def.size;
            if (drag.entry.def) delete drag.entry.def.size;
          }
        }
        drag.entry.position = [drag.startPosX, drag.startPosY];
        drag.def.position = [drag.startPosX, drag.startPosY];
      }
    }
    drag = null;
  }

  /**
   * Show `x`, `y`, `w`, `h` at the top right while a 2D element is being dragged.
   * @param {object[]} elements
   * @param {{ width: number, height: number }} win
   * @param {object | null} activeDrag
   */
  function syncDragInfo(elements, win, activeDrag) {
    const infoEl = byId(elements, 'selection-drag-info');
    if (!infoEl) return;

    if (!activeDrag || !activeDrag.moved || !is2DEntry(activeDrag.entry)) {
      infoEl.visible = false;
      return;
    }

    const x = Math.round(Number(activeDrag.entry.position[0]));
    const y = Math.round(Number(activeDrag.entry.position[1]));
    const w = Math.round(Number(activeDrag.entry.size[0]));
    const h = Math.round(Number(activeDrag.entry.size[1]));
    const label = `x: ${x}  y: ${y}  w: ${w}  h: ${h}`;

    infoEl.visible = true;
    infoEl.position = dragInfoPosition(win.width, win.height);
    if (infoEl.text !== label) infoEl.setText?.(label);
  }

  /**
   * @param {object} ctx
   * @param {object} [options]
   * @param {boolean} [options.pointer=true]
   * @param {boolean} [options.clickBlocked=false]
   * @param {boolean} [options.escBlocked=false]
   * @param {{ x: number, y: number, w: number, h: number }} [options.previewBox]
   */
  function update(ctx, options = {}) {
    const { controls, elements, window: win } = ctx;
    const left = controls.mouse.isDown('left');
    const click = left && !prevLeft;
    prevLeft = left;

    const state = getElements?.() ?? [];
    const entries = getEntries?.() ?? [];

    if (options.pointer === false) {
      finishDrag(drag);
      drag = null;
    } else {
      if (!left) {
        finishDrag(drag);
        drag = null;
      }

      const mx = controls.mouse.x;
      const my = controls.mouse.y;

      if (!options.escBlocked && controls.keyboard.justPressed('escape')) {
        if (drag) {
          cancelDrag();
        } else if (getSelectedIndex() >= 0) {
          onSelect(-1);
        }
      } else if (click && !options.clickBlocked && options.previewBox) {
        if (hitBox(mx, my, options.previewBox)) {
          let picked = pick2DElementIndex(mx, my, state, entries);
          const currentIdx = getSelectedIndex();
          const currentDef = currentIdx >= 0 && currentIdx < state.length ? state[currentIdx] : null;
          const currentEntry =
            currentDef && currentIdx < entries.length ? entries[currentIdx] : null;

          let handledCorner = false;
          if (
            currentDef &&
            currentEntry &&
            currentEntry.visible !== false &&
            is2DResizable(currentEntry)
          ) {
            const currentBox = elementScreenBox(currentEntry);
            const corner = currentBox
              ? hitScaleHandle(mx, my, currentBox) ??
                (picked === currentIdx || picked === -1 ? hitScaleCorner(mx, my, currentBox) : null)
              : null;
            if (corner) {
              startDrag('scale', currentIdx, currentDef, currentEntry, mx, my, corner);
              handledCorner = true;
            }
          }

          if (!handledCorner) {
            const handle =
              picked < 0 && currentEntry && is3DEntry(currentEntry) && currentEntry.visible !== false
                ? pickTransformHandle(ctx, mx, my, options.previewBox)
                : null;
            const draggedHandle =
              handle &&
              currentDef &&
              (handle.kind === 'rotate'
                ? startRotateDrag(
                    ctx,
                    options.previewBox,
                    currentIdx,
                    currentDef,
                    currentEntry,
                    mx,
                    my,
                    handle.axis,
                  )
                : startAxisDrag(
                    ctx,
                    options.previewBox,
                    currentIdx,
                    currentDef,
                    currentEntry,
                    mx,
                    my,
                    handle.axis,
                  ));
            if (!draggedHandle) {
              if (picked < 0) {
                picked = pick3DElementIndex(ctx, mx, my, options.previewBox, state, entries);
              }
              onSelect(picked);
              if (picked >= 0) {
                const def = state[picked];
                const entry = entries[picked];
                if (def && is2DEntry(entry) && entry.visible !== false) {
                  startDrag('move', picked, def, entry, mx, my);
                }
              }
            }
          }
        }
      } else if (drag && left) {
        if (drag.mode === 'axis' || drag.mode === 'rotate') {
          const sameTarget =
            options.previewBox &&
            drag.index === getSelectedIndex() &&
            state[drag.index] === drag.def &&
            entries[drag.index] === drag.entry &&
            drag.entry.visible !== false &&
            is3DEntry(drag.entry);
          if (!sameTarget) {
            finishDrag(drag);
            drag = null;
          }
          else if (drag.mode === 'rotate') applyRotateDrag(ctx, options.previewBox, drag, mx, my);
          else applyAxisDrag(ctx, options.previewBox, drag, mx, my);
        } else if (
          drag.index !== getSelectedIndex() ||
          state[drag.index] !== drag.def ||
          entries[drag.index] !== drag.entry ||
          drag.entry.visible === false ||
          !is2DEntry(drag.entry)
        ) {
          finishDrag(drag);
          drag = null;
        } else {
          const dx = mx - drag.startMouseX;
          const dy = my - drag.startMouseY;
          if (dx !== 0 || dy !== 0 || drag.moved) {
            drag.moved = true;
            if (drag.mode === 'scale') {
              applyScaleDrag(drag, dx, dy);
            } else {
              const nextPos = [drag.startPosX + dx, drag.startPosY + dy];
              drag.entry.position = nextPos;
              drag.def.position = [nextPos[0], nextPos[1]];
            }
          }
        }
      }
    }

    const ctrl = controls.keyboard.isDown('lctrl') || controls.keyboard.isDown('rctrl');
    const shift =
      controls.keyboard.isDown('lshift') ||
      controls.keyboard.isDown('rshift') ||
      controls.keyboard.isDown('leftshift') ||
      controls.keyboard.isDown('rightshift');
    if (!drag && ctrl && !shift && controls.keyboard.justPressed('z')) {
      undoLastAction(state, entries);
    } else if (!drag && ctrl && !shift && controls.keyboard.justPressed('y')) {
      redoLastAction(state, entries);
    }

    syncDragInfo(elements, win, drag);

    const selectedIndex = getSelectedIndex();
    const selectedDef = selectedIndex >= 0 && selectedIndex < state.length ? state[selectedIndex] : null;
    const selectedEntry =
      selectedDef && selectedIndex < entries.length ? entries[selectedIndex] : null;

    if (!selectedEntry || selectedEntry.visible === false) {
      syncOutline(elements, null, 19, false);
      syncBoundsCube(ctx.scene, null);
      return;
    }

    const box = elementScreenBox(selectedEntry);
    if (!box) {
      syncOutline(elements, null, 19, false);
      syncBoundsCube(ctx.scene, selectedEntry);
      return;
    }
    syncBoundsCube(ctx.scene, null);

    const entryZ = Number(selectedEntry.zIndex ?? selectedDef?.zIndex ?? 0) || 0;
    const boxZ = entryZ < 19 ? 19 : entryZ + 1;
    syncOutline(elements, box, boxZ, is2DResizable(selectedEntry));
  }

  return { update };
}
