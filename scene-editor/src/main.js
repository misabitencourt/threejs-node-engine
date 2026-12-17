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
import { createRequire } from 'node:module';
import path from 'node:path';
import { engine } from 'threejs-node-engine';
import {
  adoptProjectSettings,
  ensureConfig,
  getDialogDirectory,
  getProjectSettings,
  rememberPath,
  setProjectSetting,
} from './config.js';
import { createMenuBar, menuElementDefs } from './menu.js';
import {
  ensureProjectFiles,
  importAssetFile,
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
import { createLoadingModal, loadingElementDefs } from './loadingModal.js';
import { aiPromptElementDefs, createAiPromptModal } from './aiPromptModal.js';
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

const require = createRequire(import.meta.url);
const editorPkg = require('../package.json');
const enginePkg = require('threejs-node-engine/package.json');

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

function resolveEditorPath(value) {
  if (!scenePath || typeof value !== 'string' || !value || path.isAbsolute(value)) return value;
  const candidate = path.resolve(path.dirname(scenePath), value);
  return existsSync(candidate) ? candidate : value;
}

function resolveDefForEditor(def) {
  const cloned = structuredClone(def);
  if (!cloned || typeof cloned !== 'object' || !scenePath) return cloned;
  if (typeof cloned.image === 'string') cloned.image = resolveEditorPath(cloned.image);
  if (typeof cloned.model === 'string') cloned.model = resolveEditorPath(cloned.model);
  if (typeof cloned.file === 'string') cloned.file = resolveEditorPath(cloned.file);
  if (
    cloned.texture &&
    typeof cloned.texture === 'object' &&
    typeof cloned.texture.image === 'string'
  ) {
    cloned.texture = { ...cloned.texture, image: resolveEditorPath(cloned.texture.image) };
  }
  return cloned;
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
      const entry = await ctx.addElement(resolveDefForEditor(def));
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
    const entry = await ctx.addElement(resolveDefForEditor(def));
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

/**
 * Open a project file using the configured `codeEditor` (or OS default opener).
 * @param {string} filename
 */
function openProjectFileInEditor(filename) {
  const dir = scenePath ? path.dirname(scenePath) : getDialogDirectory();
  if (!dir) {
    console.warn(`[scene-editor] Save or open a scene first to open ${filename}`);
    return;
  }
  if (scenePath) ensureProjectFiles(scenePath);
  const targetPath = path.join(dir, filename);
  if (!existsSync(targetPath)) {
    console.warn(`[scene-editor] No ${filename} found in ${dir}`);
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
    const quoted = `"${targetPath.replace(/"/g, '\\"')}"`;
    const child = spawn(`${opener} ${quoted}`, {
      shell: true,
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
  } catch (error) {
    console.error(`[scene-editor] Could not open ${filename}:`, error);
  }
}

function openPackageJson() {
  openProjectFileInEditor('package.json');
}

function openMainJs() {
  openProjectFileInEditor('main.js');
}

const alertModal = createAlertModal();
const loadingModal = createLoadingModal();

/**
 * Quote a prompt string for shell execution.
 * @param {string} value
 */
function shellQuote(value) {
  if (process.platform === 'win32') {
    return `"${String(value).replace(/"/g, '\\"')}"`;
  }
  return `'${String(value).replace(/'/g, "'\\''")}'`;
}

/**
 * Build the full AI prompt with fixed instructions protecting the scene module and its exports.
 * @param {string} sceneFilePath
 * @param {string} userPrompt
 */
function buildAiPrompt(sceneFilePath, userPrompt) {
  const sceneName = path.basename(sceneFilePath);
  return [
    `IMPORTANT: Do not rename or move the "${sceneName}" module, and keep its exports ("scene", "sceneConfiguration", "editorSettings") intact so the scene editor does not break.`,
    '',
    String(userPrompt ?? '').trim(),
  ].join('\n');
}

/**
 * Load a scene module from disk, apply its settings and elements, and remember its path.
 * @param {object} ctx
 * @param {string} file
 */
function openSceneFromPath(ctx, file) {
  const gen = ++generation;
  properties.close();
  sceneConfig.close();
  projectSettings.close();
  aiPrompt.close();
  return loadSceneElements(file)
    .then(({ elements, configuration, editorSettings }) => {
      if (gen !== generation) return;
      setState(elements);
      if (configuration) {
        adoptSceneConfiguration(sceneSettings, configuration);
        applyLiveSettings(ctx, sceneSettings);
        applyConfigBackground(ctx);
      }
      if (editorSettings) adoptProjectSettings(editorSettings);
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
}

function runAiPrompt(promptText, ctx) {
  if (loadingModal.isOpen()) return;
  const aiCli = getProjectSettings().aiCli.trim();
  if (!aiCli) {
    aiPrompt.close();
    alertModal.open({
      title: 'AI CLI not configured',
      message: 'Configure the AI CLI command in Edit -> Project settings first.',
    });
    return;
  }
  const trimmed = String(promptText ?? '').trim();
  if (!trimmed) {
    aiPrompt.close();
    alertModal.open({
      title: 'Empty prompt',
      message: 'Enter an AI prompt before running.',
    });
    return;
  }
  if (!scenePath) {
    aiPrompt.close();
    alertModal.open({
      title: 'Save scene first',
      message: 'Save or open a scene before running an AI prompt.',
    });
    return;
  }

  const targetScene = scenePath;
  try {
    writeSceneFile(targetScene, state, sceneSettings, getProjectSettings());
  } catch (error) {
    aiPrompt.close();
    alertModal.open({
      title: 'Save failed',
      message: error?.message || 'Could not save scene before running AI prompt.',
    });
    return;
  }

  const dir = path.dirname(targetScene);
  const fullPrompt = buildAiPrompt(targetScene, trimmed);
  aiPrompt.close();
  loadingModal.open({
    title: 'Running AI prompt',
    message: 'Executing AI CLI, please wait...',
  });

  let output = '';
  let settled = false;
  const finishError = (message) => {
    if (settled) return;
    settled = true;
    loadingModal.close();
    alertModal.open({ title: 'AI prompt failed', message });
  };

  try {
    const child = spawn(`${aiCli} ${shellQuote(fullPrompt)}`, {
      cwd: dir,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout?.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.stderr?.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.on('error', (error) => {
      finishError(error?.message || 'Failed to start AI CLI command.');
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      loadingModal.close();
      if (code !== 0) {
        const lines = output
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        const detail = lines.slice(-3).join(' ') || `AI CLI exited with code ${code}`;
        alertModal.open({ title: 'AI prompt failed', message: detail });
        return;
      }
      void openSceneFromPath(ctx, targetScene).then(() => {
        try {
          writeSceneFile(targetScene, state, sceneSettings, getProjectSettings());
        } catch (error) {
          console.error('[scene-editor] Could not save scene after AI prompt:', error);
        }
      });
    });
  } catch (error) {
    finishError(error?.message || 'Failed to start AI CLI command.');
  }
}

const aiPrompt = createAiPromptModal({
  onRun: runAiPrompt,
});

function launchMainProcess(dir, mainPath) {
  try {
    const child = spawn(process.execPath, [mainPath], {
      cwd: dir,
      detached: true,
      stdio: 'inherit',
    });
    child.on('error', (error) => {
      console.error('[scene-editor] Could not run main.js:', error);
    });
    child.unref();
    console.log(`[scene-editor] Running ${mainPath}`);
  } catch (error) {
    console.error('[scene-editor] Could not run main.js:', error);
  }
}

function runMainJs() {
  if (loadingModal.isOpen()) return;
  const dir = scenePath ? path.dirname(scenePath) : getDialogDirectory();
  if (!dir) {
    console.warn('[scene-editor] Save or open a scene first to run main.js');
    return;
  }
  if (scenePath) ensureProjectFiles(scenePath);
  const mainPath = path.join(dir, 'main.js');
  if (!existsSync(mainPath)) {
    console.warn(`[scene-editor] No main.js found in ${dir}`);
    return;
  }
  if (existsSync(path.join(dir, 'node_modules'))) {
    launchMainProcess(dir, mainPath);
    return;
  }

  loadingModal.open({
    title: 'Installing dependencies',
    message: 'Running npm install, please wait...',
  });

  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  let output = '';
  let settled = false;
  const finishError = (message) => {
    if (settled) return;
    settled = true;
    loadingModal.close();
    alertModal.open({ title: 'npm install failed', message });
  };

  try {
    const installer = spawn(npmCmd, ['install'], {
      cwd: dir,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    });
    installer.stdout?.on('data', (chunk) => {
      output += chunk.toString();
    });
    installer.stderr?.on('data', (chunk) => {
      output += chunk.toString();
    });
    installer.on('error', (error) => {
      finishError(error?.message || 'Failed to start npm install.');
    });
    installer.on('close', (code) => {
      if (settled) return;
      settled = true;
      loadingModal.close();
      if (code === 0) {
        launchMainProcess(dir, mainPath);
        return;
      }
      const lines = output
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      const detail = lines.slice(-3).join(' ') || `npm install exited with code ${code}`;
      alertModal.open({ title: 'npm install failed', message: detail });
    });
  } catch (error) {
    finishError(error?.message || 'Failed to start npm install.');
  }
}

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
  aiPrompt.close();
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
    const entry = await ctx.addElement(resolveDefForEditor(def));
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

function pickAndImportAsset(openDialog) {
  if (!scenePath) {
    alertModal.open({
      title: 'Save scene first',
      message: 'Please save the scene file before selecting an asset.',
    });
    return null;
  }
  let file;
  try {
    file = openDialog();
  } catch (error) {
    console.error('[scene-editor] Asset dialog failed:', error);
    return null;
  }
  if (!file) return null;
  try {
    return importAssetFile(scenePath, file);
  } catch (error) {
    console.error('[scene-editor] Could not copy asset:', error);
    alertModal.open({
      title: 'Asset copy failed',
      message: error?.message || 'Could not copy asset into ./assets.',
    });
    return null;
  }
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
    const isSprite =
      def &&
      (def.type === '2dimagesprite' ||
        def.type === 'imageSprite2d' ||
        def.type === 'imagesprite2d' ||
        def.type === '3dimagesprite' ||
        def.type === 'imagesprite' ||
        def.type === 'imageSprite');
    if (!def || (!isSprite && def.type !== 'heightmap')) return;
    const file = pickAndImportAsset(openImageDialog);
    if (!file) return;
    def.image = file;
    if (isSprite) delete def.crop;
    console.log(`[scene-editor] Image → ${file}`);
    if (isSprite) properties.open(index, def);
    return respawnElement(ctx, index);
  },
  onChangeModel(index, ctx) {
    const def = state[index];
    if (!def || def.type !== 'gltf') return;
    const file = pickAndImportAsset(openModelDialog);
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
    const file = pickAndImportAsset(openImageDialog);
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
    const file = pickAndImportAsset(openAudioDialog);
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
  aiPrompt.close();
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

function openAiPrompt() {
  modal.close();
  properties.close();
  sceneConfig.close();
  projectSettings.close();
  aiPrompt.open();
}

const shell = createShell({
  onAdd: addElement,
  onPlay: runMainJs,
  onAi: openAiPrompt,
  onOpenMain: openMainJs,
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
    file = writeSceneFile(file, state, sceneSettings, getProjectSettings());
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
      aiPrompt.close();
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
      aiPrompt.close();
      sceneConfig.open(ctx);
      return;
    }

    if (id === 'project-settings') {
      modal.close();
      properties.close();
      sceneConfig.close();
      aiPrompt.close();
      projectSettings.open();
      return;
    }

    if (id === 'version') {
      modal.close();
      properties.close();
      sceneConfig.close();
      projectSettings.close();
      aiPrompt.close();
      alertModal.open({
        title: 'About this version',
        message: [
          `Scene Editor v${editorPkg.version}`,
          `Engine: ${enginePkg.name} v${enginePkg.version}`,
          `Node.js ${process.version}`,
        ].join('\n'),
      });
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

      openSceneFromPath(ctx, file);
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
            aiPrompt.isOpen() ||
            alertModal.isOpen() ||
            loadingModal.isOpen()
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
        !aiPrompt.isOpen() &&
        !alertModal.isOpen() &&
        !loadingModal.isOpen();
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
      properties.update(ctx, { blocked: alertModal.isOpen() || loadingModal.isOpen() });
      sceneConfig.update(ctx);
      projectSettings.update(ctx, { blocked: alertModal.isOpen() || loadingModal.isOpen() });
      aiPrompt.update(ctx);
      loadingModal.update(ctx);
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
    ...aiPromptElementDefs(),
    ...loadingElementDefs(),
    ...alertElementDefs(),
  ],
});
