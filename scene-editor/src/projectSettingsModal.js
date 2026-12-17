/**
 * Project settings modal: external tool commands (code editor, AI CLI,
 * sprite editor, Tiled, 3D modeler) and a button to open package.json.
 * Screen pixels, origin top-left, y down. Hidden until `open()`.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createTextInputWithButtons,
  textInputWithButtonsElementDefs,
} from './textInput.js';

const ASSETS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets');
const FOLDER_ICON = path.join(ASSETS_DIR, 'folder-open.png');
const INFO_ICON = path.join(ASSETS_DIR, 'info.png');
const FIELD_BUTTONS = [
  { key: 'folder', icon: FOLDER_ICON },
  { key: 'info', icon: INFO_ICON },
];

const MODAL_W = 760;
const MODAL_H = 320;
const TITLE_H = 44;
const CLOSE = 28;
const CLOSE_IDLE = 0x3d4658;
const CLOSE_HOVER = 0x3d6ea8;
const BTN_IDLE = 0x3d6ea8;
const BTN_HOVER = 0x5b8fd6;
const TITLE = 'Project settings';
const COLS = 2;
const LABEL_H = 14;
const INPUT_H = 32;
const ROW_H = LABEL_H + 4 + INPUT_H + 10;
const PAD = 20;
const BTN_W = 180;
const BTN_H = 34;

/** @type {{ key: string, label: string, info: string }[]} */
export const PROJECT_FIELDS = [
  {
    key: 'codeEditor',
    label: 'Code editor',
    info: 'Command or executable path to open JavaScript and JSON files (for example: code, gedit, subl).',
  },
  {
    key: 'aiCli',
    label: 'AI CLI command',
    info: 'Command or executable path to launch your AI CLI assistant (for example: claude, codex, gemini).',
  },
  {
    key: 'spriteEditor',
    label: 'Sprite editor',
    info: 'Command or executable path for your 2D sprite editor (for example: aseprite, libresprite).',
  },
  {
    key: 'tiled',
    label: 'Tiled command',
    info: 'Command or executable path to open Tiled or your tileset/tilemap editor (for example: tiled).',
  },
  {
    key: 'modeler3d',
    label: '3D modeler',
    info: 'Command or executable path to open your 3D modeling software (for example: blender).',
  },
];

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
export function projectSettingsBox(width, height) {
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  const panelW = Math.min(MODAL_W, Math.max(520, w - 48));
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
  const rows = Math.ceil(PROJECT_FIELDS.length / COLS);
  const packageButton = {
    x: panel.x + PAD,
    y: panel.y + TITLE_H + 14 + rows * ROW_H + 4,
    w: BTN_W,
    h: BTN_H,
  };
  return { panel, close, packageButton };
}

/**
 * @param {{ x: number, y: number, w: number, h: number }} panel
 * @param {number} index
 */
function fieldLayout(panel, index) {
  const col = index % COLS;
  const row = Math.floor(index / COLS);
  const innerW = panel.w - PAD * 2;
  const gap = 16;
  const fieldW = Math.floor((innerW - gap * (COLS - 1)) / COLS);
  const x = panel.x + PAD + col * (fieldW + gap);
  const y = panel.y + TITLE_H + 14 + row * ROW_H;
  return {
    label: [x, y],
    input: { x, y: y + LABEL_H + 4, w: fieldW, h: INPUT_H },
  };
}

export function projectSettingsElementDefs() {
  const { panel, close, packageButton } = projectSettingsBox(1280, 720);
  /** @type {object[]} */
  const fields = [];
  PROJECT_FIELDS.forEach((field, index) => {
    const layout = fieldLayout(panel, index);
    fields.push(
      {
        id: `project-settings-label-${field.key}`,
        type: '2dtext',
        text: field.label,
        position: layout.label,
        fontSize: 14,
        padding: 0,
        color: '#c5cad3',
        zIndex: 58,
        visible: false,
      },
      ...textInputWithButtonsElementDefs(`project-settings-in-${field.key}`, FIELD_BUTTONS),
    );
  });
  return [
    {
      id: 'project-settings-backdrop',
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
      id: 'project-settings-panel',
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
      id: 'project-settings-title',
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
      id: 'project-settings-close',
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
      id: 'project-settings-close-label',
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
    {
      id: 'project-settings-pkg-btn',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: BTN_IDLE,
      position: [packageButton.x, packageButton.y],
      size: [packageButton.w, packageButton.h],
      zIndex: 58,
      visible: false,
    },
    {
      id: 'project-settings-pkg-label',
      type: '2dtext',
      text: 'Edit package.json',
      position: [packageButton.x + packageButton.w / 2, packageButton.y + packageButton.h / 2],
      fontSize: 14,
      padding: 0,
      color: '#e7e9ee',
      anchor: [0.5, 0.5],
      zIndex: 59,
      visible: false,
    },
  ];
}

/**
 * @param {object} [options]
 * @param {() => Record<string, string>} options.getSettings
 * @param {(key: string, value: string, ctx: object) => void} [options.onField]
 * @param {(ctx: object) => void} [options.onEditPackageJson]
 * @param {(key: string, ctx: object) => string | null | undefined} [options.onBrowseFile]
 * @param {(field: { key: string, label: string, info: string }, ctx: object) => void} [options.onInfo]
 */
export function createProjectSettingsModal({
  getSettings,
  onField,
  onEditPackageJson,
  onBrowseFile,
  onInfo,
} = {}) {
  let shown = false;
  let prevLeft = false;
  let armClick = false;
  /** @type {object | null} */
  let frameCtx = null;

  const inputs = Object.fromEntries(
    PROJECT_FIELDS.map((field) => [
      field.key,
      createTextInputWithButtons({
        idPrefix: `project-settings-in-${field.key}`,
        maxLength: 512,
        buttons: [
          {
            key: 'folder',
            icon: FOLDER_ICON,
            onClick() {
              const file = onBrowseFile?.(field.key, frameCtx);
              if (!file) return;
              inputs[field.key].setValue(file);
              if (frameCtx) onField?.(field.key, file, frameCtx);
            },
          },
          {
            key: 'info',
            icon: INFO_ICON,
            onClick() {
              onInfo?.(field, frameCtx);
            },
          },
        ],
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

  function open() {
    const settings = getSettings?.() ?? {};
    for (const field of PROJECT_FIELDS) {
      inputs[field.key].setValue(String(settings[field.key] ?? ''));
      inputs[field.key].suppressClick();
    }
    shown = true;
    armClick = true;
  }

  function close() {
    if (!shown) return;
    shown = false;
    for (const field of PROJECT_FIELDS) inputs[field.key].blur();
  }

  function isOpen() {
    return shown;
  }

  /**
   * @param {object} ctx
   * @param {{ blocked?: boolean }} [options]
   */
  function update(ctx, options = {}) {
    frameCtx = ctx;
    const blocked = !!options.blocked;
    const { controls, elements, window: win } = ctx;
    const backdrop = byId(elements, 'project-settings-backdrop');
    const panelEl = byId(elements, 'project-settings-panel');
    const titleEl = byId(elements, 'project-settings-title');
    const closeEl = byId(elements, 'project-settings-close');
    const closeLabel = byId(elements, 'project-settings-close-label');
    const pkgBtn = byId(elements, 'project-settings-pkg-btn');
    const pkgLabel = byId(elements, 'project-settings-pkg-label');
    const chrome = [backdrop, panelEl, titleEl, closeEl, closeLabel, pkgBtn, pkgLabel];
    for (const part of chrome) {
      if (part) part.visible = shown;
    }

    const { panel, close: closeBox, packageButton } = projectSettingsBox(win.width, win.height);
    PROJECT_FIELDS.forEach((field, index) => {
      const layout = fieldLayout(panel, index);
      const label = byId(elements, `project-settings-label-${field.key}`);
      if (label) {
        label.visible = shown;
        if (shown) label.position = layout.label;
      }
      inputs[field.key].update(ctx, { visible: shown, box: layout.input, blocked });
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
    if (pkgBtn) {
      pkgBtn.position = [packageButton.x, packageButton.y];
      pkgBtn.size = [packageButton.w, packageButton.h];
    }
    if (pkgLabel) {
      pkgLabel.position = [
        packageButton.x + packageButton.w / 2,
        packageButton.y + packageButton.h / 2,
      ];
    }

    const mx = controls.mouse.x;
    const my = controls.mouse.y;
    const overClose = !blocked && hitBox(mx, my, closeBox);
    if (closeEl?.fill) closeEl.fill(overClose ? CLOSE_HOVER : CLOSE_IDLE);

    const overPkg = !blocked && hitBox(mx, my, packageButton);
    if (pkgBtn?.fill) pkgBtn.fill(overPkg ? BTN_HOVER : BTN_IDLE);

    const left = controls.mouse.isDown('left');
    const click = left && !prevLeft && !armClick && !blocked;
    prevLeft = left;
    armClick = false;
    if (blocked) return;

    if (controls.keyboard.justPressed('escape') || (click && overClose)) {
      close();
      return;
    }
    if (click && overPkg) {
      onEditPackageJson?.(ctx);
    }
  }

  return { open, close, isOpen, update };
}
