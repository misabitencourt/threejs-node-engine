/**
 * AI Prompt modal: dimmed backdrop, title (`AI Prompt`), close button,
 * 10-row textarea, and Run AI prompt button.
 * Screen pixels, origin top-left, y down. Hidden until `open()`.
 */
import { createTextArea, textareaElementDefs } from './textInput.js';

const MODAL_W = 680;
const MODAL_H = 380;
const TITLE_H = 44;
const CLOSE = 28;
const CLOSE_IDLE = 0x3d4658;
const CLOSE_HOVER = 0x3d6ea8;
const BTN_IDLE = 0x3d6ea8;
const BTN_HOVER = 0x5b8fd6;
const TITLE = 'AI Prompt';
const PAD = 20;
const TEXTAREA_ROWS = 10;
const TEXTAREA_H = TEXTAREA_ROWS * 22 + 16;
const BTN_W = 156;
const BTN_H = 34;

/**
 * @param {number} x
 * @param {number} y
 * @param {{ x: number, y: number, w: number, h: number }} box
 */
function hitBox(x, y, box) {
  return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
}

/**
 * Centered panel and close button rectangles.
 * @param {number} width
 * @param {number} height
 */
export function aiPromptBox(width, height) {
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  const panelW = Math.min(MODAL_W, Math.max(320, w - 48));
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
  const textarea = {
    x: panel.x + PAD,
    y: panel.y + TITLE_H + 14,
    w: panel.w - PAD * 2,
    h: TEXTAREA_H,
  };
  const runButton = {
    x: panel.x + panel.w - PAD - BTN_W,
    y: panel.y + panel.h - PAD - BTN_H,
    w: BTN_W,
    h: BTN_H,
  };
  return { panel, close, textarea, runButton };
}

export function aiPromptElementDefs() {
  const { panel, close, runButton } = aiPromptBox(1280, 720);
  return [
    {
      id: 'ai-prompt-backdrop',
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
      id: 'ai-prompt-panel',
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
      id: 'ai-prompt-title',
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
      id: 'ai-prompt-close',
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
      id: 'ai-prompt-close-label',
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
    ...textareaElementDefs('ai-prompt-input', TEXTAREA_ROWS),
    {
      id: 'ai-prompt-run-btn',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: BTN_IDLE,
      position: [runButton.x, runButton.y],
      size: [runButton.w, runButton.h],
      zIndex: 58,
      visible: false,
    },
    {
      id: 'ai-prompt-run-label',
      type: '2dtext',
      text: 'Run AI prompt',
      position: [runButton.x + runButton.w / 2, runButton.y + runButton.h / 2],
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
 * @param {(prompt: string, ctx: object) => void} [options.onRun]
 */
export function createAiPromptModal({ onRun } = {}) {
  let shown = false;
  let prevLeft = false;
  let armClick = false;

  const promptInput = createTextArea({
    idPrefix: 'ai-prompt-input',
    rows: TEXTAREA_ROWS,
    maxLength: 2000,
  });

  /**
   * @param {object[]} elements
   * @param {string} id
   */
  function byId(elements, id) {
    return elements.find((entry) => entry.def?.id === id);
  }

  function open() {
    promptInput.suppressClick();
    promptInput.focus();
    shown = true;
    armClick = true;
  }

  function close() {
    if (!shown) return;
    shown = false;
    promptInput.blur();
  }

  function isOpen() {
    return shown;
  }

  /**
   * @param {object} ctx
   */
  function update(ctx) {
    const { controls, elements, window: win } = ctx;
    const backdrop = byId(elements, 'ai-prompt-backdrop');
    const panelEl = byId(elements, 'ai-prompt-panel');
    const titleEl = byId(elements, 'ai-prompt-title');
    const closeEl = byId(elements, 'ai-prompt-close');
    const closeLabel = byId(elements, 'ai-prompt-close-label');
    const runBtn = byId(elements, 'ai-prompt-run-btn');
    const runLabel = byId(elements, 'ai-prompt-run-label');
    for (const part of [backdrop, panelEl, titleEl, closeEl, closeLabel, runBtn, runLabel]) {
      if (part) part.visible = shown;
    }

    const { panel, close: closeBox, textarea, runButton } = aiPromptBox(win.width, win.height);
    promptInput.update(ctx, { visible: shown, box: textarea });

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
    if (runBtn) {
      runBtn.position = [runButton.x, runButton.y];
      runBtn.size = [runButton.w, runButton.h];
    }
    if (runLabel) {
      runLabel.position = [runButton.x + runButton.w / 2, runButton.y + runButton.h / 2];
    }

    const overClose = hitBox(controls.mouse.x, controls.mouse.y, closeBox);
    if (closeEl?.fill) closeEl.fill(overClose ? CLOSE_HOVER : CLOSE_IDLE);

    const overRun = hitBox(controls.mouse.x, controls.mouse.y, runButton);
    if (runBtn?.fill) runBtn.fill(overRun ? BTN_HOVER : BTN_IDLE);

    const left = controls.mouse.isDown('left');
    const click = left && !prevLeft && !armClick;
    prevLeft = left;
    armClick = false;

    if (controls.keyboard.justPressed('escape') || (click && overClose)) {
      close();
      return;
    }
    if (click && overRun) {
      onRun?.(promptInput.getValue(), ctx);
    }
  }

  return {
    open,
    close,
    isOpen,
    update,
    getValue: promptInput.getValue,
    setValue: promptInput.setValue,
  };
}
