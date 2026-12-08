/**
 * Scene editor. Menu bar on top of threejs-node-engine.
 *
 * `state` is the scene being edited: engine element definitions.
 * File → Create New clears it. File → Open replaces it from a .json / .js file.
 * File → Save writes a JavaScript module and remembers that path.
 *
 * Run: npm start   (from this directory)
 *      npm run editor   (from the engine repo)
 */
import path from 'node:path';
import { engine } from 'threejs-node-engine';
import { createMenuBar, menuElementDefs } from './menu.js';
import {
  loadSceneElements,
  loadTileText,
  openImageDialog,
  openModelDialog,
  openSceneDialog,
  openTextDialog,
  saveSceneDialog,
  writeSceneFile,
} from './sceneFile.js';
import { createShell, editorLayout, shellElementDefs } from './shell.js';
import { createModal, modalElementDefs } from './modal.js';
import {
  applyElementField,
  createPropertiesModal,
  propertiesElementDefs,
} from './propertiesModal.js';
import { createSelection, selectionElementDefs } from './selection.js';
import { ELEMENT_LIST, defaultElement } from './elements.js';

/** @type {object[]} Engine element defs for the scene being edited. */
let state = [];
/** JavaScript file this scene was opened from or saved to. Later Saves reuse it. */
let scenePath = null;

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

function addElement() {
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
});

/**
 * @param {number} index
 */
function editElement(index) {
  const def = state[index];
  if (!def) return;
  selectElement(index);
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

const shell = createShell({
  onAdd: addElement,
  getElements: () => state,
  getSelectedIndex: () => selectedIndex,
  onSelect: selectElement,
  onEdit: editElement,
  onRemove: removeElement,
});

const selection = createSelection({
  getElements: () => state,
  getEntries: () => sceneEntries,
  getSelectedIndex: () => selectedIndex,
  onSelect: selectElement,
});

/**
 * Write `state` to the remembered JavaScript file, or ask for one the first time.
 * @param {object} ctx
 */
function saveDocument(ctx) {
  let file = scenePath;
  if (!file) {
    try {
      file = saveSceneDialog();
    } catch (error) {
      console.error('[scene-editor] Save dialog failed:', error);
      return;
    }
    if (!file) return;
  }
  try {
    file = writeSceneFile(file, state);
  } catch (error) {
    console.error('[scene-editor] Could not save scene:', error);
    return;
  }
  scenePath = file;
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
      state = [];
      scenePath = null;
      selectedIndex = -1;
      properties.close();
      clearScene(ctx);
      setTitle(ctx, 'scene editor');
      console.log('[scene-editor] File → Create New');
      return;
    }

    if (id === 'save') {
      saveDocument(ctx);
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
      loadSceneElements(file)
        .then((elements) => {
          if (gen !== generation) return;
          state = elements;
          scenePath = file;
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

await engine.create({
  fps: 60,

  window: {
    title: 'scene editor',
    width: 1280,
    height: 720,
    resizable: true,
    background: 0x1a1d23,
    lockPointerOnClick: false,

    camera: {
      fov: 50,
      near: 0.1,
      far: 200,
      position: [6, 5, 8],
      lookAt: [0, 0, 0],
    },

    gameloop(ctx) {
      const pointer = !modal.isOpen() && !properties.isOpen();
      const menuState = menu.update(ctx, { pointer });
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
    },
  },

  lights: [
    { type: 'ambient', color: 0xffffff, intensity: 0.55 },
    {
      type: 'directional',
      color: 0xffffff,
      intensity: 1.1,
      position: [6, 10, 4],
    },
  ],

  elements: [
    ...menuElementDefs(1280),
    ...shellElementDefs(1280, 720),
    ...selectionElementDefs(1280, 720),
    ...modalElementDefs(1280, 720, ELEMENT_LIST),
    ...propertiesElementDefs(),
  ],
});
