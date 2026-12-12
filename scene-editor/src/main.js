/**
 * Scene editor. Menu bar on top of threejs-node-engine.
 *
 * `state` is the scene being edited: engine element definitions.
 * `state.actions` is the mouse-edit undo queue. It is not written to the scene file.
 * File → Create New clears it. File → Open replaces it from a JavaScript scene module.
 * File → Save writes a JavaScript module and remembers that path.
 *
 * Run: npm start   (from this directory)
 *      npm run editor   (from the engine repo)
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { engine } from 'threejs-node-engine';
import {
  ensureConfig,
  getDialogDirectory,
  getProjectSettings,
  rememberPath,
  setProjectSetting,
} from './config.js';
import { createMenuBar, menuElementDefs } from './menu.js';
import {
  ensureProjectFiles,
  loadSceneElements,
  loadTileText,
  openAnyFileDialog,
  openAudioDialog,
  openImageDialog,
  openModelDialog,
  openSceneDialog,
  openTextDialog,
  saveSceneDialog,
  writeSceneFile,
} from './sceneFile.js';
import { createShell, editorLayout, shellElementDefs } from './shell.js';
import { createModal, modalElementDefs } from './modal.js';
import { createSceneConfigModal, sceneConfigElementDefs } from './sceneConfigModal.js';
import {
  createProjectSettingsModal,
  projectSettingsElementDefs,
} from './projectSettingsModal.js';
import { alertElementDefs, createAlertModal } from './alertModal.js';
import {
  adoptSceneConfiguration,
  applyLiveSettings,
  applySceneField,
  defaultSceneSettings,
  resetSceneSettings,
} from './sceneSettings.js';
import {
  applyElementField,
  createPropertiesModal,
  propertiesElementDefs,
} from './propertiesModal.js';
import { createCameraOrbit } from './cameraOrbit.js';
import { createSelection, selectionElementDefs } from './selection.js';
import { ELEMENT_LIST, defaultElement } from './elements.js';

/** @type {object[] & { actions?: object[], redo?: object[] }} Engine element defs for the scene being edited. */
let state = [];
state.actions = [];
state.redo = [];

/**
 * Replace the element list and drop undo and redo.
 * @param {object[]} elements
 */
function setState(elements) {
  state = elements;
  state.actions = [];
  state.redo = [];
}
/** JavaScript file this scene was opened from or saved to. Later Saves reuse it. */
let scenePath = null;

ensureConfig();

/** Runtime objects spawned from `state` (1-to-1 by index, null while loading/failed). */
/** @type {(object | null)[]} */
let sceneEntries = [];

/** Index into `state` of the currently selected element, or `-1`. */
let selectedIndex = -1;

/** Bumped on New/Open so an in-flight load cannot overwrite a newer scene. */
let generation = 0;

const FILE_LABELS = {
  save: 'Save',
  'save-as': 'Save As',
};

/**
 * @param {object} entry
 * @param {object} ctx
 */
function detachEntry(entry, ctx) {
  const root = entry?.root;
  if (root?.parent) root.parent.remove(root);
  disposeObject(root);
  entry.dispose?.();
  if (entry?.mount === 'background' && ctx.scene) {
    ctx.scene.background = null;
  }
  const index = ctx.elements.indexOf(entry);
  if (index >= 0) ctx.elements.splice(index, 1);
}

/**
 * @param {import('three').Object3D | undefined} object
 */
function disposeObject(object) {
  object?.traverse?.((node) => {
    node.geometry?.dispose?.();
    const material = node.material;
    if (Array.isArray(material)) material.forEach(disposeMaterial);
    else disposeMaterial(material);
  });
}

/**
 * @param {object | undefined} material
 */
function disposeMaterial(material) {
  if (!material) return;
  for (const value of Object.values(material)) {
    if (value && value.isTexture) value.dispose?.();
  }
  material.dispose?.();
}

/**
 * @param {object} ctx
 */
function clearScene(ctx) {
  for (const entry of sceneEntries) {
    if (entry) detachEntry(entry, ctx);
  }
  sceneEntries = [];
}

/**
 * Rebuild the world from `state`.
 * @param {object} ctx
 * @param {number} gen
 */
async function applyState(ctx, gen) {
  if (gen !== generation) return;
  clearScene(ctx);
  sceneEntries = new Array(state.length).fill(null);
  for (let i = 0; i < state.length; i++) {
    if (gen !== generation) return;
    const def = state[i];
    try {
      const entry = await ctx.addElement(structuredClone(def));
      if (gen !== generation) {
        detachEntry(entry, ctx);
        return;
      }
      sceneEntries[i] = entry;
    } catch (error) {
      const type = def && typeof def === 'object' ? def.type : '';
      console.error(
        `[scene-editor] Could not add element${type ? ` (${type})` : ''}:`,
        error,
      );
    }
  }
}

/**
 * @param {object} ctx
 * @param {string} title
 */
function setTitle(ctx, title) {
  ctx.window.native.setTitle(title);
}

/**
 * Spawn one definition and keep it in `state`. A newer New/Open drops it.
 * @param {object} ctx
 * @param {object} def
 * @param {number} gen
 */
async function appendElement(ctx, def, gen) {
  try {
    const entry = await ctx.addElement(structuredClone(def));
    if (gen !== generation) {
      detachEntry(entry, ctx);
      return;
    }
    const index = state.indexOf(def);
    if (index < 0) {
      detachEntry(entry, ctx);
      return;
    }
    sceneEntries[index] = entry;
    console.log(`[scene-editor] Added ${def.type} (${state.length})`);
  } catch (error) {
    if (gen === generation) {
      const index = state.indexOf(def);
      if (index >= 0) {
        state.splice(index, 1);
        sceneEntries.splice(index, 1);
        if (selectedIndex === index) selectedIndex = -1;
        else if (selectedIndex > index) selectedIndex -= 1;
      }
    }
    console.error(`[scene-editor] Could not add element (${def.type}):`, error);
  }
}

/**
 * @param {number} index
 */
function selectElement(index) {
  selectedIndex = index >= 0 && index < state.length ? index : -1;
}

const modal = createModal({
  buttons: ELEMENT_LIST,
  onSelect(type, ctx) {
    const gen = generation;
    const def = defaultElement(type, state.length);
    state.push(def);
    sceneEntries.push(null);
    modal.close();
    return appendElement(ctx, def, gen);
  },
});

const sceneSettings = defaultSceneSettings();
/** Background spawned from window.backgroundImage, separate from scene elements. */
let configBackground = null;
let configBackgroundGen = 0;

/**
 * @param {object} ctx
 */
async function applyConfigBackground(ctx) {
  const image = String(sceneSettings.window.backgroundImage ?? '').trim();
  const gen = ++configBackgroundGen;
  if (configBackground) {
    detachEntry(configBackground, ctx);
    configBackground = null;
  }
  if (!/\.(png|jpe?g|webp|gif)$/i.test(image)) return;
  try {
    const entry = await ctx.addElement({
      type: 'background',
      image,
      imageFill: 'cover',
    });
    if (gen !== configBackgroundGen) {
      detachEntry(entry, ctx);
      return;
    }
    configBackground = entry;
  } catch (error) {
    console.error('[scene-editor] Background image failed:', error);
  }
}

const sceneConfig = createSceneConfigModal({
  getSettings: () => sceneSettings,
  onField(key, raw, ctx) {
    if (!applySceneField(sceneSettings, key, raw)) return;
    applyLiveSettings(ctx, sceneSettings, key);
    if (key === 'backgroundImage') applyConfigBackground(ctx);
  },
});

function openPackageJson() {
  const dir = scenePath ? path.dirname(scenePath) : getDialogDirectory();
  if (!dir) {
    console.warn('[scene-editor] Save or open a scene first to edit package.json');
    return;
  }
  if (scenePath) ensureProjectFiles(scenePath);
  const pkgPath = path.join(dir, 'package.json');
  if (!existsSync(pkgPath)) {
    console.warn(`[scene-editor] No package.json found in ${dir}`);
    return;
  }
  const editorCmd = getProjectSettings().codeEditor.trim();
  const opener =
    editorCmd ||
    (process.platform === 'darwin'
      ? 'open'
      : process.platform === 'win32'
        ? 'start ""'
        : 'xdg-open');
  try {
    const quoted = `"${pkgPath.replace(/"/g, '\\"')}"`;
    const child = spawn(`${opener} ${quoted}`, {
      shell: true,
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
  } catch (error) {
    console.error('[scene-editor] Could not open package.json:', error);
  }
}

const alertModal = createAlertModal();

const projectSettings = createProjectSettingsModal({
  getSettings: getProjectSettings,
  onField(key, value) {
    setProjectSetting(key, value);
  },
  onEditPackageJson: openPackageJson,
  onBrowseFile() {
    try {
      return openAnyFileDialog();
    } catch (error) {
      console.error('[scene-editor] File dialog failed:', error);
      return null;
    }
  },
  onInfo(field) {
    alertModal.open({ title: field.label, message: field.info });
  },
});

function addElement() {
  sceneConfig.close();
  projectSettings.close();
  modal.open('Add element');
}

/**
 * Replace the live object at `index` with a fresh spawn of its definition.
 * @param {object} ctx
 * @param {number} index
 */
async function respawnElement(ctx, index) {
  const def = state[index];
  if (!def) return;
  const previous = sceneEntries[index];
  if (previous) detachEntry(previous, ctx);
  sceneEntries[index] = null;
  try {
    const entry = await ctx.addElement(structuredClone(def));
    if (state[index] !== def) {
      detachEntry(entry, ctx);
      return;
    }
    sceneEntries[index] = entry;
  } catch (error) {
    console.error(`[scene-editor] Could not update element (${def.type}):`, error);
  }
}

/** @type {Map<number, Promise<void>>} */
const respawnTail = new Map();

/**
 * Rebuild one element after the previous rebuild of that index finishes.
 * @param {object} ctx
 * @param {number} index
 */
function queueRespawn(ctx, index) {
  const def = state[index];
  const prev = respawnTail.get(index) ?? Promise.resolve();
  const job = prev.catch(() => {}).then(() => {
    if (state[index] !== def) return;
    return respawnElement(ctx, index);
  });
  respawnTail.set(index, job);
  return job;
}

const properties = createPropertiesModal({
  onField(index, key, raw, ctx) {
    const def = state[index];
    if (!def) return;
    const result = applyElementField(def, sceneEntries[index], key, raw);
    if (result?.respawn) return queueRespawn(ctx, index);
  },
  onChangeImage(index, ctx) {
    const def = state[index];
    if (!def || (def.type !== '2dimagesprite' && def.type !== 'heightmap')) return;
    let file;
    try {
      file = openImageDialog();
    } catch (error) {
      console.error('[scene-editor] Image dialog failed:', error);
      return;
    }
    if (!file) return;
    def.image = file;
    if (def.type === '2dimagesprite') delete def.crop;
    console.log(`[scene-editor] Image → ${file}`);
    return respawnElement(ctx, index);
  },
  onChangeModel(index, ctx) {
    const def = state[index];
    if (!def || def.type !== 'gltf') return;
    let file;
    try {
      file = openModelDialog();
    } catch (error) {
      console.error('[scene-editor] Model dialog failed:', error);
      return;
    }
    if (!file) return;
    def.model = file;
    delete def.path;
    delete def.src;
    delete def.file;
    console.log(`[scene-editor] Model → ${file}`);
    return respawnElement(ctx, index);
  },
  async onChangeTile(index, ctx) {
    const def = state[index];
    if (!def || (def.type !== '3dtile' && def.type !== 'tile3d' && def.type !== 'tilemap')) return;
    let file;
    try {
      file = openTextDialog();
    } catch (error) {
      console.error('[scene-editor] Tile dialog failed:', error);
      return;
    }
    if (!file) return;
    let tile;
    try {
      tile = await loadTileText(file);
    } catch (error) {
      console.error('[scene-editor] Could not read tile file:', error);
      return;
    }
    def.width = tile.width;
    def.height = tile.height;
    def.rotations = tile.rotations;
    console.log(`[scene-editor] Tile ${tile.width}×${tile.height} ← ${file}`);
    return respawnElement(ctx, index);
  },
  onChangeTexture(index, ctx) {
    const def = state[index];
    const terrain =
      def &&
      (def.type === 'heightmap' ||
        def.type === '3dtile' ||
        def.type === 'tile3d' ||
        def.type === 'tilemap');
    const surfaced = def && (def.type === 'geometry' || def.type === 'text' || def.type === '3dtext');
    if (!terrain && !surfaced) return;
    let file;
    try {
      file = openImageDialog();
    } catch (error) {
      console.error('[scene-editor] Texture dialog failed:', error);
      return;
    }
    if (!file) return;
    const previous = def.texture && typeof def.texture === 'object' ? def.texture : {};
    def.texture = {
      ...previous,
      image: file,
      imageFill: previous.imageFill ?? (terrain ? 'tile' : 'stretch'),
    };
    console.log(`[scene-editor] Texture → ${file}`);
    return respawnElement(ctx, index);
  },
  onChangeAudio(index, ctx) {
    const def = state[index];
    if (
      !def ||
      (def.type !== 'sfx' &&
        def.type !== 'sound' &&
        def.type !== 'soundeffect' &&
        def.type !== 'music' &&
        def.type !== 'soundtrack')
    ) {
      return;
    }
    let file;
    try {
      file = openAudioDialog();
    } catch (error) {
      console.error('[scene-editor] Audio dialog failed:', error);
      return;
    }
    if (!file) return;
    def.file = file;
    delete def.audio;
    delete def.src;
    delete def.path;
    console.log(`[scene-editor] Audio → ${file}`);
    properties.open(index, def);
    return respawnElement(ctx, index);
  },
  onPlayAudio(index) {
    const entry = sceneEntries[index];
    if (typeof entry?.play === 'function') {
      void entry.play();
    }
  },
});

/**
 * @param {number} index
 */
function editElement(index) {
  const def = state[index];
  if (!def) return;
  selectElement(index);
  sceneConfig.close();
  projectSettings.close();
  properties.open(index, def);
}

/**
 * Drop one scene element and its live object.
 * @param {number} index
 * @param {object} ctx
 */
function removeElement(index, ctx) {
  if (index < 0 || index >= state.length) return;
  const entry = sceneEntries[index];
  if (entry) detachEntry(entry, ctx);
  state.splice(index, 1);
  sceneEntries.splice(index, 1);
  if (selectedIndex === index) selectedIndex = -1;
  else if (selectedIndex > index) selectedIndex -= 1;
  properties.close();
  console.log(`[scene-editor] Removed element (${state.length})`);
}

/**
 * Generate a unique `id` for a duplicated element when the source has one.
 * @param {unknown} id
 * @param {object[]} elements
 * @returns {string | null}
 */
function uniqueCopyId(id, elements) {
  const raw = id != null ? String(id).trim() : '';
  if (!raw) return null;
  const used = new Set(elements.map((el) => el?.id).filter((v) => v != null).map(String));
  const base = `${raw}-copy`;
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/**
 * Duplicate one scene element and spawn its live object.
 * @param {number} index
 * @param {object} ctx
 */
function duplicateElement(index, ctx) {
  const source = state[index];
  if (!source) return;
  const gen = generation;
  const copy = structuredClone(source);
  const nextId = uniqueCopyId(source.id, state);
  if (nextId) copy.id = nextId;
  state.push(copy);
  sceneEntries.push(null);
  selectElement(state.length - 1);
  return appendElement(ctx, copy, gen);
}

const shell = createShell({
  onAdd: addElement,
  getElements: () => state,
  getSelectedIndex: () => selectedIndex,
  onSelect: selectElement,
  onEdit: editElement,
  onCopy: duplicateElement,
  onRemove: removeElement,
});

const selection = createSelection({
  getElements: () => state,
  getEntries: () => sceneEntries,
  getSelectedIndex: () => selectedIndex,
  onSelect: selectElement,
});

/**
 * Write `state` to the remembered JavaScript file.
 * `ask` always opens the save dialog and, if a file is chosen, replaces the remembered path.
 * Cancelling the dialog leaves the current path unchanged.
 * @param {object} ctx
 * @param {boolean} [ask]
 */
function saveDocument(ctx, ask = false) {
  let file = ask ? null : scenePath;
  if (!file) {
    try {
      file = saveSceneDialog(scenePath || 'scene.js');
    } catch (error) {
      console.error('[scene-editor] Save dialog failed:', error);
      return;
    }
    if (!file) return;
  }
  try {
    file = writeSceneFile(file, state, sceneSettings);
  } catch (error) {
    console.error('[scene-editor] Could not save scene:', error);
    return;
  }
  scenePath = file;
  rememberPath(file);
  setTitle(ctx, `scene editor — ${path.basename(file)}`);
  console.log(`[scene-editor] Saved ${file} (${state.length} element(s))`);
}

const menu = createMenuBar({
  onCommand(id, ctx) {
    if (id === 'exit') {
      ctx.window.native.destroy();
      return;
    }

    if (id === 'new') {
      generation += 1;
      setState([]);
      scenePath = null;
      selectedIndex = -1;
      properties.close();
      sceneConfig.close();
      projectSettings.close();
      resetSceneSettings(sceneSettings);
      applyLiveSettings(ctx, sceneSettings);
      applyConfigBackground(ctx);
      clearScene(ctx);
      setTitle(ctx, 'scene editor');
      console.log('[scene-editor] File → Create New');
      return;
    }

    if (id === 'save') {
      saveDocument(ctx);
      return;
    }

    if (id === 'save-as') {
      saveDocument(ctx, true);
      return;
    }

    if (id === 'scene-config') {
      modal.close();
      properties.close();
      projectSettings.close();
      sceneConfig.open(ctx);
      return;
    }

    if (id === 'project-settings') {
      modal.close();
      properties.close();
      sceneConfig.close();
      projectSettings.open();
      return;
    }

    if (id === 'open') {
      let file;
      try {
        file = openSceneDialog();
      } catch (error) {
        console.error('[scene-editor] Open dialog failed:', error);
        return;
      }
      if (!file) return;

      const gen = ++generation;
      properties.close();
      sceneConfig.close();
      projectSettings.close();
      loadSceneElements(file)
        .then(({ elements, configuration }) => {
          if (gen !== generation) return;
          setState(elements);
          if (configuration) {
            adoptSceneConfiguration(sceneSettings, configuration);
            applyLiveSettings(ctx, sceneSettings);
            applyConfigBackground(ctx);
          }
          scenePath = file;
          rememberPath(file);
          selectedIndex = -1;
          setTitle(ctx, `scene editor — ${path.basename(file)}`);
          console.log(`[scene-editor] Open ${file} (${state.length} element(s))`);
          return applyState(ctx, gen);
        })
        .catch((error) => {
          console.error(`[scene-editor] Could not open ${file}:`, error);
        });
      return;
    }

    const label = FILE_LABELS[id] ?? id;
    console.log(`[scene-editor] File → ${label}`);
  },
});

let pointerHooked = false;
const cameraOrbit = createCameraOrbit({ getSettings: () => sceneSettings });

await engine.create({
  fps: sceneSettings.fps,
  audio: sceneSettings.audio,

  window: {
    title: sceneSettings.window.title,
    width: sceneSettings.window.width,
    height: sceneSettings.window.height,
    resizable: sceneSettings.window.resizable,
    fullscreen: sceneSettings.window.fullscreen,
    background: sceneSettings.window.background,
    lockPointerOnClick: false,

    camera: sceneSettings.window.camera,

    gameloop(ctx) {
      if (!pointerHooked) {
        pointerHooked = true;
        ctx.window.native.on('mouseButtonDown', () => {
          if (!sceneSettings.window.lockPointerOnClick) return;
          if (
            modal.isOpen() ||
            properties.isOpen() ||
            sceneConfig.isOpen() ||
            projectSettings.isOpen() ||
            alertModal.isOpen()
          ) {
            return;
          }
          if (!ctx.controls.mouse.locked) ctx.controls.mouse.lock();
        });
      }
      const pointer =
        !modal.isOpen() &&
        !properties.isOpen() &&
        !sceneConfig.isOpen() &&
        !projectSettings.isOpen() &&
        !alertModal.isOpen();
      const menuState = menu.update(ctx, { pointer });
      cameraOrbit.update(ctx, {
        pointer,
        preview: editorLayout(ctx.window.width, ctx.window.height).preview,
      });
      const clickBlocked = !!menuState?.consumedClick;
      shell.update(ctx, { pointer, clickBlocked });
      selection.update(ctx, {
        pointer,
        clickBlocked,
        escBlocked: !!menuState?.consumedEsc,
        previewBox: editorLayout(ctx.window.width, ctx.window.height).preview,
      });
      modal.update(ctx);
      properties.update(ctx);
      sceneConfig.update(ctx);
      projectSettings.update(ctx, { blocked: alertModal.isOpen() });
      alertModal.update(ctx);
    },
  },

  lights: sceneSettings.lights,

  elements: [
    ...menuElementDefs(1280),
    ...shellElementDefs(1280, 720),
    ...selectionElementDefs(1280, 720),
    ...modalElementDefs(1280, 720, ELEMENT_LIST),
    ...propertiesElementDefs(),
    ...sceneConfigElementDefs(),
    ...projectSettingsElementDefs(),
    ...alertElementDefs(),
  ],
});
