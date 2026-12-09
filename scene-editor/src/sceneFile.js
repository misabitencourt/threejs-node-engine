/**
 * Load and save a scene file.
 *
 * A scene module is `export const scene = [ element, ... ]`.
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getDialogDirectory } from './config.js';

const SCENE_EXTS = new Set(['.js', '.mjs', '.cjs']);

/**
 * System open-file dialog. Returns the chosen path, or null if cancelled.
 * @returns {string|null}
 */
/**
 * @param {{ title: string, linuxFilters: string[], darwinPrompt: string, darwinTypes: string, windowsFilter: string, save?: boolean, filename?: string }} spec
 * @returns {string|null}
 */
/**
 * Start the dialog in the last opened or saved scene's directory.
 * @param {object} spec
 */
function withDialogDirectory(spec) {
  const dir = getDialogDirectory();
  if (!dir) return spec;
  if (spec.save && spec.filename && path.isAbsolute(spec.filename)) {
    return { ...spec, directory: path.dirname(spec.filename) };
  }
  return { ...spec, directory: dir };
}

function openFileDialog(spec) {
  const located = withDialogDirectory(spec);
  if (process.platform === 'linux') return openLinux(located);
  if (process.platform === 'darwin') return openDarwin(located);
  if (process.platform === 'win32') return openWindows(located);
  throw new Error(`No system file dialog for platform ${process.platform}`);
}

export function openSceneDialog() {
  return openFileDialog({
    title: 'Open scene',
    linuxFilters: [
      '--file-filter=Scene files (js) | *.js *.mjs *.cjs',
      '--file-filter=All files | *',
    ],
    darwinPrompt: 'Open scene',
    darwinTypes: '{"js", "mjs", "cjs"}',
    windowsFilter: 'Scene files (*.js)|*.js;*.mjs;*.cjs|All files (*.*)|*.*',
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
 * Scene module the editor can open again: `export const scene = [ elements ]`.
 * @param {object[]} elements
 */
export function serializeScene(elements) {
  return `export const scene = ${JSON.stringify(elements, null, 2)};\n`;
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
    throw new Error(`Unsupported scene file "${ext}". Use a JavaScript module`);
  }

  const fileUrl = `${pathToFileURL(filePath).href}?t=${Date.now()}`;
  const mod = await import(fileUrl);
  if (!mod || !Array.isArray(mod.scene)) {
    throw new Error('Scene file must export const scene as an array of elements');
  }
  return normalizeElements(mod.scene);
}

/**
 * @param {unknown} value
 * @returns {object[]}
 */
export function normalizeElements(value) {
  if (!Array.isArray(value)) {
    throw new Error('Scene file must export const scene as an array of elements');
  }
  return value.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Element ${index} is not an object`);
    }
    return entry;
  });
}

/**
 * @param {{ title: string, linuxFilters: string[] }} spec
 */
function openLinux(spec) {
  const args = ['--file-selection', `--title=${spec.title}`, ...spec.linuxFilters];
  if (spec.save) args.push('--save', '--confirm-overwrite');
  const filename = linuxDialogFilename(spec);
  if (filename) args.push(`--filename=${filename}`);
  const zenity = spawnSync('zenity', args, { encoding: 'utf8' });
  if (zenity.error) {
    throw new Error('Could not open the system file dialog (zenity)');
  }
  if (zenity.status !== 0) return null;
  const chosen = zenity.stdout.trim();
  return chosen || null;
}

/**
 * Zenity treats a filename that ends with a slash as the starting folder.
 * @param {{ save?: boolean, filename?: string, directory?: string }} spec
 */
function linuxDialogFilename(spec) {
  if (spec.save) {
    if (spec.filename && path.isAbsolute(spec.filename)) return spec.filename;
    const name = spec.filename || 'scene.js';
    return spec.directory ? path.join(spec.directory, name) : name;
  }
  if (!spec.directory) return '';
  return spec.directory.endsWith(path.sep) ? spec.directory : spec.directory + path.sep;
}

/**
 * @param {string} value
 */
function appleQuote(value) {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function openDarwin(spec) {
  const folder = spec.directory ? ` default location POSIX file "${appleQuote(spec.directory)}"` : '';
  const choose = spec.save
    ? `choose file name with prompt "${spec.darwinPrompt}" default name "${path.basename(spec.filename || 'scene.js')}"${folder}`
    : `choose file with prompt "${spec.darwinPrompt}" of type ${spec.darwinTypes}${folder}`;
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
  const folder = spec.directory
    ? `$dialog.InitialDirectory = '${spec.directory.replace(/'/g, "''")}'`
    : '';
  const extra = spec.save
    ? `$dialog.FileName = '${path.basename(spec.filename || 'scene.js').replace(/'/g, "''")}'\n$dialog.DefaultExt = 'js'\n$dialog.OverwritePrompt = $true\n${folder}`
    : folder;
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
