/**
 * Single-line text field built from engine HUD elements (`2dbitmap` plate + `2dtext`),
 * the same idea as `src/prompt.js`: click to focus, type, backspace, blinking cursor.
 */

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
 * @param {{ justPressed: (key: string) => boolean, isDown: (key: string) => boolean }} keyboard
 * @returns {string|null}
 */
function modifierDown(keyboard) {
  return (
    keyboard.isDown('lctrl') ||
    keyboard.isDown('rctrl') ||
    keyboard.isDown('lalt') ||
    keyboard.isDown('ralt') ||
    keyboard.isDown('lgui') ||
    keyboard.isDown('rgui')
  );
}

function readTypedKey(keyboard) {
  if (modifierDown(keyboard)) return null;
  if (keyboard.justPressed('backspace')) return 'backspace';
  if (keyboard.justPressed('space')) return ' ';
  const shift =
    keyboard.isDown('lshift') ||
    keyboard.isDown('rshift') ||
    keyboard.isDown('leftshift') ||
    keyboard.isDown('rightshift');
  for (const [name, ch] of Object.entries(EXTRA)) {
    if (!keyboard.justPressed(name)) continue;
    if (shift && SHIFT_EXTRA[name]) return SHIFT_EXTRA[name];
    return ch;
  }
  for (const ch of PRINTABLE) {
    if (!keyboard.justPressed(ch)) continue;
    if (shift && SHIFT_DIGIT[ch]) return SHIFT_DIGIT[ch];
    return shift ? ch.toUpperCase() : ch;
  }
  return null;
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
 */
export function createTextInput({ idPrefix, maxLength = 48, onChange }) {
  let value = '';
  let focused = false;
  let blink = 0;
  let prevLeft = false;
  let armClick = false;
  let shownText = '';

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
      return;
    }

    if (click) focused = hitBox(controls.mouse.x, controls.mouse.y, box);

    if (focused) {
      blink += ctx.delta ?? 0;
      const key = readTypedKey(controls.keyboard);
      if (key === 'backspace') {
        value = value.slice(0, -1);
        onChange?.(value);
      } else if (key != null && value.length < maxLength) {
        value += key;
        onChange?.(value);
      }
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
