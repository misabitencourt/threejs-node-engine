/**
 * Element types the engine can spawn. Values are the `type` field on an
 * element definition. Aliases (`glb`, `text2d`, `bitmap`, …) are the same
 * objects and are not listed again.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ASSETS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../assets');

/**
 * Asset path the engine can open no matter which directory the editor was started from.
 * @param {string} name
 */
function asset(name) {
  return path.join(ASSETS, name);
}

export const ElementType = Object.freeze({
  background: 'background',
  geometry: 'geometry',
  heightmap: 'heightmap',
  tile3d: '3dtile',
  gltf: 'gltf',
  imageSprite3d: '3dimagesprite',
  imageSprite2d: '2dimagesprite',
  bitmap2d: '2dbitmap',
  text: 'text',
  text2d: '2dtext',
  sfx: 'sfx',
  music: 'music',
});

const LABELS = Object.freeze({
  [ElementType.background]: 'Background',
  [ElementType.geometry]: 'Geometry',
  [ElementType.heightmap]: 'Heightmap',
  [ElementType.tile3d]: '3D tile',
  [ElementType.gltf]: 'glTF',
  [ElementType.imageSprite3d]: '3D image sprite',
  [ElementType.imageSprite2d]: '2D image sprite',
  [ElementType.bitmap2d]: '2D bitmap',
  [ElementType.text]: 'Text',
  [ElementType.text2d]: '2D text',
  [ElementType.sfx]: 'Sound effect',
  [ElementType.music]: 'Music',
});

/** One entry per {@link ElementType}, in enum order. */
export const ELEMENT_LIST = Object.freeze(
  Object.values(ElementType).map((type) => Object.freeze({ type, label: LABELS[type] })),
);

/**
 * A starter definition for `type`, shifted by `index` so repeats don't sit on top of each other.
 * @param {string} type
 * @param {number} [index]
 */
export function defaultElement(type, index = 0) {
  const n = index | 0;
  const x = n * 1.5;
  const hud = [272 + (n % 5) * 56, 72 + Math.floor(n / 5) * 56];
  const blue = {
    type: 'standard',
    color: 0x4f8cff,
    metalness: 0.25,
    roughness: 0.4,
  };

  switch (type) {
    case ElementType.geometry:
      return {
        type,
        geometry: 'box',
        width: 1,
        height: 1,
        depth: 1,
        material: blue,
        position: [x, 0.5, 0],
      };
    case ElementType.text:
      return {
        type,
        text: 'Text',
        size: 0.4,
        height: 0.08,
        center: true,
        material: { type: 'standard', color: 0xffc857, metalness: 0.3, roughness: 0.4 },
        position: [x, 1, 0],
      };
    case ElementType.text2d:
      return {
        type,
        text: 'Text',
        position: hud,
        fontSize: 28,
        color: '#e7e9ee',
        padding: 4,
      };
    case ElementType.imageSprite3d:
      return {
        type,
        image: asset('char.png'),
        size: [1.2, 0.85],
        position: [x, 0.55, 0],
        crop: { x: 48, y: 0, w: 24, h: 17 },
      };
    case ElementType.imageSprite2d:
      return {
        type,
        image: asset('char.png'),
        position: hud,
        pixelScale: 4,
        crop: { x: 48, y: 0, w: 24, h: 17 },
      };
    case ElementType.heightmap:
      return {
        type,
        image: asset('map-01.png'),
        size: 8,
        scale: 1,
        maxHeight: 2,
        position: [x, 0, 0],
        material: { type: 'standard', color: 0xffffff, roughness: 0.9 },
      };
    case ElementType.tile3d:
      return {
        type,
        width: 8,
        height: 8,
        tileSize: 1,
        step: 1,
        position: [x, 0, 0],
        material: { type: 'standard', color: 0x8fbf9f, roughness: 0.9, side: 'double' },
      };
    case ElementType.gltf:
      return {
        type,
        model: asset('char.glb'),
        animation: 'ArmatureAction',
        animationPlaying: false,
        center: true,
        position: [x, 0, 0],
        scale: 0.07,
      };
    case ElementType.background:
      return {
        type,
        image: asset('cloud.jpg'),
        imageFill: 'cover',
      };
    case ElementType.bitmap2d:
      return {
        type,
        width: 16,
        height: 16,
        fill: 0x3d6ea8,
        position: hud,
        pixelScale: 6,
      };
    case ElementType.sfx:
      return {
        type,
        file: asset('sfx.mp3'),
        volume: 0.85,
        autoplay: false,
      };
    case ElementType.music:
      return {
        type,
        file: asset('music.ogg'),
        volume: 0.4,
        loop: true,
        autoplay: true,
      };
    default:
      throw new Error(`Unknown element type: ${type}`);
  }
}
