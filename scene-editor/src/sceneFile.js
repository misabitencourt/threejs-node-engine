/**
 * Load a scene file into engine element definitions.
 *
 * JSON: an elements array, one element `{ type }`, or an engine config `{ elements }`.
 * JavaScript: the same shapes as `export default` or `export const elements`.
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SCENE_EXTS = new Set(['.json', '.js', '.mjs', '.cjs']);

/**
 * System open-file dialog. Returns the chosen path, or null if cancelled.
 * @returns {string|null}
 */
/**
 * @param {{ title: string, linuxFilters: string[], darwinPrompt: string, darwinTypes: string, windowsFilter: string, save?: boolean, filename?: string }} spec
 * @returns {string|null}
 */
function openFileDialog(spec) {
  if (process.platform === 'linux') return openLinux(spec);
  if (process.platform === 'darwin') return openDarwin(spec);
  if (process.platform === 'win32') return openWindows(spec);
  throw new Error(`No system file dialog for platform ${process.platform}`);
}

export function openSceneDialog() {
  return openFileDialog({
    title: 'Open scene',
    linuxFilters: [
      '--file-filter=Scene files (js, json) | *.js *.mjs *.cjs *.json',
      '--file-filter=All files | *',
    ],
    darwinPrompt: 'Open scene',
    darwinTypes: '{"js", "mjs", "cjs", "json"}',
    windowsFilter: 'Scene files (*.js;*.json)|*.js;*.mjs;*.cjs;*.json|All files (*.*)|*.*',
  });
}

/** System dialog for a glTF / GLB model. Returns the path, or null if cancelled. */
export function openModelDialog() {
  return openFileDialog({
    title: 'Choose model',
    linuxFilters: [
      '--file-filter=glTF models | *.glb *.gltf',
      '--file-filter=All files | *',
    ],
    darwinPrompt: 'Choose model',
    darwinTypes: '{"glb", "gltf"}',
    windowsFilter: 'glTF models (*.glb;*.gltf)|*.glb;*.gltf|All files (*.*)|*.*',
  });
}

/** System dialog for a tile text file. Returns the path, or null if cancelled. */
export function openTextDialog() {
  return openFileDialog({
    title: 'Choose tile',
    linuxFilters: [
      '--file-filter=Text files | *.txt',
      '--file-filter=All files | *',
    ],
    darwinPrompt: 'Choose tile',
    darwinTypes: '{"txt", "text", "public.plain-text"}',
    windowsFilter: 'Text files (*.txt)|*.txt|All files (*.*)|*.*',
  });
}

/**
 * Read a tile grid from text.
 * Each line is one row. Cells are digits `0`–`4` stuck together (`0021`)
 * or separated by spaces or commas (`0 0 2 1`). `0` flat, `1` left, `2` top,
 * `3` right, `4` bottom.
 * @param {string} text
 * @returns {{ width: number, height: number, rotations: number[] }}
 */
export function parseTileText(text) {
  const lines = String(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
  if (lines.length === 0) throw new Error('Tile file is empty');

  const rows = lines.map((line) => {
    const cells = /^[0-4]+$/.test(line) ? [...line] : line.split(/[\s,]+/).filter(Boolean);
    if (cells.length === 0) throw new Error('Tile file has an empty row');
    return cells.map((cell) => {
      if (!/^[0-4]$/.test(cell)) {
        throw new Error(`Tile value must be 0–4, got "${cell}"`);
      }
      return Number(cell);
    });
  });

  const width = Math.max(...rows.map((row) => row.length));
  const rotations = [];
  for (const row of rows) {
    for (let x = 0; x < width; x++) rotations.push(row[x] ?? 0);
  }
  return { width, height: rows.length, rotations };
}

/**
 * @param {string} filePath
 */
export async function loadTileText(filePath) {
  const text = await readFile(filePath, 'utf8');
  return parseTileText(text);
}

/**
 * Save dialog for a JavaScript scene file. Returns the path, or null if cancelled.
 * @param {string} [suggested]
 * @returns {string|null}
 */
export function saveSceneDialog(suggested = 'scene.js') {
  const chosen = openFileDialog({
    title: 'Save scene',
    save: true,
    filename: suggested,
    linuxFilters: [
      '--file-filter=JavaScript (js) | *.js',
      '--file-filter=All files | *',
    ],
    darwinPrompt: 'Save scene',
    darwinTypes: '{"js"}',
    windowsFilter: 'JavaScript (*.js)|*.js|All files (*.*)|*.*',
  });
  if (!chosen) return null;
  return ensureSceneJs(chosen);
}

/**
 * Scene module the editor can open again: `export default [ elements ]`.
 * @param {object[]} elements
 */
export function serializeScene(elements) {
  return `export default ${JSON.stringify(elements, null, 2)};\n`;
}

/**
 * Write the scene elements to a JavaScript file. Adds `.js` when the path has another extension.
 * @param {string} filePath
 * @param {object[]} elements
 * @returns {string} path that was written
 */
export function writeSceneFile(filePath, elements) {
  const file = ensureSceneJs(filePath);
  writeFileSync(file, serializeScene(elements), 'utf8');
  return file;
}

/**
 * @param {string} filePath
 */
function ensureSceneJs(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return filePath;
  return `${filePath}.js`;
}

/** System dialog for a sprite image. Returns the path, or null if cancelled. */
export function openImageDialog() {
  return openFileDialog({
    title: 'Choose image',
    linuxFilters: [
      '--file-filter=Images | *.png *.jpg *.jpeg *.webp',
      '--file-filter=All files | *',
    ],
    darwinPrompt: 'Choose image',
    darwinTypes: '{"png", "jpg", "jpeg", "webp", "public.png", "public.jpeg"}',
    windowsFilter: 'Images (*.png;*.jpg)|*.png;*.jpg;*.jpeg;*.webp|All files (*.*)|*.*',
  });
}

/**
 * @param {string} filePath
 * @returns {Promise<object[]>}
 */
export async function loadSceneElements(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (!SCENE_EXTS.has(ext)) {
    throw new Error(`Unsupported scene file "${ext}". Use .json, .js, .mjs, or .cjs`);
  }

  if (ext === '.json') {
    const text = await readFile(filePath, 'utf8');
    return normalizeElements(JSON.parse(text));
  }

  const source = await readFile(filePath, 'utf8');
  const trimmed = source.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return normalizeElements(JSON.parse(trimmed));
    } catch {
      // JavaScript that happens to start with { or [.
    }
  }

  return normalizeElements(await importSceneModule(filePath, source));
}

/**
 * @param {unknown} value
 * @returns {object[]}
 */
export function normalizeElements(value) {
  if (Array.isArray(value)) {
    return value.map((entry, index) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw new Error(`Element ${index} is not an object`);
      }
      return entry;
    });
  }
  if (value && typeof value === 'object') {
    if (Array.isArray(/** @type {{ elements?: unknown }} */ (value).elements)) {
      return normalizeElements(/** @type {{ elements: unknown[] }} */ (value).elements);
    }
    if (typeof /** @type {{ type?: unknown }} */ (value).type === 'string') {
      return [/** @type {object} */ (value)];
    }
  }
  throw new Error(
    'Scene file must be an elements array, one element { type }, or { elements: [...] }',
  );
}

/**
 * @param {string} filePath
 * @param {string} source
 */
async function importSceneModule(filePath, source) {
  const hasExport = /^\s*export\s/m.test(source);
  const hasCjs = /\bmodule\.exports\b|\bexports\./.test(source);

  if (hasCjs && !hasExport) {
    const require = createRequire(import.meta.url);
    const resolved = require.resolve(filePath);
    delete require.cache[resolved];
    return require(resolved);
  }

  const fileUrl = `${pathToFileURL(filePath).href}?t=${Date.now()}`;
  try {
    return valueFromModule(await import(fileUrl));
  } catch (fileError) {
    try {
      const dataUrl = `data:text/javascript;charset=utf-8,${encodeURIComponent(source)}`;
      return valueFromModule(await import(dataUrl));
    } catch {
      throw fileError;
    }
  }
}

/**
 * @param {object} mod
 */
function valueFromModule(mod) {
  if (mod == null || typeof mod !== 'object') return mod;
  if (Array.isArray(mod.elements)) return mod.elements;
  if (mod.default !== undefined) return mod.default;
  return mod;
}

/**
 * @param {{ title: string, linuxFilters: string[] }} spec
 */
function openLinux(spec) {
  const args = ['--file-selection', `--title=${spec.title}`, ...spec.linuxFilters];
  if (spec.save) {
    args.push('--save', '--confirm-overwrite');
    if (spec.filename) args.push(`--filename=${spec.filename}`);
  }
  const zenity = spawnSync('zenity', args, { encoding: 'utf8' });
  if (zenity.error) {
    throw new Error('Could not open the system file dialog (zenity)');
  }
  if (zenity.status !== 0) return null;
  const chosen = zenity.stdout.trim();
  return chosen || null;
}

/**
 * @param {{ darwinPrompt: string, darwinTypes: string }} spec
 */
function openDarwin(spec) {
  const choose = spec.save
    ? `choose file name with prompt "${spec.darwinPrompt}" default name "${path.basename(spec.filename || 'scene.js')}"`
    : `choose file with prompt "${spec.darwinPrompt}" of type ${spec.darwinTypes}`;
  const script = [
    'try',
    `POSIX path of (${choose})`,
    'on error number -128',
    'return ""',
    'end try',
  ].join('\n');
  const result = spawnSync('osascript', ['-e', script], { encoding: 'utf8' });
  if (result.status !== 0) return null;
  const chosen = result.stdout.trim();
  return chosen || null;
}

/**
 * @param {{ title: string, windowsFilter: string }} spec
 */
function openWindows(spec) {
  const dialog = spec.save ? 'SaveFileDialog' : 'OpenFileDialog';
  const extra = spec.save
    ? `$dialog.FileName = '${path.basename(spec.filename || 'scene.js')}'\n$dialog.DefaultExt = 'js'\n$dialog.OverwritePrompt = $true`
    : '';
  const ps = `
Add-Type -AssemblyName System.Windows.Forms
$dialog = New-Object System.Windows.Forms.${dialog}
$dialog.Title = '${spec.title}'
$dialog.Filter = '${spec.windowsFilter}'
${extra}
if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
  Write-Output $dialog.FileName
}
`.trim();
  const result = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-STA', '-Command', ps],
    { encoding: 'utf8' },
  );
  if (result.status !== 0) return null;
  const chosen = result.stdout.trim();
  return chosen || null;
}
