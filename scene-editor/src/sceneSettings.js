/**
 * Scene-level engine settings edited from the Scene configuration modal.
 * Matches `engine.create` window, camera, fps, audio, and the editor's lights.
 */

/** @type {{ key: string, label: string }[]} */
export const SCENE_FIELDS = [
  { key: 'title', label: 'Title' },
  { key: 'width', label: 'Width' },
  { key: 'height', label: 'Height' },
  { key: 'resizable', label: 'Resizable' },
  { key: 'fullscreen', label: 'Fullscreen' },
  { key: 'background', label: 'Background' },
  { key: 'backgroundImage', label: 'Background image' },
  { key: 'lockPointer', label: 'Lock pointer' },
  { key: 'fps', label: 'FPS' },
  { key: 'audio', label: 'Audio' },
  { key: 'fov', label: 'FOV' },
  { key: 'near', label: 'Near' },
  { key: 'far', label: 'Far' },
  { key: 'cameraPosition', label: 'Camera position' },
  { key: 'lookAt', label: 'Look at' },
  { key: 'ambientColor', label: 'Ambient color' },
  { key: 'ambientIntensity', label: 'Ambient intensity' },
  { key: 'lightColor', label: 'Light color' },
  { key: 'lightIntensity', label: 'Light intensity' },
  { key: 'lightPosition', label: 'Light position' },
];

const MIN_WIDTH = 480;
const MIN_HEIGHT = 320;

export function defaultSceneSettings() {
  return {
    fps: 60,
    audio: true,
    window: {
      title: 'scene editor',
      width: 1280,
      height: 720,
      resizable: true,
      fullscreen: false,
      background: 0x1a1d23,
      backgroundImage: '',
      lockPointerOnClick: false,
      camera: {
        fov: 50,
        near: 0.1,
        far: 200,
        position: [6, 5, 8],
        lookAt: [0, 0, 0],
      },
    },
    lights: [
      { type: 'ambient', color: 0xffffff, intensity: 0.55 },
      { type: 'directional', color: 0xffffff, intensity: 1.1, position: [6, 10, 4] },
    ],
  };
}

/**
 * @param {object} settings
 */
export function resetSceneSettings(settings) {
  const next = defaultSceneSettings();
  settings.fps = next.fps;
  settings.audio = next.audio;
  settings.window = next.window;
  settings.lights = next.lights;
}

/**
 * Copy a saved `sceneConfiguration` onto the live settings.
 * Missing pieces stay at the editor defaults.
 * @param {object} settings
 * @param {object | null | undefined} configuration
 */
export function adoptSceneConfiguration(settings, configuration) {
  const base = defaultSceneSettings();
  const src = configuration && typeof configuration === 'object' ? configuration : {};
  const win = src.window && typeof src.window === 'object' && !Array.isArray(src.window) ? src.window : {};
  const cam = win.camera && typeof win.camera === 'object' && !Array.isArray(win.camera) ? win.camera : {};
  settings.fps = src.fps ?? base.fps;
  settings.audio = src.audio ?? base.audio;
  settings.window = {
    ...base.window,
    ...win,
    camera: {
      ...base.window.camera,
      ...cam,
    },
  };
  settings.lights = Array.isArray(src.lights) ? src.lights : base.lights;
}

/**
 * @param {number} color
 */
function formatColor(color) {
  const n = Number(color);
  const hex = (Number.isFinite(n) ? n : 0).toString(16).padStart(6, '0').slice(-6);
  return `#${hex}`;
}

/**
 * @param {unknown} value
 * @param {number[]} fallback
 */
function formatVec(value, fallback) {
  const src = Array.isArray(value) && value.length >= 3 ? value : fallback;
  return [0, 1, 2].map((i) => String(src[i] ?? 0)).join(', ');
}

/**
 * @param {object} settings
 * @param {string} key
 */
export function formatSceneField(settings, key) {
  const win = settings.window;
  const cam = win.camera;
  const ambient = settings.lights.find((light) => light.type === 'ambient') ?? settings.lights[0];
  const directional =
    settings.lights.find((light) => light.type === 'directional') ?? settings.lights[1];
  switch (key) {
    case 'title':
      return String(win.title ?? '');
    case 'width':
      return String(win.width);
    case 'height':
      return String(win.height);
    case 'resizable':
      return win.resizable ? 'true' : 'false';
    case 'fullscreen':
      return win.fullscreen ? 'true' : 'false';
    case 'background':
      return formatColor(win.background);
    case 'backgroundImage':
      return win.backgroundImage ? String(win.backgroundImage) : '';
    case 'lockPointer':
      return win.lockPointerOnClick ? 'true' : 'false';
    case 'fps':
      return String(settings.fps);
    case 'audio':
      return settings.audio ? 'true' : 'false';
    case 'fov':
      return String(cam.fov);
    case 'near':
      return String(cam.near);
    case 'far':
      return String(cam.far);
    case 'cameraPosition':
      return formatVec(cam.position, [0, 0, 5]);
    case 'lookAt':
      return formatVec(cam.lookAt, [0, 0, 0]);
    case 'ambientColor':
      return formatColor(ambient?.color ?? 0xffffff);
    case 'ambientIntensity':
      return String(ambient?.intensity ?? 1);
    case 'lightColor':
      return formatColor(directional?.color ?? 0xffffff);
    case 'lightIntensity':
      return String(directional?.intensity ?? 1);
    case 'lightPosition':
      return formatVec(directional?.position, [5, 5, 5]);
    default:
      return '';
  }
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
 * @param {string} raw
 * @returns {number|null}
 */
function parseColor(raw) {
  const text = String(raw).trim();
  const hex = text.startsWith('#')
    ? text.slice(1)
    : text.startsWith('0x') || text.startsWith('0X')
      ? text.slice(2)
      : null;
  if (hex == null || !/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  return Number.parseInt(hex, 16);
}

/**
 * @param {string} raw
 * @returns {number[]|null}
 */
function parseVec(raw) {
  const parts = String(raw)
    .split(/[,\s]+/)
    .filter((part) => part !== '');
  if (parts.length < 3) return null;
  const nums = parts.slice(0, 3).map((part) => Number(part));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  return nums;
}

/**
 * @param {string} raw
 * @returns {number|null}
 */
function parseNumber(raw) {
  const text = String(raw).trim();
  if (text === '' || text === '-' || text === '.' || text === '-.') return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

/**
 * Copy the live window size into the settings so the fields match a drag-resize.
 * @param {object} ctx
 * @param {object} settings
 */
export function captureWindowSize(ctx, settings) {
  const native = ctx.window?.native;
  const width = native?.width | 0;
  const height = native?.height | 0;
  if (width > 0) settings.window.width = width;
  if (height > 0) settings.window.height = height;
  if (typeof ctx.window?.fullscreen === 'boolean') {
    settings.window.fullscreen = ctx.window.fullscreen;
  }
}

/**
 * Write one field. Incomplete numbers are ignored.
 * @param {object} settings
 * @param {string} key
 * @param {string} raw
 * @returns {boolean} true when the stored value changed
 */
export function applySceneField(settings, key, raw) {
  const win = settings.window;
  const cam = win.camera;
  const ambient = settings.lights.find((light) => light.type === 'ambient');
  const directional = settings.lights.find((light) => light.type === 'directional');

  switch (key) {
    case 'title': {
      const title = String(raw);
      if (title === win.title) return false;
      win.title = title;
      return true;
    }
    case 'width': {
      const n = parseNumber(raw);
      if (n == null || n < MIN_WIDTH) return false;
      const width = Math.round(n);
      if (width === win.width) return false;
      win.width = width;
      return true;
    }
    case 'height': {
      const n = parseNumber(raw);
      if (n == null || n < MIN_HEIGHT) return false;
      const height = Math.round(n);
      if (height === win.height) return false;
      win.height = height;
      return true;
    }
    case 'resizable':
    case 'fullscreen':
    case 'lockPointer':
    case 'audio': {
      const value = parseBool(raw);
      if (value == null) return false;
      if (key === 'resizable') {
        if (value === win.resizable) return false;
        win.resizable = value;
      } else if (key === 'fullscreen') {
        if (value === win.fullscreen) return false;
        win.fullscreen = value;
      } else if (key === 'lockPointer') {
        if (value === win.lockPointerOnClick) return false;
        win.lockPointerOnClick = value;
      } else if (value === settings.audio) {
        return false;
      } else {
        settings.audio = value;
      }
      return true;
    }
    case 'background':
    case 'ambientColor':
    case 'lightColor': {
      const color = parseColor(raw);
      if (color == null) return false;
      if (key === 'background') {
        if (color === win.background) return false;
        win.background = color;
      } else if (key === 'ambientColor' && ambient) {
        if (color === ambient.color) return false;
        ambient.color = color;
      } else if (key === 'lightColor' && directional) {
        if (color === directional.color) return false;
        directional.color = color;
      } else {
        return false;
      }
      return true;
    }
    case 'backgroundImage': {
      const image = String(raw).trim();
      if (image === win.backgroundImage) return false;
      win.backgroundImage = image;
      return true;
    }
    case 'fps': {
      const n = parseNumber(raw);
      if (n == null || n <= 0 || n > 240) return false;
      if (n === settings.fps) return false;
      settings.fps = n;
      return true;
    }
    case 'fov': {
      const n = parseNumber(raw);
      if (n == null || n <= 1 || n >= 180) return false;
      if (n === cam.fov) return false;
      cam.fov = n;
      return true;
    }
    case 'near': {
      const n = parseNumber(raw);
      if (n == null || n <= 0 || n >= cam.far) return false;
      if (n === cam.near) return false;
      cam.near = n;
      return true;
    }
    case 'far': {
      const n = parseNumber(raw);
      if (n == null || n <= cam.near) return false;
      if (n === cam.far) return false;
      cam.far = n;
      return true;
    }
    case 'cameraPosition':
    case 'lookAt': {
      const vec = parseVec(raw);
      if (!vec) return false;
      const dest = key === 'cameraPosition' ? cam.position : cam.lookAt;
      if (dest[0] === vec[0] && dest[1] === vec[1] && dest[2] === vec[2]) return false;
      dest[0] = vec[0];
      dest[1] = vec[1];
      dest[2] = vec[2];
      return true;
    }
    case 'ambientIntensity':
    case 'lightIntensity': {
      const n = parseNumber(raw);
      if (n == null || n < 0) return false;
      const light = key === 'ambientIntensity' ? ambient : directional;
      if (!light || light.intensity === n) return false;
      light.intensity = n;
      return true;
    }
    case 'lightPosition': {
      const vec = parseVec(raw);
      if (!vec || !directional) return false;
      const dest = directional.position;
      if (dest[0] === vec[0] && dest[1] === vec[1] && dest[2] === vec[2]) return false;
      dest[0] = vec[0];
      dest[1] = vec[1];
      dest[2] = vec[2];
      return true;
    }
    default:
      return false;
  }
}

/**
 * Push the stored settings onto the running editor window.
 * Width and height are only written once they are large enough to keep the editor usable.
 * Audio is stored for the scene and is not toggled on the already-open device.
 * @param {object} ctx
 * @param {object} settings
 * @param {string} [key]
 */
export function applyLiveSettings(ctx, settings, key) {
  const native = ctx.window?.native;
  const win = settings.window;
  const touch = (name) => key == null || key === name;

  if (touch('title') && native?.setTitle) native.setTitle(win.title || 'scene editor');
  if (touch('resizable') && native?.setResizable) native.setResizable(!!win.resizable);
  if (touch('fullscreen') && typeof ctx.window?.setFullscreen === 'function') {
    ctx.window.setFullscreen(!!win.fullscreen);
  }
  if ((touch('width') || touch('height')) && !win.fullscreen && native?.setSize) {
    if (win.width >= MIN_WIDTH && win.height >= MIN_HEIGHT) {
      if (native.width !== win.width || native.height !== win.height) {
        native.setSize(win.width, win.height);
      }
    }
  }
  if (touch('background') && ctx.renderer?.setClearColor) {
    ctx.renderer.setClearColor(win.background, 1);
  }
  if (touch('fps') && typeof ctx.window?.setFps === 'function') ctx.window.setFps(settings.fps);

  const cam = ctx.camera;
  if (cam && (touch('fov') || touch('near') || touch('far') || touch('cameraPosition') || touch('lookAt') || key == null)) {
    if (touch('fov') || key == null) cam.fov = win.camera.fov;
    if (touch('near') || key == null) cam.near = win.camera.near;
    if (touch('far') || key == null) cam.far = win.camera.far;
    if (touch('fov') || touch('near') || touch('far') || key == null) cam.updateProjectionMatrix?.();
    if (touch('cameraPosition') || touch('lookAt') || key == null) {
      const [x, y, z] = win.camera.position;
      cam.position.set(x, y, z);
      const [lx, ly, lz] = win.camera.lookAt;
      cam.lookAt(lx, ly, lz);
    }
  }

  const lights = ctx.scene?.children ?? [];
  const ambient = lights.find((light) => light.isAmbientLight);
  const directional = lights.find((light) => light.isDirectionalLight);
  const ambientDef = settings.lights.find((light) => light.type === 'ambient');
  const directionalDef = settings.lights.find((light) => light.type === 'directional');
  if (ambient && ambientDef && (touch('ambientColor') || touch('ambientIntensity') || key == null)) {
    if (touch('ambientColor') || key == null) ambient.color?.set?.(ambientDef.color);
    if (touch('ambientIntensity') || key == null) ambient.intensity = ambientDef.intensity;
  }
  if (directional && directionalDef && (touch('lightColor') || touch('lightIntensity') || touch('lightPosition') || key == null)) {
    if (touch('lightColor') || key == null) directional.color?.set?.(directionalDef.color);
    if (touch('lightIntensity') || key == null) directional.intensity = directionalDef.intensity;
    if (touch('lightPosition') || key == null) {
      directional.position?.set?.(
        directionalDef.position[0],
        directionalDef.position[1],
        directionalDef.position[2],
      );
    }
  }
}
