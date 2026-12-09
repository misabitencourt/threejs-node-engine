/**
 * Scene configuration modal. One field per engine scene setting
 * (window, resolution, camera, lights, fps, audio).
 * Screen pixels, origin top-left, y down. Hidden until `open()`.
 */
import { createTextInput, textInputElementDefs } from './textInput.js';
import {
  SCENE_FIELDS,
  captureWindowSize,
  formatSceneField,
} from './sceneSettings.js';

const MODAL_W = 980;
const MODAL_H = 520;
const TITLE_H = 44;
const CLOSE = 28;
const CLOSE_IDLE = 0x3d4658;
const CLOSE_HOVER = 0x3d6ea8;
const TITLE = 'Scene configuration';
const COLS = 3;
const LABEL_H = 14;
const INPUT_H = 32;
const ROW_H = LABEL_H + 4 + INPUT_H + 8;
const PAD = 20;

/**
 * @param {number} x
 * @param {number} y
 * @param {{ x: number, y: number, w: number, h: number }} box
 */
function hitBox(x, y, box) {
  return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
}

/**
 * Centered panel. Shrinks when the window is smaller than the preferred size.
 * @param {number} width
 * @param {number} height
 */
export function sceneConfigBox(width, height) {
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  const panelW = Math.min(MODAL_W, Math.max(640, w - 48));
  const panelH = Math.min(MODAL_H, Math.max(200, h - 48));
  const panel = {
    x: Math.round((w - panelW) / 2),
    y: Math.round((h - panelH) / 2),
    w: panelW,
    h: panelH,
  };
  const close = {
    x: panel.x + panel.w - 8 - CLOSE,
    y: panel.y + Math.round((TITLE_H - CLOSE) / 2),
    w: CLOSE,
    h: CLOSE,
  };
  return { panel, close };
}

/**
 * @param {{ x: number, y: number, w: number, h: number }} panel
 * @param {number} index
 */
function fieldLayout(panel, index) {
  const col = index % COLS;
  const row = Math.floor(index / COLS);
  const innerW = panel.w - PAD * 2;
  const gap = 12;
  const fieldW = Math.floor((innerW - gap * (COLS - 1)) / COLS);
  const x = panel.x + PAD + col * (fieldW + gap);
  const y = panel.y + TITLE_H + 12 + row * ROW_H;
  return {
    label: [x, y],
    input: { x, y: y + LABEL_H + 4, w: fieldW, h: INPUT_H },
  };
}

export function sceneConfigElementDefs() {
  const { panel, close } = sceneConfigBox(1280, 720);
  /** @type {object[]} */
  const fields = [];
  SCENE_FIELDS.forEach((field, index) => {
    const layout = fieldLayout(panel, index);
    fields.push(
      {
        id: `scene-config-label-${field.key}`,
        type: '2dtext',
        text: field.label,
        position: layout.label,
        fontSize: 14,
        padding: 0,
        color: '#c5cad3',
        zIndex: 58,
        visible: false,
      },
      ...textInputElementDefs(`scene-config-in-${field.key}`),
    );
  });
  return [
    {
      id: 'scene-config-backdrop',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: [12, 16, 22, 170],
      position: [0, 0],
      size: [1280, 720],
      zIndex: 56,
      visible: false,
    },
    {
      id: 'scene-config-panel',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: 0x2c313a,
      position: [panel.x, panel.y],
      size: [panel.w, panel.h],
      zIndex: 57,
      visible: false,
    },
    {
      id: 'scene-config-title',
      type: '2dtext',
      text: TITLE,
      position: [panel.x + 16, panel.y + 12],
      fontSize: 16,
      padding: 0,
      color: '#e7e9ee',
      zIndex: 58,
      visible: false,
    },
    {
      id: 'scene-config-close',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: CLOSE_IDLE,
      position: [close.x, close.y],
      size: [close.w, close.h],
      zIndex: 58,
      visible: false,
    },
    {
      id: 'scene-config-close-label',
      type: '2dtext',
      text: '×',
      position: [close.x + close.w / 2, close.y + close.h / 2],
      fontSize: 20,
      padding: 0,
      color: '#e7e9ee',
      anchor: [0.5, 0.5],
      zIndex: 59,
      visible: false,
    },
    ...fields,
  ];
}

/**
 * @param {object} [options]
 * @param {() => object} options.getSettings
 * @param {(key: string, raw: string, ctx: object) => void} [options.onField]
 */
export function createSceneConfigModal({ getSettings, onField } = {}) {
  let shown = false;
  let prevLeft = false;
  let armClick = false;
  /** @type {object | null} */
  let frameCtx = null;

  const inputs = Object.fromEntries(
    SCENE_FIELDS.map((field) => [
      field.key,
      createTextInput({
        idPrefix: `scene-config-in-${field.key}`,
        maxLength: field.key === 'backgroundImage' || field.key === 'title' ? 160 : 64,
        onChange(value) {
          if (shown && frameCtx) onField?.(field.key, value, frameCtx);
        },
      }),
    ]),
  );

  /**
   * @param {object[]} elements
   * @param {string} id
   */
  function byId(elements, id) {
    return elements.find((entry) => entry.def?.id === id);
  }

  /**
   * @param {object} [ctx]
   */
  function open(ctx) {
    const settings = getSettings?.();
    if (settings && ctx) captureWindowSize(ctx, settings);
    for (const field of SCENE_FIELDS) {
      inputs[field.key].setValue(settings ? formatSceneField(settings, field.key) : '');
      inputs[field.key].suppressClick();
    }
    shown = true;
    armClick = true;
  }

  function close() {
    if (!shown) return;
    shown = false;
    for (const field of SCENE_FIELDS) inputs[field.key].blur();
  }

  function isOpen() {
    return shown;
  }

  /**
   * @param {object} ctx
   */
  function update(ctx) {
    frameCtx = ctx;
    const { controls, elements, window: win } = ctx;
    const backdrop = byId(elements, 'scene-config-backdrop');
    const panelEl = byId(elements, 'scene-config-panel');
    const titleEl = byId(elements, 'scene-config-title');
    const closeEl = byId(elements, 'scene-config-close');
    const closeLabel = byId(elements, 'scene-config-close-label');
    const chrome = [backdrop, panelEl, titleEl, closeEl, closeLabel];
    for (const part of chrome) {
      if (part) part.visible = shown;
    }

    const { panel, close: closeBox } = sceneConfigBox(win.width, win.height);
    SCENE_FIELDS.forEach((field, index) => {
      const layout = fieldLayout(panel, index);
      const label = byId(elements, `scene-config-label-${field.key}`);
      if (label) {
        label.visible = shown;
        if (shown) label.position = layout.label;
      }
      inputs[field.key].update(ctx, { visible: shown, box: layout.input });
    });

    if (!shown) {
      prevLeft = controls.mouse.isDown('left');
      return;
    }

    if (backdrop) {
      backdrop.position = [0, 0];
      backdrop.size = [win.width, win.height];
    }
    if (panelEl) {
      panelEl.position = [panel.x, panel.y];
      panelEl.size = [panel.w, panel.h];
    }
    if (titleEl) {
      titleEl.position = [panel.x + 16, panel.y + 12];
      if (titleEl.text !== TITLE) titleEl.setText?.(TITLE);
    }
    if (closeEl) {
      closeEl.position = [closeBox.x, closeBox.y];
      closeEl.size = [closeBox.w, closeBox.h];
    }
    if (closeLabel) {
      closeLabel.position = [closeBox.x + closeBox.w / 2, closeBox.y + closeBox.h / 2];
    }

    const overClose = hitBox(controls.mouse.x, controls.mouse.y, closeBox);
    if (closeEl?.fill) closeEl.fill(overClose ? CLOSE_HOVER : CLOSE_IDLE);

    const left = controls.mouse.isDown('left');
    const click = left && !prevLeft && !armClick;
    prevLeft = left;
    armClick = false;

    if (controls.keyboard.justPressed('escape') || (click && overClose)) {
      close();
    }
  }

  return { open, close, isOpen, update };
}
