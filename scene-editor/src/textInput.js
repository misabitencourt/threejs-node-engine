/**
 * Single-line text field and multi-line textarea built from engine HUD elements
 * (`2dbitmap` plate + `2dtext`), with Ctrl+C/Ctrl+V clipboard support and key repeat.
 */
import sdl from '@kmamal/sdl';

const REPEAT_DELAY = 0.42;
const REPEAT_INTERVAL = 0.045;

const PRINTABLE = 'abcdefghijklmnopqrstuvwxyz0123456789';
const EXTRA = {
  period: '.',
  comma: ',',
  minus: '-',
  kp_period: '.',
  kp_minus: '-',
  slash: '/',
  apostrophe: "'",
  semicolon: ';',
  equals: '=',
  leftbracket: '[',
  rightbracket: ']',
  backslash: '\\',
  grave: '`',
};

const SHIFT_DIGIT = {
  1: '!',
  2: '@',
  3: '#',
  4: '$',
  5: '%',
  6: '^',
  7: '&',
  8: '*',
  9: '(',
  0: ')',
};

const SHIFT_EXTRA = {
  period: '>',
  comma: '<',
  minus: '_',
  kp_minus: '_',
  slash: '?',
  apostrophe: '"',
  semicolon: ':',
  equals: '+',
  leftbracket: '{',
  rightbracket: '}',
  backslash: '|',
  grave: '~',
};

/**
 * @param {number} x
 * @param {number} y
 * @param {{ x: number, y: number, w: number, h: number }} box
 */
function hitBox(x, y, box) {
  return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
}

/**
 * @param {{ isDown: (key: string) => boolean }} keyboard
 */
function ctrlDown(keyboard) {
  return (
    keyboard.isDown('lctrl') ||
    keyboard.isDown('rctrl') ||
    keyboard.isDown('leftctrl') ||
    keyboard.isDown('rightctrl') ||
    keyboard.isDown('ctrl')
  );
}

/**
 * @param {{ isDown: (key: string) => boolean }} keyboard
 */
function modifierDown(keyboard) {
  return (
    ctrlDown(keyboard) ||
    keyboard.isDown('lalt') ||
    keyboard.isDown('ralt') ||
    keyboard.isDown('leftalt') ||
    keyboard.isDown('rightalt') ||
    keyboard.isDown('lgui') ||
    keyboard.isDown('rgui')
  );
}

/**
 * @param {{ justPressed: (key: string) => boolean, isDown: (key: string) => boolean }} keyboard
 * @param {'justPressed' | 'isDown'} method
 * @param {boolean} allowNewline
 * @returns {string | null}
 */
function findKeyToken(keyboard, method, allowNewline) {
  const check = (name) => !!keyboard[method]?.(name);
  if (allowNewline && (check('return') || check('kp_enter'))) return 'newline';
  if (check('backspace')) return 'backspace';
  if (check('space')) return 'space';
  for (const name of Object.keys(EXTRA)) {
    if (check(name)) return name;
  }
  for (const ch of PRINTABLE) {
    if (check(ch)) return ch;
  }
  return null;
}

/**
 * @param {{ isDown: (key: string) => boolean }} keyboard
 * @param {string} token
 * @returns {boolean}
 */
function isTokenDown(keyboard, token) {
  if (token === 'newline') {
    return keyboard.isDown('return') || keyboard.isDown('kp_enter');
  }
  return keyboard.isDown(token);
}

/**
 * @param {{ isDown: (key: string) => boolean }} keyboard
 * @param {string} token
 * @returns {string | null}
 */
function resolveKeyValue(keyboard, token) {
  if (token === 'newline') return '\n';
  if (token === 'backspace') return 'backspace';
  if (token === 'space') return ' ';
  const shift =
    keyboard.isDown('lshift') ||
    keyboard.isDown('rshift') ||
    keyboard.isDown('leftshift') ||
    keyboard.isDown('rightshift');
  if (Object.prototype.hasOwnProperty.call(EXTRA, token)) {
    return shift && SHIFT_EXTRA[token] ? SHIFT_EXTRA[token] : EXTRA[token];
  }
  if (PRINTABLE.includes(token)) {
    if (shift && SHIFT_DIGIT[token]) return SHIFT_DIGIT[token];
    return shift ? token.toUpperCase() : token;
  }
  return null;
}

/**
 * Tracks key presses and emits repeated characters while a key is held down.
 * @param {{ allowNewline?: boolean }} [options]
 */
function createKeyRepeater({ allowNewline = false } = {}) {
  let heldToken = /** @type {string | null} */ (null);
  let heldElapsed = 0;
  let repeatAccum = 0;

  function reset() {
    heldToken = null;
    heldElapsed = 0;
    repeatAccum = 0;
  }

  /**
   * @param {{ justPressed: (key: string) => boolean, isDown: (key: string) => boolean }} keyboard
   * @param {number} dt
   * @returns {string | null}
   */
  function step(keyboard, dt) {
    if (modifierDown(keyboard)) {
      reset();
      return null;
    }
    const fresh = findKeyToken(keyboard, 'justPressed', allowNewline);
    if (fresh) {
      heldToken = fresh;
      heldElapsed = 0;
      repeatAccum = 0;
      return resolveKeyValue(keyboard, fresh);
    }
    if (!heldToken || !isTokenDown(keyboard, heldToken)) {
      reset();
      return null;
    }
    heldElapsed += dt;
    if (heldElapsed < REPEAT_DELAY) return null;
    repeatAccum += dt;
    if (repeatAccum < REPEAT_INTERVAL) return null;
    repeatAccum -= REPEAT_INTERVAL;
    return resolveKeyValue(keyboard, heldToken);
  }

  return { step, reset };
}

/**
 * @param {{ text?: string | null, setText?: (value: string) => void }} clipboard
 * @param {string} value
 */
function copyToClipboard(clipboard, value) {
  try {
    clipboard?.setText?.(String(value ?? ''));
  } catch {
    /* ignore clipboard errors in headless environments */
  }
}

/**
 * @param {{ text?: string | null }} clipboard
 * @returns {string}
 */
function readFromClipboard(clipboard) {
  try {
    const text = clipboard?.text;
    return typeof text === 'string' ? text : '';
  } catch {
    return '';
  }
}

/**
 * Shared text editing step supporting Ctrl+C, Ctrl+V, and held-key repetition.
 * @param {object} params
 * @param {string} params.value
 * @param {number} params.maxLength
 * @param {boolean} params.allowNewline
 * @param {{ justPressed: (key: string) => boolean, isDown: (key: string) => boolean }} params.keyboard
 * @param {number} params.dt
 * @param {ReturnType<typeof createKeyRepeater>} params.repeater
 * @param {{ text?: string | null, setText?: (value: string) => void }} params.clipboard
 * @param {(value: string) => void} [params.onChange]
 * @returns {string}
 */
function applyKeyboardEdit({
  value,
  maxLength,
  allowNewline,
  keyboard,
  dt,
  repeater,
  clipboard,
  onChange,
}) {
  if (ctrlDown(keyboard)) {
    repeater.reset();
    if (keyboard.justPressed('c')) {
      copyToClipboard(clipboard, value);
    } else if (keyboard.justPressed('v')) {
      const raw = readFromClipboard(clipboard);
      const normalized = allowNewline ? raw.replace(/\r\n?/g, '\n') : raw.replace(/\r?\n/g, ' ');
      const room = Math.max(0, maxLength - value.length);
      const addition = normalized.slice(0, room);
      if (addition) {
        const next = value + addition;
        onChange?.(next);
        return next;
      }
    }
    return value;
  }

  const key = repeater.step(keyboard, dt);
  if (key === 'backspace') {
    if (value.length === 0) return value;
    const next = value.slice(0, -1);
    onChange?.(next);
    return next;
  }
  if (key != null && value.length < maxLength) {
    const next = value + key;
    onChange?.(next);
    return next;
  }
  return value;
}

/**
 * @param {string} idPrefix
 */
export function textInputElementDefs(idPrefix) {
  return [
    {
      id: `${idPrefix}-bg`,
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: 0x1a222c,
      position: [0, 0],
      size: [200, 36],
      zIndex: 61,
      visible: false,
    },
    {
      id: `${idPrefix}-text`,
      type: '2dtext',
      text: ' ',
      position: [0, 0],
      fontSize: 16,
      padding: 0,
      color: '#e7e9ee',
      zIndex: 62,
      visible: false,
    },
  ];
}

/**
 * @param {object} options
 * @param {string} options.idPrefix
 * @param {number} [options.maxLength]
 * @param {(value: string) => void} [options.onChange]
 * @param {{ text?: string | null, setText?: (value: string) => void }} [options.clipboard]
 */
export function createTextInput({
  idPrefix,
  maxLength = 48,
  onChange,
  clipboard = sdl.clipboard,
}) {
  let value = '';
  let focused = false;
  let blink = 0;
  let prevLeft = false;
  let armClick = false;
  let shownText = '';
  const repeater = createKeyRepeater({ allowNewline: false });

  /**
   * @param {object[]} elements
   * @param {string} id
   */
  function byId(elements, id) {
    return elements.find((entry) => entry.def?.id === id);
  }

  /**
   * @param {string} next
   */
  function setValue(next) {
    value = String(next ?? '').slice(0, maxLength);
  }

  function getValue() {
    return value;
  }

  function focus() {
    focused = true;
    blink = 0;
  }

  /** Ignore the click that opened the field, so it stays focused. */
  function suppressClick() {
    armClick = true;
  }

  function blur() {
    focused = false;
  }

  /**
   * @param {object} ctx
   * @param {{ visible: boolean, box: { x: number, y: number, w: number, h: number } }} view
   */
  function update(ctx, view) {
    const { controls, elements } = ctx;
    const bg = byId(elements, `${idPrefix}-bg`);
    const label = byId(elements, `${idPrefix}-text`);
    const visible = !!view.visible;
    if (bg) bg.visible = visible;
    if (label) label.visible = visible;

    const left = controls.mouse.isDown('left');
    const click = left && !prevLeft && !armClick;
    prevLeft = left;
    armClick = false;

    if (!visible) {
      focused = false;
      repeater.reset();
      return;
    }

    const box = view.box;
    if (bg) {
      bg.position = [box.x, box.y];
      bg.size = [box.w, box.h];
    }
    if (label) label.position = [box.x + 10, box.y + 8];
    if (view.blocked) {
      focused = false;
      repeater.reset();
      return;
    }

    if (click) focused = hitBox(controls.mouse.x, controls.mouse.y, box);

    if (focused) {
      const dt = Math.max(0, Number(ctx.delta) || 1 / 60);
      blink += ctx.delta ?? 0;
      value = applyKeyboardEdit({
        value,
        maxLength,
        allowNewline: false,
        keyboard: controls.keyboard,
        dt,
        repeater,
        clipboard,
        onChange,
      });
    } else {
      repeater.reset();
    }

    const showCursor = focused && Math.floor(blink * 2) % 2 === 0;
    const display = value.length === 0 ? (showCursor ? '_' : ' ') : value + (showCursor ? '_' : '');
    if (label && display !== shownText) {
      shownText = display;
      label.setText?.(display);
    }
  }

  return { setValue, getValue, focus, blur, suppressClick, update };
}

const BTN_IDLE = 0x3d4658;
const BTN_HOVER = 0x4d586e;
const BTN_GAP = 4;
const BTN_ICON_SIZE = 18;

/**
 * Element definitions for a text input paired with right-side icon buttons.
 * @param {string} idPrefix
 * @param {{ key: string, icon: string }[]} [buttons]
 */
export function textInputWithButtonsElementDefs(idPrefix, buttons = []) {
  const defs = [...textInputElementDefs(idPrefix)];
  for (const btn of buttons) {
    defs.push(
      {
        id: `${idPrefix}-btn-${btn.key}-bg`,
        type: '2dbitmap',
        width: 1,
        height: 1,
        fill: BTN_IDLE,
        position: [0, 0],
        size: [32, 32],
        zIndex: 61,
        visible: false,
      },
      {
        id: `${idPrefix}-btn-${btn.key}-icon`,
        type: '2dimagesprite',
        image: btn.icon,
        position: [0, 0],
        size: [BTN_ICON_SIZE, BTN_ICON_SIZE],
        zIndex: 62,
        visible: false,
      },
    );
  }
  return defs;
}

/**
 * Text input with icon buttons aligned on the right of `view.box`.
 * @param {object} options
 * @param {string} options.idPrefix
 * @param {number} [options.maxLength]
 * @param {(value: string) => void} [options.onChange]
 * @param {{ key: string, icon: string, onClick?: (ctx: object) => void }[]} [options.buttons]
 */
export function createTextInputWithButtons({ idPrefix, maxLength = 48, onChange, buttons = [] }) {
  const input = createTextInput({ idPrefix, maxLength, onChange });
  let prevLeft = false;
  let armClick = false;

  /**
   * @param {object[]} elements
   * @param {string} id
   */
  function byId(elements, id) {
    return elements.find((entry) => entry.def?.id === id);
  }

  function suppressClick() {
    armClick = true;
    input.suppressClick();
  }

  /**
   * @param {object} ctx
   * @param {{ visible: boolean, box: { x: number, y: number, w: number, h: number } }} view
   */
  function update(ctx, view) {
    const { controls, elements } = ctx;
    const visible = !!view.visible;
    const box = view.box;
    const btnSize = Math.max(1, box.h | 0);
    const count = buttons.length;
    const buttonsW = count > 0 ? count * (btnSize + BTN_GAP) : 0;
    const inputBox = {
      x: box.x,
      y: box.y,
      w: Math.max(40, box.w - buttonsW),
      h: box.h,
    };

    input.update(ctx, { visible, box: inputBox, blocked: !!view.blocked });

    const left = controls.mouse.isDown('left');
    const click = left && !prevLeft && !armClick && !view.blocked;
    prevLeft = left;
    armClick = false;

    const mx = controls.mouse.x;
    const my = controls.mouse.y;
    const iconPad = Math.round((btnSize - BTN_ICON_SIZE) / 2);

    buttons.forEach((btn, i) => {
      const bg = byId(elements, `${idPrefix}-btn-${btn.key}-bg`);
      const icon = byId(elements, `${idPrefix}-btn-${btn.key}-icon`);
      if (bg) bg.visible = visible;
      if (icon) icon.visible = visible;
      if (!visible) return;

      const btnBox = {
        x: inputBox.x + inputBox.w + BTN_GAP + i * (btnSize + BTN_GAP),
        y: box.y,
        w: btnSize,
        h: btnSize,
      };
      if (bg) {
        bg.position = [btnBox.x, btnBox.y];
        bg.size = [btnBox.w, btnBox.h];
      }
      if (icon) {
        icon.position = [btnBox.x + iconPad, btnBox.y + iconPad];
        icon.size = [BTN_ICON_SIZE, BTN_ICON_SIZE];
      }
      const over = !view.blocked && hitBox(mx, my, btnBox);
      if (bg?.fill) bg.fill(over ? BTN_HOVER : BTN_IDLE);
      if (click && over) btn.onClick?.(ctx);
    });
  }

  return {
    setValue: input.setValue,
    getValue: input.getValue,
    focus: input.focus,
    blur: input.blur,
    suppressClick,
    update,
  };
}

const TEXTAREA_ROWS = 5;
const TEXTAREA_LINE_H = 22;
const TEXTAREA_PAD_X = 10;
const TEXTAREA_PAD_Y = 8;

/**
 * Split `text` on explicit newlines and soft-wrap long lines to `maxChars`.
 * @param {string} text
 * @param {number} maxChars
 * @returns {string[]}
 */
export function wrapTextAreaLines(text, maxChars) {
  const limit = Math.max(8, maxChars | 0);
  const paragraphs = String(text ?? '').split('\n');
  /** @type {string[]} */
  const lines = [];
  for (const para of paragraphs) {
    if (para.length === 0) {
      lines.push('');
      continue;
    }
    for (let i = 0; i < para.length; i += limit) {
      lines.push(para.slice(i, i + limit));
    }
  }
  return lines.length > 0 ? lines : [''];
}

/**
 * Element definitions for a 5-row multi-line textarea.
 * @param {string} idPrefix
 * @param {number} [rows]
 */
export function textareaElementDefs(idPrefix, rows = TEXTAREA_ROWS) {
  const lineDefs = Array.from({ length: rows }, (_, i) => ({
    id: `${idPrefix}-line-${i}`,
    type: '2dtext',
    text: ' ',
    position: [0, 0],
    fontSize: 16,
    padding: 0,
    color: '#e7e9ee',
    zIndex: 62,
    visible: false,
  }));
  return [
    {
      id: `${idPrefix}-bg`,
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: 0x1a222c,
      position: [0, 0],
      size: [200, TEXTAREA_PAD_Y * 2 + rows * TEXTAREA_LINE_H],
      zIndex: 61,
      visible: false,
    },
    ...lineDefs,
  ];
}

/**
 * Multi-line textarea supporting Enter/newlines and 5 visible rows.
 * @param {object} options
 * @param {string} options.idPrefix
 * @param {number} [options.rows]
 * @param {number} [options.maxLength]
 * @param {(value: string) => void} [options.onChange]
 * @param {{ text?: string | null, setText?: (value: string) => void }} [options.clipboard]
 */
export function createTextArea({
  idPrefix,
  rows = TEXTAREA_ROWS,
  maxLength = 1000,
  onChange,
  clipboard = sdl.clipboard,
}) {
  let value = '';
  let focused = false;
  let blink = 0;
  let prevLeft = false;
  let armClick = false;
  /** @type {string[]} */
  let shownLines = Array(rows).fill('');
  const repeater = createKeyRepeater({ allowNewline: true });

  /**
   * @param {object[]} elements
   * @param {string} id
   */
  function byId(elements, id) {
    return elements.find((entry) => entry.def?.id === id);
  }

  /**
   * @param {string} next
   */
  function setValue(next) {
    value = String(next ?? '').slice(0, maxLength);
  }

  function getValue() {
    return value;
  }

  function focus() {
    focused = true;
    blink = 0;
  }

  function suppressClick() {
    armClick = true;
  }

  function blur() {
    focused = false;
  }

  /**
   * @param {object} ctx
   * @param {{ visible: boolean, box: { x: number, y: number, w: number, h: number }, blocked?: boolean }} view
   */
  function update(ctx, view) {
    const { controls, elements } = ctx;
    const bg = byId(elements, `${idPrefix}-bg`);
    const visible = !!view.visible;
    if (bg) bg.visible = visible;
    for (let i = 0; i < rows; i++) {
      const lineEl = byId(elements, `${idPrefix}-line-${i}`);
      if (lineEl) lineEl.visible = visible;
    }

    const left = controls.mouse.isDown('left');
    const click = left && !prevLeft && !armClick;
    prevLeft = left;
    armClick = false;

    if (!visible) {
      focused = false;
      repeater.reset();
      return;
    }

    const box = view.box;
    if (bg) {
      bg.position = [box.x, box.y];
      bg.size = [box.w, box.h];
    }

    if (view.blocked) {
      focused = false;
      repeater.reset();
      return;
    }

    if (click) focused = hitBox(controls.mouse.x, controls.mouse.y, box);

    if (focused) {
      const dt = Math.max(0, Number(ctx.delta) || 1 / 60);
      blink += ctx.delta ?? 0;
      value = applyKeyboardEdit({
        value,
        maxLength,
        allowNewline: true,
        keyboard: controls.keyboard,
        dt,
        repeater,
        clipboard,
        onChange,
      });
    } else {
      repeater.reset();
    }

    const showCursor = focused && Math.floor(blink * 2) % 2 === 0;
    const charsPerLine = Math.max(12, Math.floor((box.w - TEXTAREA_PAD_X * 2) / 9));
    const wrapped = wrapTextAreaLines(value + (showCursor ? '_' : ''), charsPerLine);
    const tail = wrapped.slice(-rows);

    for (let i = 0; i < rows; i++) {
      const lineEl = byId(elements, `${idPrefix}-line-${i}`);
      if (!lineEl) continue;
      lineEl.position = [box.x + TEXTAREA_PAD_X, box.y + TEXTAREA_PAD_Y + i * TEXTAREA_LINE_H];
      const text = tail[i] || ' ';
      if (text !== shownLines[i]) {
        shownLines[i] = text;
        lineEl.setText?.(text);
      }
    }
  }

  return { setValue, getValue, focus, blur, suppressClick, update };
}
