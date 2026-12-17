/**
 * Element properties modal. Fields are the properties shared across engine
 * elements (see the engine README and examples): id, visible, position,
 * rotation, scale, pushForce, the text string on text elements, and the HUD
 * fields zIndex, opacity, mirrorX, mirrorY. A field is shown only when that
 * element type uses it.
 */
import { createTextInput, textInputElementDefs } from './textInput.js';

const MODAL_W = 760;
const MODAL_H = 560;
const TITLE_H = 44;
const CLOSE = 28;
const CLOSE_IDLE = 0x3d4658;
const CLOSE_HOVER = 0x3d6ea8;
const IMAGE_IDLE = 0x3d6ea8;
const IMAGE_HOVER = 0x5b8fd6;
const INPUT_H = 32;
const LABEL_H = 16;
const ROW_H = LABEL_H + 4 + INPUT_H + 12;
const COLS = 2;

const HUD = new Set(['2dtext', '2dimagesprite', '2dbitmap']);
const TRANSFORM = new Set(['geometry', 'text', '3dimagesprite', 'gltf']);
/** Object scale (x, y, z) on a mesh. Includes factory aliases of the same objects. */
const OBJECT_SCALE = new Set([
  'geometry',
  'text',
  '3dtext',
  '3dimagesprite',
  'imagesprite',
  'imageSprite',
  'gltf',
  'glb',
  'model',
]);
/** Map scale is one number baked into the terrain mesh. */
const MAP_SCALE = new Set(['heightmap', '3dtile', 'tile3d', 'tilemap']);
const TEXT = new Set(['text', '2dtext']);
const SPRITE = new Set([
  '2dimagesprite',
  'imageSprite2d',
  'imagesprite2d',
  '3dimagesprite',
  'imagesprite',
  'imageSprite',
]);
const AUDIO = new Set(['sfx', 'sound', 'soundeffect', 'music', 'soundtrack']);
const MUSIC = new Set(['music', 'soundtrack']);
const IMAGE_BUTTON = new Set([...SPRITE, 'heightmap']);
const TILE_BUTTON = new Set(['3dtile', 'tile3d', 'tilemap']);
const TEXTURE_BUTTON = new Set([
  'heightmap',
  '3dtile',
  'tile3d',
  'tilemap',
  'geometry',
  'text',
  '3dtext',
]);

/** @type {{ key: string, label: string }[]} */
export const PROPERTY_FIELDS = [
  { key: 'id', label: 'Id' },
  { key: 'text', label: 'Text' },
  { key: 'visible', label: 'Visible' },
  { key: 'position', label: 'Position' },
  { key: 'rotation', label: 'Rotation' },
  { key: 'scale', label: 'Scale' },
  { key: 'pushForce', label: 'Push force' },
  { key: 'zIndex', label: 'zIndex' },
  { key: 'opacity', label: 'Opacity' },
  { key: 'mirrorX', label: 'Mirror X' },
  { key: 'mirrorY', label: 'Mirror Y' },
  { key: 'cropX', label: 'Sprite X' },
  { key: 'cropY', label: 'Sprite Y' },
  { key: 'cropW', label: 'Sprite width' },
  { key: 'cropH', label: 'Sprite height' },
  { key: 'file', label: 'Audio file' },
  { key: 'volume', label: 'Volume' },
  { key: 'loop', label: 'Loop' },
  { key: 'autoplay', label: 'Autoplay' },
];

/**
 * @param {string} type
 * @param {string} key
 */
export function fieldApplies(type, key) {
  if (key === 'id') return true;
  if (AUDIO.has(type)) {
    if (key === 'file' || key === 'volume' || key === 'autoplay') return true;
    if (key === 'loop') return MUSIC.has(type);
    return false;
  }
  if (key === 'visible') return true;
  if (key === 'text') return TEXT.has(type);
  if (key === 'position') return type !== 'background';
  if (key === 'scale') return OBJECT_SCALE.has(type) || MAP_SCALE.has(type);
  if (key === 'rotation' || key === 'pushForce') return TRANSFORM.has(type);
  if (key === 'cropX' || key === 'cropY' || key === 'cropW' || key === 'cropH') {
    return SPRITE.has(type);
  }
  if (key === 'zIndex' || key === 'opacity' || key === 'mirrorX' || key === 'mirrorY') {
    return HUD.has(type);
  }
  return false;
}

/**
 * @param {number} x
 * @param {number} y
 * @param {{ x: number, y: number, w: number, h: number }} box
 */
function hitBox(x, y, box) {
  return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
}

/**
 * @param {unknown} value
 * @param {number[]} fallback
 */
function vecText(value, fallback) {
  const src = Array.isArray(value) && value.length >= fallback.length ? value : fallback;
  return fallback.map((_, i) => String(src[i] ?? 0)).join(', ');
}

/**
 * @param {object} def
 * @param {string} key
 */
export function formatField(def, key) {
  const hud = HUD.has(def?.type);
  switch (key) {
    case 'id':
      return def?.id != null ? String(def.id) : '';
    case 'text':
      return def?.text != null ? String(def.text) : '';
    case 'visible':
      return def?.visible === false ? 'false' : 'true';
    case 'position':
      return vecText(def?.position, hud ? [0, 0] : [0, 0, 0]);
    case 'rotation':
      return vecText(def?.rotation, [0, 0, 0]);
    case 'scale':
      if (MAP_SCALE.has(def?.type)) {
        const n = Number(def?.scale);
        return Number.isFinite(n) ? String(n) : '1';
      }
      return vecText(
        Array.isArray(def?.scale)
          ? def.scale
          : def?.scale != null
            ? [def.scale, def.scale, def.scale]
            : null,
        [1, 1, 1],
      );
    case 'pushForce':
      return Array.isArray(def?.pushForce) ? vecText(def.pushForce, [0, 0, 0]) : '';
    case 'zIndex':
      return def?.zIndex != null ? String(def.zIndex) : '';
    case 'opacity':
      return def?.opacity != null ? String(def.opacity) : '1';
    case 'mirrorX':
      return def?.mirrorX ? 'true' : 'false';
    case 'mirrorY':
      return def?.mirrorY ? 'true' : 'false';
    case 'cropX':
      return def?.crop?.x != null ? String(def.crop.x) : '';
    case 'cropY':
      return def?.crop?.y != null ? String(def.crop.y) : '';
    case 'cropW':
      return def?.crop?.w != null ? String(def.crop.w) : '';
    case 'cropH':
      return def?.crop?.h != null ? String(def.crop.h) : '';
    case 'file': {
      const path = def?.file ?? def?.audio ?? def?.src ?? def?.path ?? '';
      return path != null ? String(path) : '';
    }
    case 'volume':
      return def?.volume != null ? String(def.volume) : MUSIC.has(def?.type) ? '0.4' : '0.85';
    case 'loop':
      return def?.loop !== false ? 'true' : 'false';
    case 'autoplay':
      return (def?.autoplay != null ? !!def.autoplay : MUSIC.has(def?.type)) ? 'true' : 'false';
    default:
      return '';
  }
}

/**
 * @param {string} raw
 * @param {number} count
 * @returns {number[]|null}
 */
function parseVec(raw, count) {
  const parts = String(raw)
    .split(/[,\s]+/)
    .filter((part) => part !== '');
  if (parts.length < count) return null;
  const nums = parts.slice(0, count).map((part) => Number(part));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  return nums;
}

/**
 * @param {string} raw
 * @returns {boolean|null}
 */
function parseBool(raw) {
  const text = String(raw).trim().toLowerCase();
  if (text === 'true' || text === '1' || text === 'yes') return true;
  if (text === 'false' || text === '0' || text === 'no') return false;
  return null;
}

/**
 * Write one property onto the scene definition and the live runtime entry.
 * Incomplete numbers are ignored so a half-typed vector does not jump the object.
 * Map scale returns `{ respawn: true }` because that number is baked into the mesh.
 * @param {object} def
 * @param {object | null | undefined} entry
 * @param {string} key
 * @param {string} raw
 * @returns {{ respawn?: boolean } | void}
 */
export function applyElementField(def, entry, key, raw) {
  if (!def || !fieldApplies(def.type, key)) return;
  const live = entry?.def;
  const hud = HUD.has(def.type);

  if (key === 'id') {
    const trimmed = String(raw).trim();
    if (trimmed === '') {
      delete def.id;
      if (live) delete live.id;
    } else {
      def.id = trimmed;
      if (live) live.id = trimmed;
    }
    return;
  }

  if (key === 'text') {
    const value = String(raw);
    def.text = value;
    if (live) live.text = value;
    if (typeof entry?.setText === 'function') entry.setText(value);
    else if (entry) entry.text = value;
    return;
  }

  if (key === 'visible') {
    const value = parseBool(raw);
    if (value == null) return;
    def.visible = value;
    if (live) live.visible = value;
    if (entry) entry.visible = value;
    return;
  }

  if (key === 'position') {
    const vec = parseVec(raw, hud ? 2 : 3);
    if (!vec) return;
    def.position = vec;
    if (live) live.position = vec.slice();
    if (hud && entry) entry.position = vec;
    else if (entry?.root) entry.root.position.set(vec[0], vec[1], vec[2] ?? 0);
    return;
  }

  if (key === 'rotation') {
    const vec = parseVec(raw, 3);
    if (!vec) return;
    def.rotation = vec;
    if (live) live.rotation = vec.slice();
    if (entry?.root) entry.root.rotation.set(vec[0], vec[1], vec[2]);
    return;
  }

  if (key === 'scale') {
    if (MAP_SCALE.has(def.type)) {
      const n = Number(String(raw).trim());
      if (!(n > 0)) return;
      if (Number(def.scale) === n) return;
      def.scale = n;
      if (live) live.scale = n;
      return { respawn: true };
    }
    const vec = parseVec(raw, 3);
    if (!vec) return;
    def.scale = vec;
    if (live) live.scale = vec.slice();
    if (entry?.root) entry.root.scale.set(vec[0], vec[1], vec[2]);
    return;
  }

  if (key === 'pushForce') {
    if (String(raw).trim() === '') {
      def.pushForce = null;
      if (live) live.pushForce = null;
      if (entry) entry.pushForce = null;
      return;
    }
    const vec = parseVec(raw, 3);
    if (!vec) return;
    def.pushForce = vec;
    if (live) live.pushForce = vec.slice();
    if (entry) entry.pushForce = vec;
    return;
  }

  if (key === 'zIndex') {
    if (String(raw).trim() === '') return;
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    def.zIndex = n;
    if (live) live.zIndex = n;
    if (entry) entry.zIndex = n;
    return;
  }

  if (key === 'opacity') {
    const n = Number(String(raw).trim());
    if (!Number.isFinite(n)) return;
    const opacity = Math.min(1, Math.max(0, n));
    def.opacity = opacity;
    if (live) live.opacity = opacity;
    if (entry) entry.opacity = opacity;
    return;
  }

  if (key === 'mirrorX' || key === 'mirrorY') {
    const value = parseBool(raw);
    if (value == null) return;
    def[key] = value;
    if (live) live[key] = value;
    if (entry) entry[key] = value;
    return;
  }

  if (key === 'cropX' || key === 'cropY' || key === 'cropW' || key === 'cropH') {
    const text = String(raw).trim();
    if (text === '') return;
    const n = Number(text);
    if (!Number.isFinite(n)) return;
    const isSize = key === 'cropW' || key === 'cropH';
    if (isSize ? !(n > 0) : n < 0) return;
    const rect = {
      x: def.crop?.x ?? entry?.crop?.x ?? 0,
      y: def.crop?.y ?? entry?.crop?.y ?? 0,
      w: def.crop?.w ?? entry?.crop?.w ?? entry?.sheetSize?.width ?? 1,
      h: def.crop?.h ?? entry?.crop?.h ?? entry?.sheetSize?.height ?? 1,
    };
    if (key === 'cropX') rect.x = n;
    else if (key === 'cropY') rect.y = n;
    else if (key === 'cropW') rect.w = n;
    else rect.h = n;
    def.crop = rect;
    if (live) live.crop = { ...rect };
    if (entry) entry.crop = { ...rect };
    return;
  }

  if (key === 'file') {
    const value = String(raw).trim();
    def.file = value;
    if (live) live.file = value;
    if (entry) entry.file = value;
    return;
  }

  if (key === 'volume') {
    const n = Number(String(raw).trim());
    if (!Number.isFinite(n)) return;
    const volume = Math.min(1, Math.max(0, n));
    def.volume = volume;
    if (live) live.volume = volume;
    if (entry) entry.volume = volume;
    return;
  }

  if (key === 'loop' || key === 'autoplay') {
    const value = parseBool(raw);
    if (value == null) return;
    def[key] = value;
    if (live) live[key] = value;
    if (entry) entry[key] = value;
  }
}

/**
 * @param {number} width
 * @param {number} height
 */
export function propertiesBox(width, height) {
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  const panelW = Math.min(MODAL_W, Math.max(360, w - 48));
  const panelH = Math.min(MODAL_H, Math.max(280, h - 48));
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
  const innerW = panel.w - 48;
  const fieldW = Math.floor((innerW - 16) / COLS);
  const x = panel.x + 24 + col * (fieldW + 16);
  const y = panel.y + TITLE_H + 36 + row * ROW_H;
  return {
    label: [x, y],
    input: { x, y: y + LABEL_H + 4, w: fieldW, h: INPUT_H },
  };
}

export function propertiesElementDefs() {
  const { panel, close } = propertiesBox(1280, 720);
  /** @type {object[]} */
  const fields = [];
  PROPERTY_FIELDS.forEach((field, index) => {
    const layout = fieldLayout(panel, index);
    fields.push(
      {
        id: `props-label-${field.key}`,
        type: '2dtext',
        text: field.label,
        position: layout.label,
        fontSize: 14,
        padding: 0,
        color: '#c5cad3',
        zIndex: 52,
        visible: false,
      },
      ...textInputElementDefs(`props-in-${field.key}`),
    );
  });
  return [
    {
      id: 'props-backdrop',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: [12, 16, 22, 170],
      position: [0, 0],
      size: [1280, 720],
      zIndex: 50,
      visible: false,
    },
    {
      id: 'props-panel',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: 0x2c313a,
      position: [panel.x, panel.y],
      size: [panel.w, panel.h],
      zIndex: 51,
      visible: false,
    },
    {
      id: 'props-title',
      type: '2dtext',
      text: 'Properties',
      position: [panel.x + 16, panel.y + 12],
      fontSize: 16,
      padding: 0,
      color: '#e7e9ee',
      zIndex: 52,
      visible: false,
    },
    {
      id: 'props-close',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: CLOSE_IDLE,
      position: [close.x, close.y],
      size: [close.w, close.h],
      zIndex: 52,
      visible: false,
    },
    {
      id: 'props-close-label',
      type: '2dtext',
      text: '×',
      position: [close.x + close.w / 2, close.y + close.h / 2],
      fontSize: 20,
      padding: 0,
      color: '#e7e9ee',
      anchor: [0.5, 0.5],
      zIndex: 53,
      visible: false,
    },
    {
      id: 'props-type',
      type: '2dtext',
      text: ' ',
      position: [panel.x + 24, panel.y + TITLE_H + 12],
      fontSize: 14,
      padding: 0,
      color: '#aeb6c2',
      zIndex: 52,
      visible: false,
    },
    {
      id: 'props-image',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: IMAGE_IDLE,
      position: [panel.x + 24, panel.y + panel.h - 56],
      size: [168, 32],
      zIndex: 54,
      visible: false,
    },
    {
      id: 'props-image-label',
      type: '2dtext',
      text: 'Change image',
      position: [panel.x + 24 + 84, panel.y + panel.h - 56 + 16],
      fontSize: 14,
      padding: 0,
      color: '#e7e9ee',
      anchor: [0.5, 0.5],
      zIndex: 55,
      visible: false,
    },
    {
      id: 'props-texture',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: IMAGE_IDLE,
      position: [panel.x + 204, panel.y + panel.h - 56],
      size: [168, 32],
      zIndex: 54,
      visible: false,
    },
    {
      id: 'props-texture-label',
      type: '2dtext',
      text: 'Change texture',
      position: [panel.x + 204 + 84, panel.y + panel.h - 56 + 16],
      fontSize: 14,
      padding: 0,
      color: '#e7e9ee',
      anchor: [0.5, 0.5],
      zIndex: 55,
      visible: false,
    },
    ...fields,
  ];
}

/**
 * @param {object} [options]
 * @param {(index: number, key: string, raw: string, ctx: object) => void} [options.onField]
 * @param {(index: number, ctx: object) => void} [options.onChangeImage]
 * @param {(index: number, ctx: object) => void} [options.onChangeModel]
 * @param {(index: number, ctx: object) => void} [options.onChangeTile]
 * @param {(index: number, ctx: object) => void} [options.onChangeTexture]
 * @param {(index: number, ctx: object) => void} [options.onChangeAudio]
 * @param {(index: number, ctx: object) => void} [options.onPlayAudio]
 */
export function createPropertiesModal({
  onField,
  onChangeImage,
  onChangeModel,
  onChangeTile,
  onChangeTexture,
  onChangeAudio,
  onPlayAudio,
} = {}) {
  let shown = false;
  let index = -1;
  let elementType = '';
  let typeLabel = '';
  let prevLeft = false;
  let armClick = false;
  /** @type {object | null} */
  let frameCtx = null;

  const inputs = Object.fromEntries(
    PROPERTY_FIELDS.map((field) => [
      field.key,
      createTextInput({
        idPrefix: `props-in-${field.key}`,
        maxLength: field.key === 'text' || field.key === 'file' ? 160 : 64,
        onChange(value) {
          if (shown && index >= 0 && frameCtx) onField?.(index, field.key, value, frameCtx);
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
   * @param {number} elementIndex
   * @param {object} def
   */
  function open(elementIndex, def) {
    index = elementIndex;
    elementType = def?.type != null ? String(def.type) : '';
    typeLabel = elementType ? `Type: ${elementType}` : ' ';
    for (const field of PROPERTY_FIELDS) {
      inputs[field.key].setValue(formatField(def, field.key));
      inputs[field.key].suppressClick();
    }
    inputs.id.focus();
    shown = true;
    armClick = true;
  }

  function close() {
    if (!shown) return;
    shown = false;
    index = -1;
    elementType = '';
    for (const field of PROPERTY_FIELDS) inputs[field.key].blur();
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
    const backdrop = byId(elements, 'props-backdrop');
    const panelEl = byId(elements, 'props-panel');
    const titleEl = byId(elements, 'props-title');
    const closeEl = byId(elements, 'props-close');
    const closeLabel = byId(elements, 'props-close-label');
    const typeEl = byId(elements, 'props-type');
    const imageBtn = byId(elements, 'props-image');
    const imageLabel = byId(elements, 'props-image-label');
    const textureBtn = byId(elements, 'props-texture');
    const textureLabel = byId(elements, 'props-texture-label');
    const showModel = shown && elementType === 'gltf';
    const showTile = shown && TILE_BUTTON.has(elementType);
    const showAudio = shown && AUDIO.has(elementType);
    const showImage =
      showModel || showTile || showAudio || (shown && IMAGE_BUTTON.has(elementType));
    const showTexture = showAudio || (shown && TEXTURE_BUTTON.has(elementType));
    const fileLabel = showModel
      ? 'Change model'
      : showTile
        ? 'Change tile'
        : showAudio
          ? 'Change audio'
          : 'Change image';
    const secondLabel = showAudio ? 'Play' : 'Change texture';
    const chrome = [backdrop, panelEl, titleEl, closeEl, closeLabel, typeEl];
    for (const part of chrome) {
      if (part) part.visible = shown;
    }
    if (imageBtn) imageBtn.visible = showImage;
    if (imageLabel) imageLabel.visible = showImage;
    if (textureBtn) textureBtn.visible = showTexture;
    if (textureLabel) textureLabel.visible = showTexture;

    const { panel, close: closeBox } = propertiesBox(win.width, win.height);
    let visibleSlot = 0;
    PROPERTY_FIELDS.forEach((field) => {
      const applies = shown && fieldApplies(elementType, field.key);
      const layout = fieldLayout(panel, applies ? visibleSlot++ : 0);
      const label = byId(elements, `props-label-${field.key}`);
      if (label) {
        label.visible = applies;
        if (applies) label.position = layout.label;
      }
      inputs[field.key].update(ctx, { visible: applies, box: layout.input, blocked });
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
    if (titleEl) titleEl.position = [panel.x + 16, panel.y + 12];
    if (closeEl) {
      closeEl.position = [closeBox.x, closeBox.y];
      closeEl.size = [closeBox.w, closeBox.h];
    }
    if (closeLabel) {
      closeLabel.position = [closeBox.x + closeBox.w / 2, closeBox.y + closeBox.h / 2];
    }
    if (typeEl) {
      typeEl.position = [panel.x + 24, panel.y + TITLE_H + 12];
      if (typeEl.text !== typeLabel) typeEl.setText?.(typeLabel);
    }
    const imageBox = {
      x: panel.x + 24,
      y: panel.y + panel.h - 56,
      w: 168,
      h: 32,
    };
    if (imageBtn) {
      imageBtn.visible = showImage;
      imageBtn.position = [imageBox.x, imageBox.y];
      imageBtn.size = [imageBox.w, imageBox.h];
    }
    if (imageLabel) {
      imageLabel.visible = showImage;
      imageLabel.position = [imageBox.x + imageBox.w / 2, imageBox.y + imageBox.h / 2];
      if (imageLabel.text !== fileLabel) imageLabel.setText?.(fileLabel);
    }

    const overClose = !blocked && hitBox(controls.mouse.x, controls.mouse.y, closeBox);
    const overImage = !blocked && showImage && hitBox(controls.mouse.x, controls.mouse.y, imageBox);
    if (closeEl?.fill) closeEl.fill(overClose ? CLOSE_HOVER : CLOSE_IDLE);
    const textureBox = {
      x: showImage ? imageBox.x + imageBox.w + 12 : imageBox.x,
      y: imageBox.y,
      w: imageBox.w,
      h: imageBox.h,
    };
    if (textureBtn) {
      textureBtn.visible = showTexture;
      textureBtn.position = [textureBox.x, textureBox.y];
      textureBtn.size = [textureBox.w, textureBox.h];
    }
    if (textureLabel) {
      textureLabel.visible = showTexture;
      textureLabel.position = [textureBox.x + textureBox.w / 2, textureBox.y + textureBox.h / 2];
      if (textureLabel.text !== secondLabel) textureLabel.setText?.(secondLabel);
    }
    if (imageBtn?.fill) imageBtn.fill(overImage ? IMAGE_HOVER : IMAGE_IDLE);

    const overTexture = !blocked && showTexture && hitBox(controls.mouse.x, controls.mouse.y, textureBox);
    if (textureBtn?.fill) textureBtn.fill(overTexture ? IMAGE_HOVER : IMAGE_IDLE);

    const left = controls.mouse.isDown('left');
    const click = left && !prevLeft && !armClick && !blocked;
    prevLeft = left;
    armClick = false;
    if (blocked) return;

    if (controls.keyboard.justPressed('escape') || (click && overClose)) {
      close();
      return;
    }
    if (click && overImage) {
      if (elementType === 'gltf') onChangeModel?.(index, ctx);
      else if (TILE_BUTTON.has(elementType)) onChangeTile?.(index, ctx);
      else if (AUDIO.has(elementType)) onChangeAudio?.(index, ctx);
      else onChangeImage?.(index, ctx);
    } else if (click && overTexture) {
      if (AUDIO.has(elementType)) onPlayAudio?.(index, ctx);
      else onChangeTexture?.(index, ctx);
    }
  }

  return { open, close, isOpen, update };
}
