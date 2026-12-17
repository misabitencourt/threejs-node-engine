/**
 * Non-closable loading modal: dimmed backdrop, title, and status message.
 * Screen pixels, origin top-left, y down. Hidden until `open(...)`.
 */

const MODAL_W = 420;
const MODAL_H = 140;
const TITLE_H = 44;
const PAD = 20;

/**
 * Centered loading panel rectangle.
 * @param {number} width
 * @param {number} height
 */
export function loadingBox(width, height) {
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  const panelW = Math.min(MODAL_W, Math.max(260, w - 48));
  const panelH = Math.min(MODAL_H, Math.max(120, h - 48));
  return {
    panel: {
      x: Math.round((w - panelW) / 2),
      y: Math.round((h - panelH) / 2),
      w: panelW,
      h: panelH,
    },
  };
}

export function loadingElementDefs() {
  const { panel } = loadingBox(1280, 720);
  return [
    {
      id: 'loading-backdrop',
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
      id: 'loading-panel',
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
      id: 'loading-title',
      type: '2dtext',
      text: 'Loading',
      position: [panel.x + PAD, panel.y + 12],
      fontSize: 16,
      padding: 0,
      color: '#e7e9ee',
      zIndex: 72,
      visible: false,
    },
    {
      id: 'loading-message',
      type: '2dtext',
      text: 'Please wait...',
      position: [panel.x + PAD, panel.y + TITLE_H + 16],
      fontSize: 14,
      padding: 0,
      color: '#d5dae3',
      zIndex: 72,
      visible: false,
    },
  ];
}

export function createLoadingModal() {
  let shown = false;
  let titleText = 'Loading';
  let messageText = 'Please wait...';

  /**
   * @param {object[]} elements
   * @param {string} id
   */
  function byId(elements, id) {
    return elements.find((entry) => entry.def?.id === id);
  }

  /**
   * @param {string | { title?: string, message?: string }} [options]
   */
  function open(options = {}) {
    if (typeof options === 'string') {
      titleText = 'Loading';
      messageText = options || 'Please wait...';
    } else {
      titleText = String(options?.title ?? 'Loading') || 'Loading';
      messageText = String(options?.message ?? 'Please wait...') || 'Please wait...';
    }
    shown = true;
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
    const { elements, window: win } = ctx;
    const backdrop = byId(elements, 'loading-backdrop');
    const panelEl = byId(elements, 'loading-panel');
    const titleEl = byId(elements, 'loading-title');
    const messageEl = byId(elements, 'loading-message');
    for (const part of [backdrop, panelEl, titleEl, messageEl]) {
      if (part) part.visible = shown;
    }
    if (!shown) return;

    const { panel } = loadingBox(win.width, win.height);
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
    if (messageEl) {
      messageEl.position = [panel.x + PAD, panel.y + TITLE_H + 16];
      if (messageEl.text !== messageText) messageEl.setText?.(messageText);
    }
  }

  return { open, close, isOpen, update };
}
