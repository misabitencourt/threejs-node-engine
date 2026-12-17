/**
 * Editor chrome: header (the menu bar), left panel, and the scene preview
 * in the remaining rectangle. The plus button sits just below the menu bar,
 * at the top-right of the preview; its action is supplied by the caller.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HEADER_H = 44;
export const SIDEBAR_W = 248;
export const ADD_SIZE = 28;

const ADD_IDLE = 0x3d4658;
const ADD_HOVER = 0x3d6ea8;
const LINE_H = 22;
const LIST_TOP = HEADER_H + 40;
const EDIT_SIZE = 16;
const ICON_GAP = 6;
const EDIT_ICON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/edit.png');
const COPY_ICON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/copy.png');
const REMOVE_ICON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/remove.png');
const FILE_ICON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/file.png');
const PLAY_ICON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/play.png');

/**
 * Top-left of the file icon to the right of the `Scene` title.
 * @param {number} sidebarW
 */
function fileIconPosition(sidebarW) {
  return [sidebarW - 12 - EDIT_SIZE, HEADER_H + 13];
}

/**
 * Top-left of a 16px row icon. `slot` 0 is the far right (remove), 1 is edit, 2 is copy.
 * @param {number} index
 * @param {number} sidebarW
 * @param {number} slot
 */
function rowIconPosition(index, sidebarW, slot) {
  return [
    sidebarW - 12 - EDIT_SIZE - slot * (EDIT_SIZE + ICON_GAP),
    LIST_TOP + index * LINE_H + Math.round((LINE_H - EDIT_SIZE) / 2),
  ];
}

/**
 * @param {number} index
 * @param {number} sidebarW
 */
function copyIconPosition(index, sidebarW) {
  return rowIconPosition(index, sidebarW, 2);
}

/**
 * @param {number} index
 * @param {number} sidebarW
 */
function editIconPosition(index, sidebarW) {
  return rowIconPosition(index, sidebarW, 1);
}

/**
 * @param {number} index
 * @param {number} sidebarW
 */
function removeIconPosition(index, sidebarW) {
  return rowIconPosition(index, sidebarW, 0);
}

/**
 * Sidebar label for one scene element.
 * Uses `id` when the definition has one, otherwise `element #index`.
 * @param {object} def
 * @param {number} index
 */
export function elementStackName(def, index) {
  if (def && def.id != null && String(def.id) !== '') return String(def.id);
  return `element #${index}`;
}

/**
 * Screen rectangles. Origin top-left, y down.
 * @param {number} width
 * @param {number} height
 */
export function editorLayout(width, height) {
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  const header = { x: 0, y: 0, w, h: HEADER_H };
  const sidebar = {
    x: 0,
    y: HEADER_H,
    w: Math.min(SIDEBAR_W, w),
    h: Math.max(1, h - HEADER_H),
  };
  const preview = {
    x: sidebar.w,
    y: HEADER_H,
    w: Math.max(1, w - sidebar.w),
    h: Math.max(1, h - HEADER_H),
  };
  const add = {
    x: w - 10 - ADD_SIZE,
    y: HEADER_H + 8,
    w: ADD_SIZE,
    h: ADD_SIZE,
  };
  const ai = {
    x: add.x - 8 - ADD_SIZE,
    y: add.y,
    w: ADD_SIZE,
    h: ADD_SIZE,
  };
  const play = {
    x: ai.x - 8 - ADD_SIZE,
    y: add.y,
    w: ADD_SIZE,
    h: ADD_SIZE,
  };
  return { header, sidebar, preview, add, ai, play };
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
 * @param {number} [windowWidth]
 * @param {number} [windowHeight]
 */
export function shellElementDefs(windowWidth = 1280, windowHeight = 720) {
  const { sidebar, add, ai, play } = editorLayout(windowWidth, windowHeight);
  return [
    {
      id: 'sidebar',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: 0x23272f,
      position: [sidebar.x, sidebar.y],
      size: [sidebar.w, sidebar.h],
      zIndex: 20,
    },
    {
      id: 'sidebar-title',
      type: '2dtext',
      text: 'Scene',
      position: [16, HEADER_H + 14],
      fontSize: 15,
      padding: 0,
      color: '#c5cad3',
      zIndex: 21,
    },
    {
      id: 'sidebar-open-main',
      type: '2dimagesprite',
      image: FILE_ICON,
      position: fileIconPosition(sidebar.w),
      size: [EDIT_SIZE, EDIT_SIZE],
      zIndex: 22,
    },
    {
      id: 'sidebar-selected',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: 0x3d6ea8,
      position: [8, LIST_TOP - 2],
      size: [Math.max(1, sidebar.w - 16), LINE_H],
      zIndex: 21,
      visible: false,
    },
    {
      id: 'add-button',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: ADD_IDLE,
      position: [add.x, add.y],
      size: [add.w, add.h],
      zIndex: 30,
    },
    {
      id: 'add-icon',
      type: '2dtext',
      text: '+',
      position: [add.x + add.w / 2, add.y + add.h / 2],
      fontSize: 22,
      padding: 0,
      color: '#e7e9ee',
      anchor: [0.5, 0.5],
      zIndex: 31,
    },
    {
      id: 'play-button',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: ADD_IDLE,
      position: [play.x, play.y],
      size: [play.w, play.h],
      zIndex: 30,
    },
    {
      id: 'play-icon',
      type: '2dimagesprite',
      image: PLAY_ICON,
      position: [play.x + (play.w - EDIT_SIZE) / 2, play.y + (play.h - EDIT_SIZE) / 2],
      size: [EDIT_SIZE, EDIT_SIZE],
      zIndex: 31,
    },
    {
      id: 'ai-button',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: ADD_IDLE,
      position: [ai.x, ai.y],
      size: [ai.w, ai.h],
      zIndex: 30,
    },
    {
      id: 'ai-icon',
      type: '2dtext',
      text: 'AI',
      position: [ai.x + ai.w / 2, ai.y + ai.h / 2],
      fontSize: 13,
      padding: 0,
      color: '#e7e9ee',
      anchor: [0.5, 0.5],
      zIndex: 31,
    },
  ];
}

/**
 * Draw the world into the preview rectangle, then the HUD across the window.
 * The engine renders once; this replaces that call.
 * @param {object} renderer
 * @param {(scene: object, camera: object) => void} render
 * @param {object} scene
 * @param {object} camera
 * @param {number} width
 * @param {number} height
 */
function renderPreview(renderer, render, scene, camera, width, height) {
  const { preview } = editorLayout(width, height);
  const glY = height - preview.y - preview.h;
  const fullAspect = width / Math.max(1, height);
  const savedBg = scene.background;
  const savedClear = renderer.autoClear;

  /** @type {object[]} */
  const hiddenHud = [];
  /** @type {object[]} */
  const hiddenWorld = [];

  try {
    renderer.setScissorTest(true);
    renderer.setViewport(preview.x, glY, preview.w, preview.h);
    renderer.setScissor(preview.x, glY, preview.w, preview.h);
    camera.aspect = preview.w / Math.max(1, preview.h);
    camera.updateProjectionMatrix();
    renderer.autoClear = true;

    camera.traverse((object) => {
      if (object === camera || !object.visible) return;
      object.visible = false;
      hiddenHud.push(object);
    });
    render(scene, camera);
    for (const object of hiddenHud) object.visible = true;
    hiddenHud.length = 0;

    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    camera.aspect = fullAspect;
    camera.updateProjectionMatrix();
    renderer.autoClear = false;
    scene.background = null;

    for (const child of scene.children) {
      if (child === camera || !child.visible) continue;
      child.visible = false;
      hiddenWorld.push(child);
    }
    render(scene, camera);
  } finally {
    for (const object of hiddenHud) object.visible = true;
    for (const child of hiddenWorld) child.visible = true;
    scene.background = savedBg;
    renderer.autoClear = savedClear;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    camera.aspect = fullAspect;
    camera.updateProjectionMatrix();
  }
}

/**
 * @param {object} options
 * @param {(ctx: object) => void} options.onAdd
 * @param {(ctx: object) => void} [options.onPlay]
 * @param {(ctx: object) => void} [options.onAi]
 * @param {(ctx: object) => void} [options.onOpenMain]
 * @param {() => object[]} [options.getElements]  scene stack (`state`)
 * @param {() => number} [options.getSelectedIndex]
 * @param {(index: number) => void} [options.onSelect]
 * @param {(index: number) => void} [options.onEdit]
 * @param {(index: number, ctx: object) => void} [options.onCopy]
 * @param {(index: number, ctx: object) => void} [options.onRemove]
 */
export function createShell({
  onAdd,
  onPlay,
  onAi,
  onOpenMain,
  getElements,
  getSelectedIndex,
  onSelect,
  onEdit,
  onCopy,
  onRemove,
}) {
  const frame = { width: 1280, height: 720 };
  let patched = false;
  let prevLeft = false;
  /** @type {object[]} Runtime 2dtext rows, one per visible stack line. */
  const lines = [];
  /** @type {object[]} Copy icons, one per stack line. */
  const copyIcons = [];
  /** @type {object[]} Edit icons, one per stack line. */
  const editIcons = [];
  /** @type {object[]} Remove icons, one per stack line. */
  const removeIcons = [];
  /** @type {Promise<void> | null} */
  let spawning = null;

  /**
   * Keep one text row and one edit icon per scene element, clipped to the sidebar.
   * @param {object} ctx
   * @param {{ width: number, height: number }} sidebar
   * @param {number} windowHeight
   */
  function syncStack(ctx, sidebar, windowHeight) {
    const stack = getElements?.() ?? [];
    const fit = Math.max(0, Math.floor((windowHeight - LIST_TOP - 8) / LINE_H));
    const shown = Math.min(stack.length, fit);

    if (lines.length < shown && !spawning) {
      const target = shown;
      spawning = (async () => {
        while (lines.length < target) {
          const index = lines.length;
          const entry = await ctx.addElement({
            id: `sidebar-line-${index}`,
            type: '2dtext',
            text: ' ',
            position: [16, LIST_TOP + index * LINE_H],
            fontSize: 14,
            padding: 0,
            color: '#d5dae3',
            zIndex: 22,
            visible: false,
          });
          lines.push(entry);
          const copy = await ctx.addElement({
            id: `sidebar-copy-${index}`,
            type: '2dimagesprite',
            image: COPY_ICON,
            position: copyIconPosition(index, sidebar.w),
            size: [EDIT_SIZE, EDIT_SIZE],
            zIndex: 23,
            visible: false,
          });
          copyIcons.push(copy);
          const icon = await ctx.addElement({
            id: `sidebar-edit-${index}`,
            type: '2dimagesprite',
            image: EDIT_ICON,
            position: editIconPosition(index, sidebar.w),
            size: [EDIT_SIZE, EDIT_SIZE],
            zIndex: 23,
            visible: false,
          });
          editIcons.push(icon);
          const remove = await ctx.addElement({
            id: `sidebar-remove-${index}`,
            type: '2dimagesprite',
            image: REMOVE_ICON,
            position: removeIconPosition(index, sidebar.w),
            size: [EDIT_SIZE, EDIT_SIZE],
            zIndex: 23,
            visible: false,
          });
          removeIcons.push(remove);
        }
      })().finally(() => {
        spawning = null;
      });
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const copy = copyIcons[i];
      const icon = editIcons[i];
      const remove = removeIcons[i];
      const on = i < stack.length && i < fit;
      line.visible = on;
      if (copy) copy.visible = on;
      if (icon) icon.visible = on;
      if (remove) remove.visible = on;
      if (!on) continue;
      const name = elementStackName(stack[i], i);
      if (line.text !== name) line.setText?.(name);
      line.position = [16, LIST_TOP + i * LINE_H];
      if (copy) copy.position = copyIconPosition(i, sidebar.w);
      if (icon) icon.position = editIconPosition(i, sidebar.w);
      if (remove) remove.position = removeIconPosition(i, sidebar.w);
    }
    return shown;
  }

  /**
   * @param {object[]} elements
   * @param {string} id
   */
  function byId(elements, id) {
    return elements.find((entry) => entry.def?.id === id);
  }

  /**
   * @param {object} renderer
   */
  function installPreview(renderer) {
    if (patched) return;
    patched = true;
    const render = renderer.render.bind(renderer);
    renderer.render = (scene, camera) => {
      renderPreview(renderer, render, scene, camera, frame.width, frame.height);
    };
  }

  /**
   * @param {object} ctx
   * @param {{ pointer?: boolean, clickBlocked?: boolean }} [options]  `pointer: false` while a modal is open
   */
  function update(ctx, options = {}) {
    const { controls, elements, window: win, renderer } = ctx;
    frame.width = win.width;
    frame.height = win.height;
    installPreview(renderer);

    const { sidebar, add, ai, play } = editorLayout(win.width, win.height);
    const panel = byId(elements, 'sidebar');
    if (panel) {
      panel.position = [sidebar.x, sidebar.y];
      panel.size = [sidebar.w, sidebar.h];
    }
    const openMain = byId(elements, 'sidebar-open-main');
    if (openMain) {
      openMain.position = fileIconPosition(sidebar.w);
    }
    const button = byId(elements, 'add-button');
    const icon = byId(elements, 'add-icon');
    if (button) {
      button.position = [add.x, add.y];
      button.size = [add.w, add.h];
    }
    if (icon) {
      icon.position = [add.x + add.w / 2, add.y + add.h / 2];
    }
    const playBtn = byId(elements, 'play-button');
    const playIcon = byId(elements, 'play-icon');
    if (playBtn) {
      playBtn.position = [play.x, play.y];
      playBtn.size = [play.w, play.h];
    }
    if (playIcon) {
      playIcon.position = [play.x + (play.w - EDIT_SIZE) / 2, play.y + (play.h - EDIT_SIZE) / 2];
    }
    const aiBtn = byId(elements, 'ai-button');
    const aiIcon = byId(elements, 'ai-icon');
    if (aiBtn) {
      aiBtn.position = [ai.x, ai.y];
      aiBtn.size = [ai.w, ai.h];
    }
    if (aiIcon) {
      aiIcon.position = [ai.x + ai.w / 2, ai.y + ai.h / 2];
    }

    const shown = syncStack(ctx, sidebar, win.height);
    const selectedIndex = getSelectedIndex?.() ?? -1;
    const selectedBar = byId(elements, 'sidebar-selected');
    if (selectedBar) {
      const highlight = selectedIndex >= 0 && selectedIndex < shown;
      selectedBar.visible = highlight;
      if (highlight) {
        selectedBar.position = [8, LIST_TOP + selectedIndex * LINE_H - 2];
        selectedBar.size = [Math.max(1, sidebar.w - 16), LINE_H];
      }
    }

    const mx = controls.mouse.x;
    const my = controls.mouse.y;
    const left = controls.mouse.isDown('left');
    const click = left && !prevLeft;
    prevLeft = left;
    if (options.pointer === false) return;

    const over = hitBox(mx, my, add);
    const overAi = hitBox(mx, my, ai);
    const overPlay = hitBox(mx, my, play);
    if (button?.fill) button.fill(over ? ADD_HOVER : ADD_IDLE);
    if (aiBtn?.fill) aiBtn.fill(overAi ? ADD_HOVER : ADD_IDLE);
    if (playBtn?.fill) playBtn.fill(overPlay ? ADD_HOVER : ADD_IDLE);
    if (click && !options.clickBlocked) {
      if (over) {
        onAdd(ctx);
        return;
      }
      if (overAi) {
        onAi?.(ctx);
        return;
      }
      if (overPlay) {
        onPlay?.(ctx);
        return;
      }
      if (onOpenMain && mx >= 0 && mx < sidebar.w) {
        const [fx, fy] = fileIconPosition(sidebar.w);
        const fileBox = { x: fx - 4, y: fy - 4, w: EDIT_SIZE + 8, h: EDIT_SIZE + 8 };
        if (hitBox(mx, my, fileBox)) {
          onOpenMain(ctx);
          return;
        }
      }
      if (onSelect && mx >= 0 && mx < sidebar.w) {
        for (let i = 0; i < shown; i++) {
          if (onRemove) {
            const [rx, ry] = removeIconPosition(i, sidebar.w);
            const removeBox = { x: rx - 4, y: ry - 4, w: EDIT_SIZE + 8, h: EDIT_SIZE + 8 };
            if (hitBox(mx, my, removeBox)) {
              onRemove(i, ctx);
              return;
            }
          }
          if (onEdit) {
            const [ix, iy] = editIconPosition(i, sidebar.w);
            const iconBox = { x: ix - 4, y: iy - 4, w: EDIT_SIZE + 8, h: EDIT_SIZE + 8 };
            if (hitBox(mx, my, iconBox)) {
              onEdit(i);
              return;
            }
          }
          if (onCopy) {
            const [cx, cy] = copyIconPosition(i, sidebar.w);
            const copyBox = { x: cx - 4, y: cy - 4, w: EDIT_SIZE + 8, h: EDIT_SIZE + 8 };
            if (hitBox(mx, my, copyBox)) {
              onCopy(i, ctx);
              return;
            }
          }
          const rowBox = {
            x: 0,
            y: LIST_TOP + i * LINE_H - 2,
            w: sidebar.w,
            h: LINE_H,
          };
          if (hitBox(mx, my, rowBox)) {
            onSelect(i);
            return;
          }
        }
      }
    }
  }

  return { update };
}
