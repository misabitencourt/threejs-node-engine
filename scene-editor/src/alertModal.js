/**
 * Reusable alert modal: dimmed backdrop, title, wrapped message lines, and an OK button.
 * Screen pixels, origin top-left, y down. Hidden until `open(...)`.
 */

const MODAL_W = 480;
const MODAL_H = 220;
const TITLE_H = 44;
const PAD = 20;
const LINE_H = 22;
const MAX_LINES = 4;
const WRAP_CHARS = 54;
const OK_W = 96;
const OK_H = 34;
const OK_IDLE = 0x3d6ea8;
const OK_HOVER = 0x5b8fd6;

/**
 * @param {number} x
 * @param {number} y
 * @param {{ x: number, y: number, w: number, h: number }} box
 */
function hitBox(x, y, box) {
  return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
}

/**
 * Wrap `text` into at most `MAX_LINES` lines of up to `WRAP_CHARS` characters.
 * @param {string} text
 * @returns {string[]}
 */
export function wrapAlertLines(text) {
  const rawLines = String(text ?? '').split(/\r?\n/);
  /** @type {string[]} */
  const out = [];
  for (const raw of rawLines) {
    const words = raw.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push(' ');
      continue;
    }
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= WRAP_CHARS) {
        current += ` ${word}`;
      } else {
        out.push(current);
        current = word;
      }
      if (out.length >= MAX_LINES) break;
    }
    if (out.length < MAX_LINES && current) out.push(current);
    if (out.length >= MAX_LINES) break;
  }
  while (out.length < MAX_LINES) out.push(' ');
  return out.slice(0, MAX_LINES);
}

/**
 * Centered alert panel and OK button rectangles.
 * @param {number} width
 * @param {number} height
 */
export function alertBox(width, height) {
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  const panelW = Math.min(MODAL_W, Math.max(280, w - 48));
  const panelH = Math.min(MODAL_H, Math.max(160, h - 48));
  const panel = {
    x: Math.round((w - panelW) / 2),
    y: Math.round((h - panelH) / 2),
    w: panelW,
    h: panelH,
  };
  const ok = {
    x: panel.x + panel.w - PAD - OK_W,
    y: panel.y + panel.h - PAD - OK_H,
    w: OK_W,
    h: OK_H,
  };
  return { panel, ok };
}

export function alertElementDefs() {
  const { panel, ok } = alertBox(1280, 720);
  const lines = Array.from({ length: MAX_LINES }, (_, i) => ({
    id: `alert-line-${i}`,
    type: '2dtext',
    text: ' ',
    position: [panel.x + PAD, panel.y + TITLE_H + 8 + i * LINE_H],
    fontSize: 14,
    padding: 0,
    color: '#d5dae3',
    zIndex: 72,
    visible: false,
  }));
  return [
    {
      id: 'alert-backdrop',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: [12, 16, 22, 185],
      position: [0, 0],
      size: [1280, 720],
      zIndex: 70,
      visible: false,
    },
    {
      id: 'alert-panel',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: 0x2c313a,
      position: [panel.x, panel.y],
      size: [panel.w, panel.h],
      zIndex: 71,
      visible: false,
    },
    {
      id: 'alert-title',
      type: '2dtext',
      text: 'Info',
      position: [panel.x + PAD, panel.y + 12],
      fontSize: 16,
      padding: 0,
      color: '#e7e9ee',
      zIndex: 72,
      visible: false,
    },
    ...lines,
    {
      id: 'alert-ok',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: OK_IDLE,
      position: [ok.x, ok.y],
      size: [ok.w, ok.h],
      zIndex: 72,
      visible: false,
    },
    {
      id: 'alert-ok-label',
      type: '2dtext',
      text: 'OK',
      position: [ok.x + ok.w / 2, ok.y + ok.h / 2],
      fontSize: 14,
      padding: 0,
      color: '#e7e9ee',
      anchor: [0.5, 0.5],
      zIndex: 73,
      visible: false,
    },
  ];
}

export function createAlertModal() {
  let shown = false;
  let titleText = 'Info';
  let lines = Array(MAX_LINES).fill(' ');
  let prevLeft = false;
  let armClick = false;

  /**
   * @param {object[]} elements
   * @param {string} id
   */
  function byId(elements, id) {
    return elements.find((entry) => entry.def?.id === id);
  }

  /**
   * @param {string | { title?: string, message?: string }} options
   */
  function open(options) {
    if (typeof options === 'string') {
      titleText = 'Info';
      lines = wrapAlertLines(options);
    } else {
      titleText = String(options?.title ?? 'Info') || 'Info';
      lines = wrapAlertLines(options?.message ?? '');
    }
    shown = true;
    armClick = true;
  }

  function close() {
    shown = false;
  }

  function isOpen() {
    return shown;
  }

  /**
   * @param {object} ctx
   */
  function update(ctx) {
    const { controls, elements, window: win } = ctx;
    const backdrop = byId(elements, 'alert-backdrop');
    const panelEl = byId(elements, 'alert-panel');
    const titleEl = byId(elements, 'alert-title');
    const okEl = byId(elements, 'alert-ok');
    const okLabel = byId(elements, 'alert-ok-label');
    const chrome = [backdrop, panelEl, titleEl, okEl, okLabel];
    for (const part of chrome) {
      if (part) part.visible = shown;
    }

    const { panel, ok } = alertBox(win.width, win.height);
    for (let i = 0; i < MAX_LINES; i++) {
      const lineEl = byId(elements, `alert-line-${i}`);
      if (!lineEl) continue;
      lineEl.visible = shown;
      if (shown) {
        lineEl.position = [panel.x + PAD, panel.y + TITLE_H + 8 + i * LINE_H];
        const nextText = lines[i] ?? ' ';
        if (lineEl.text !== nextText) lineEl.setText?.(nextText);
      }
    }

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
      titleEl.position = [panel.x + PAD, panel.y + 12];
      if (titleEl.text !== titleText) titleEl.setText?.(titleText);
    }
    if (okEl) {
      okEl.position = [ok.x, ok.y];
      okEl.size = [ok.w, ok.h];
    }
    if (okLabel) {
      okLabel.position = [ok.x + ok.w / 2, ok.y + ok.h / 2];
    }

    const overOk = hitBox(controls.mouse.x, controls.mouse.y, ok);
    if (okEl?.fill) okEl.fill(overOk ? OK_HOVER : OK_IDLE);

    const left = controls.mouse.isDown('left');
    const click = left && !prevLeft && !armClick;
    prevLeft = left;
    armClick = false;

    if (
      controls.keyboard.justPressed('escape') ||
      controls.keyboard.justPressed('return') ||
      controls.keyboard.justPressed('kp_enter') ||
      (click && overOk)
    ) {
      close();
    }
  }

  return { open, close, isOpen, update };
}
