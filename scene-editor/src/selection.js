/**
 * Scene element selection, 2D selection outline (blue square around the
 * selected 2D element), and drag-to-move for selected 2D elements.
 */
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
   *   mode: 'move' | 'scale',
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

  function cancelDrag() {
    if (!drag) return;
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
      drag = null;
    } else {
      if (!left) {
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
          const picked = pick2DElementIndex(mx, my, state, entries);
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
      } else if (drag && left) {
        const sameTarget =
          drag.index === getSelectedIndex() &&
          state[drag.index] === drag.def &&
          entries[drag.index] === drag.entry &&
          drag.entry.visible !== false &&
          is2DEntry(drag.entry);
        if (!sameTarget) {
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

    syncDragInfo(elements, win, drag);

    const selectedIndex = getSelectedIndex();
    const selectedDef = selectedIndex >= 0 && selectedIndex < state.length ? state[selectedIndex] : null;
    const selectedEntry =
      selectedDef && selectedIndex < entries.length ? entries[selectedIndex] : null;

    if (!selectedEntry || selectedEntry.visible === false) {
      syncOutline(elements, null, 19, false);
      return;
    }

    const box = elementScreenBox(selectedEntry);
    if (!box) {
      syncOutline(elements, null, 19, false);
      return;
    }

    const entryZ = Number(selectedEntry.zIndex ?? selectedDef?.zIndex ?? 0) || 0;
    const boxZ = entryZ < 19 ? 19 : entryZ + 1;
    syncOutline(elements, box, boxZ, is2DResizable(selectedEntry));
  }

  return { update };
}
