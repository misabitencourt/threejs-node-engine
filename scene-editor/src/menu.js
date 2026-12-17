/**
 * Menu titles in the editor header (screen pixels, origin top-left, y down).
 *
 * File has Create New, Open, Save, Save As, and Exit.
 * Edit has Scene configuration. View and About have no items yet.
 */
import { HEADER_H } from './shell.js';

export const BAR_H = HEADER_H;
const ITEM_H = 28;
const FONT = 15;
const TITLE_PAD_X = 12;
const TITLE_Y = Math.round((BAR_H - FONT * 1.25) / 2);
const ITEM_TEXT_Y = Math.round((ITEM_H - FONT * 1.25) / 2);

export const MENUS = [
  {
    id: 'file',
    label: 'File',
    items: [
      { id: 'new', label: 'Create New' },
      { id: 'open', label: 'Open' },
      { id: 'save', label: 'Save' },
      { id: 'save-as', label: 'Save As' },
      { id: 'exit', label: 'Exit' },
    ],
  },
  {
    id: 'edit',
    label: 'Edit',
    items: [
      { id: 'scene-config', label: 'Scene configuration' },
      { id: 'project-settings', label: 'Project settings' },
    ],
  },
  { id: 'view', label: 'View', items: [] },
  {
    id: 'about',
    label: 'About',
    items: [{ id: 'version', label: 'Version' }],
  },
];

/**
 * Approximate glyph width so hit boxes cover the labels.
 * @param {string} label
 */
function textWidth(label) {
  return Math.ceil(String(label).length * FONT * 0.58);
}

/**
 * @param {number} x
 * @param {number} y
 * @param {{ x: number, y: number, w: number, h: number }} box
 */
export function hitBox(x, y, box) {
  return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
}

/**
 * Title and dropdown rectangles. Independent of the window width.
 */
export function menuLayout() {
  let x = 0;
  const menus = MENUS.map((menu) => {
    const w = textWidth(menu.label) + TITLE_PAD_X * 2;
    const box = { x, y: 0, w, h: BAR_H };
    x += w;
    const itemW = Math.max(
      168,
      ...menu.items.map((item) => textWidth(item.label) + 32),
      0,
    );
    return {
      id: menu.id,
      label: menu.label,
      box,
      dropdown: {
        x: box.x,
        y: BAR_H,
        w: itemW,
        h: menu.items.length * ITEM_H,
      },
      items: menu.items.map((item, index) => ({
        id: item.id,
        label: item.label,
        box: {
          x: box.x,
          y: BAR_H + index * ITEM_H,
          w: itemW,
          h: ITEM_H,
        },
      })),
    };
  });
  return { menus };
}

/**
 * @param {number} [windowWidth]
 */
export function menuElementDefs(windowWidth = 1280) {
  const { menus } = menuLayout();
  /** @type {object[]} */
  const defs = [
    {
      id: 'menu-bar',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: 0x2c313a,
      position: [0, 0],
      size: [windowWidth, BAR_H],
      zIndex: 80,
    },
    {
      id: 'menu-title-hot',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: 0x3d4658,
      position: [0, 0],
      size: [72, BAR_H],
      zIndex: 81,
      visible: false,
    },
    {
      id: 'menu-drop',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: 0x232830,
      position: [0, BAR_H],
      size: [168, ITEM_H],
      zIndex: 82,
      visible: false,
    },
    {
      id: 'menu-item-hot',
      type: '2dbitmap',
      width: 1,
      height: 1,
      fill: 0x3d6ea8,
      position: [0, BAR_H],
      size: [168, ITEM_H],
      zIndex: 83,
      visible: false,
    },
  ];

  for (const menu of menus) {
    defs.push({
      id: `menu-title-${menu.id}`,
      type: '2dtext',
      text: menu.label,
      position: [menu.box.x + TITLE_PAD_X, TITLE_Y],
      fontSize: FONT,
      padding: 0,
      color: '#e7e9ee',
      zIndex: 84,
    });
    for (const item of menu.items) {
      defs.push({
        id: `menu-item-${item.id}`,
        type: '2dtext',
        text: item.label,
        position: [item.box.x + 14, item.box.y + ITEM_TEXT_Y],
        fontSize: FONT,
        padding: 0,
        color: '#e7e9ee',
        zIndex: 85,
        visible: false,
      });
    }
  }

  return defs;
}

/**
 * @param {object} options
 * @param {(id: string, ctx: object) => void} options.onCommand
 */
export function createMenuBar({ onCommand }) {
  const { menus } = menuLayout();
  let openId = /** @type {string|null} */ (null);
  let prevLeft = false;

  /**
   * @param {object[]} elements
   * @param {string} id
   */
  function byId(elements, id) {
    return elements.find((entry) => entry.def?.id === id);
  }

  /**
   * @param {object} ctx
   * @param {{ pointer?: boolean }} [options]  `pointer: false` while a modal is open
   */
  function update(ctx, options = {}) {
    const { controls, elements, window: win } = ctx;
    const bar = byId(elements, 'menu-bar');
    if (bar) bar.size = [win.width, BAR_H];

    const mx = controls.mouse.x;
    const my = controls.mouse.y;
    const left = controls.mouse.isDown('left');
    const click = left && !prevLeft;
    prevLeft = left;
    if (options.pointer === false) {
      return { open: !!openId, consumedClick: false, consumedEsc: false };
    }

    const wasOpen = !!openId;
    let consumedEsc = false;
    if (controls.keyboard.justPressed('escape') && wasOpen) {
      openId = null;
      consumedEsc = true;
    }

    const overTitle = menus.find((menu) => hitBox(mx, my, menu.box)) ?? null;
    const open = menus.find((menu) => menu.id === openId) ?? null;
    const overItem = open?.items.find((item) => hitBox(mx, my, item.box)) ?? null;

    let consumedClick = false;
    if (click) {
      if (overTitle) {
        openId = openId === overTitle.id ? null : overTitle.id;
        consumedClick = true;
      } else if (overItem) {
        const command = overItem.id;
        openId = null;
        consumedClick = true;
        onCommand(command, ctx);
      } else if (wasOpen) {
        openId = null;
        consumedClick = true;
      }
    } else if (openId && overTitle && overTitle.id !== openId) {
      openId = overTitle.id;
    }

    const current = menus.find((menu) => menu.id === openId) ?? null;
    const titleHot = byId(elements, 'menu-title-hot');
    if (titleHot) {
      const slot = overTitle ?? current;
      titleHot.visible = !!slot;
      if (slot) {
        titleHot.position = [slot.box.x, slot.box.y];
        titleHot.size = [slot.box.w, slot.box.h];
      }
    }

    const drop = byId(elements, 'menu-drop');
    const showDrop = !!current && current.items.length > 0;
    if (drop) {
      drop.visible = showDrop;
      if (showDrop && current) {
        drop.position = [current.dropdown.x, current.dropdown.y];
        drop.size = [current.dropdown.w, current.dropdown.h];
      }
    }

    const itemHot = byId(elements, 'menu-item-hot');
    const hotItem = current?.items.find((item) => hitBox(mx, my, item.box)) ?? null;
    if (itemHot) {
      itemHot.visible = !!hotItem;
      if (hotItem) {
        itemHot.position = [hotItem.box.x, hotItem.box.y];
        itemHot.size = [hotItem.box.w, hotItem.box.h];
      }
    }

    for (const menu of menus) {
      const shown = current?.id === menu.id;
      for (const item of menu.items) {
        const label = byId(elements, `menu-item-${item.id}`);
        if (label) label.visible = shown;
      }
    }

    return { open: !!openId, consumedClick, consumedEsc };
  }

  return { update };
}
