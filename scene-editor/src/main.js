/**
 * Scene editor. Menu bar on top of threejs-node-engine.
 *
 * `state` is the scene being edited: engine element definitions.
 * File → Create New clears it. File → Open replaces it from a .json / .js file.
 *
 * Run: npm start   (from this directory)
 *      npm run editor   (from the engine repo)
 */
import path from 'node:path';
import { engine } from 'threejs-node-engine';
import { createMenuBar, menuElementDefs } from './menu.js';
import { loadSceneElements, openSceneDialog } from './sceneFile.js';
import { createShell, editorLayout, shellElementDefs } from './shell.js';
import { createModal, modalElementDefs } from './modal.js';
import { createSelection, selectionElementDefs } from './selection.js';
import { ELEMENT_LIST, defaultElement } from './elements.js';

/** @type {object[]} Engine element defs for the scene being edited. */
let state = [];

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
    if (index >= 0) sceneEntries[index] = entry;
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

const shell = createShell({
  onAdd: addElement,
  getElements: () => state,
  getSelectedIndex: () => selectedIndex,
  onSelect: selectElement,
});

const selection = createSelection({
  getElements: () => state,
  getEntries: () => sceneEntries,
  getSelectedIndex: () => selectedIndex,
  onSelect: selectElement,
});

const menu = createMenuBar({
  onCommand(id, ctx) {
    if (id === 'exit') {
      ctx.window.native.destroy();
      return;
    }

    if (id === 'new') {
      generation += 1;
      state = [];
      selectedIndex = -1;
      clearScene(ctx);
      setTitle(ctx, 'scene editor');
      console.log('[scene-editor] File → Create New');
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
      loadSceneElements(file)
        .then((elements) => {
          if (gen !== generation) return;
          state = elements;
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
      const pointer = !modal.isOpen();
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
  ],
});
