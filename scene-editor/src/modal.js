/**
 * Modal panel: dimmed backdrop, title, and a close button.
 * Screen pixels, origin top-left, y down. Hidden until `open(title)`.
 */

const MODAL_W = 920;
const MODAL_H = 600;
const TITLE_H = 44;
const CLOSE = 28;
const CLOSE_IDLE = 0x3d4658;
const CLOSE_HOVER = 0x3d6ea8;
const BUTTON_IDLE = 0x3a4250;
const BUTTON_HOVER = 0x3d6ea8;
const BUTTON_H = 40;
const BUTTON_GAP = 12;
const BUTTON_PAD = 24;
const BUTTON_COLS = 2;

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
export function modalBox(width, height) {
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  const panelW = Math.min(MODAL_W, Math.max(240, w - 48));
  const panelH = Math.min(MODAL_H, Math.max(160, h - 48));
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
 * Button rectangles inside the panel, under the title.
 * @param {{ x: number, y: number, w: number, h: number }} panel
 * @param {number} count
 */
export function modalButtonBoxes(panel, count) {
  const innerW = Math.max(1, panel.w - BUTTON_PAD * 2);
  const btnW = Math.floor((innerW - BUTTON_GAP * (BUTTON_COLS - 1)) / BUTTON_COLS);
  /** @type {{ x: number, y: number, w: number, h: number }[]} */
  const boxes = [];
  for (let i = 0; i < count; i++) {
    const col = i % BUTTON_COLS;
    const row = Math.floor(i / BUTTON_COLS);
    boxes.push({
      x: panel.x + BUTTON_PAD + col * (btnW + BUTTON_GAP),
      y: panel.y + TITLE_H + BUTTON_PAD + row * (BUTTON_H + BUTTON_GAP),
      w: btnW,
      h: BUTTON_H,
    });
  }
  return boxes;
}

/**
 * @param {number} [windowWidth]
 * @param {number} [windowHeight]
 * @param {{ type: string, label: string }[]} [buttons]
 */
export function modalElementDefs(windowWidth = 1280, windowHeight = 720, buttons = []) {
  const { panel, close } = modalBox(windowWidth, windowHeight);
  const boxes = modalButtonBoxes(panel, buttons.length);
  /** @type {object[]} */
  const buttonDefs = [];
  buttons.forEach((button, index) => {
    const box = boxes[index];
    buttonDefs.push(
      {
        id: `modal-btn-${index}`,
        type: '2dbitmap',
        width: 1,
        height: 1,
        fill: BUTTON_IDLE,
        position: [box.x, box.y],
        size: [box.w, box.h],
        zIndex: 42,
        visible: false,
      },
      {
        id: `modal-btn-label-${index}`,
        type: '2dtext',
        text: button.label,
        position: [box.x + 14, box.y + 10],
        fontSize: 15,
        padding: 0,
        color: '#e7e9ee',
        zIndex: 43,
        visible: false,
      },
    );
  });
  return [
    {
      id: 'modal-backdrop',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: [12, 16, 22, 170],
      position: [0, 0],
      size: [windowWidth, windowHeight],
      zIndex: 40,
      visible: false,
    },
    {
      id: 'modal-panel',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: 0x2c313a,
      position: [panel.x, panel.y],
      size: [panel.w, panel.h],
      zIndex: 41,
      visible: false,
    },
    {
      id: 'modal-title',
      type: '2dtext',
      text: ' ',
      position: [panel.x + 16, panel.y + 12],
      fontSize: 16,
      padding: 0,
      color: '#e7e9ee',
      zIndex: 42,
      visible: false,
    },
    {
      id: 'modal-close',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: CLOSE_IDLE,
      position: [close.x, close.y],
      size: [close.w, close.h],
      zIndex: 42,
      visible: false,
    },
    {
      id: 'modal-close-label',
      type: '2dtext',
      text: '×',
      position: [close.x + close.w / 2, close.y + close.h / 2],
      fontSize: 20,
      padding: 0,
      color: '#e7e9ee',
      anchor: [0.5, 0.5],
      zIndex: 43,
      visible: false,
    },
    ...buttonDefs,
  ];
}

/**
 * @param {object} [options]
 * @param {() => void} [options.onClose]
 * @param {{ type: string, label: string }[]} [options.buttons]
 * @param {(type: string, ctx: object) => void} [options.onSelect]
 */
export function createModal({ onClose, buttons = [], onSelect } = {}) {
  let shown = false;
  let title = '';
  let prevLeft = false;

  /**
   * @param {object[]} elements
   * @param {string} id
   */
  function byId(elements, id) {
    return elements.find((entry) => entry.def?.id === id);
  }

  /**
   * @param {string} [nextTitle]
   */
  function open(nextTitle = '') {
    title = nextTitle != null ? String(nextTitle) : '';
    shown = true;
  }

  function close() {
    if (!shown) return;
    shown = false;
    onClose?.();
  }

  function isOpen() {
    return shown;
  }

  /**
   * @param {object} ctx
   */
  function update(ctx) {
    const { controls, elements, window: win } = ctx;
    const backdrop = byId(elements, 'modal-backdrop');
    const panelEl = byId(elements, 'modal-panel');
    const titleEl = byId(elements, 'modal-title');
    const closeEl = byId(elements, 'modal-close');
    const closeLabel = byId(elements, 'modal-close-label');
    const buttonEls = buttons.map((_, index) => ({
      plate: byId(elements, `modal-btn-${index}`),
      label: byId(elements, `modal-btn-label-${index}`),
    }));
    const parts = [
      backdrop,
      panelEl,
      titleEl,
      closeEl,
      closeLabel,
      ...buttonEls.flatMap((entry) => [entry.plate, entry.label]),
    ];

    for (const part of parts) {
      if (part) part.visible = shown;
    }
    if (!shown) {
      prevLeft = controls.mouse.isDown('left');
      return;
    }

    const { panel, close: closeBox } = modalBox(win.width, win.height);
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
      if (titleEl.text !== title) titleEl.setText?.(title || ' ');
    }
    if (closeEl) {
      closeEl.position = [closeBox.x, closeBox.y];
      closeEl.size = [closeBox.w, closeBox.h];
    }
    if (closeLabel) {
      closeLabel.position = [closeBox.x + closeBox.w / 2, closeBox.y + closeBox.h / 2];
    }

    const boxes = modalButtonBoxes(panel, buttons.length);
    buttonEls.forEach((entry, index) => {
      const box = boxes[index];
      if (entry.plate) {
        entry.plate.position = [box.x, box.y];
        entry.plate.size = [box.w, box.h];
      }
      if (entry.label) entry.label.position = [box.x + 14, box.y + 10];
    });

    const mx = controls.mouse.x;
    const my = controls.mouse.y;
    const overClose = hitBox(mx, my, closeBox);
    const overButton = boxes.findIndex((box) => hitBox(mx, my, box));
    if (closeEl?.fill) closeEl.fill(overClose ? CLOSE_HOVER : CLOSE_IDLE);
    buttonEls.forEach((entry, index) => {
      entry.plate?.fill?.(index === overButton ? BUTTON_HOVER : BUTTON_IDLE);
    });

    const left = controls.mouse.isDown('left');
    const click = left && !prevLeft;
    prevLeft = left;

    if (controls.keyboard.justPressed('escape') || (click && overClose)) {
      close();
      return;
    }
    if (click && overButton >= 0) onSelect?.(buttons[overButton].type, ctx);
  }

  return { open, close, isOpen, update };
}
