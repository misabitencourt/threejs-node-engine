/**
 * Load and save a scene file.
 *
 * A scene module is `export const scene` plus `export const sceneConfiguration`.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getDialogDirectory } from './config.js';

const require = createRequire(import.meta.url);
const { version: engineVersion } = require('threejs-node-engine/package.json');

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
 * Scene module the editor can open again.
 * @param {object[]} elements
 * @param {object} configuration
 * @param {object} [editorSettings]
 */
export function serializeScene(elements, configuration, editorSettings) {
  return (
    `export const scene = ${JSON.stringify(elements, null, 2)};\n\n` +
    `export const sceneConfiguration = ${JSON.stringify(configuration ?? {}, null, 2)};\n\n` +
    `export const editorSettings = ${JSON.stringify(editorSettings ?? {}, null, 2)};\n`
  );
}

/**
 * Quote a string as a single-quoted JavaScript literal.
 * @param {string} value
 * @returns {string}
 */
function jsString(value) {
  return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

/**
 * Derive a valid npm package name from a directory path.
 * @param {string} dir
 * @returns {string}
 */
function sanitizePackageName(dir) {
  const base = path.basename(path.resolve(dir)).toLowerCase();
  const cleaned = base.replace(/[^a-z0-9._-]+/g, '-').replace(/^[._-]+|-+$/g, '');
  return cleaned || 'threejs-node-scene';
}

/**
 * Entry module that imports `threejs-node-engine` and runs the saved scene.
 * @param {string} sceneFilename
 * @returns {string}
 */
export function serializeMainFile(sceneFilename) {
  const importPath = jsString(`./${path.basename(sceneFilename)}`);
  return [
    `import { engine } from 'threejs-node-engine';`,
    `import { scene, sceneConfiguration } from ${importPath};`,
    '',
    'await engine.create({',
    '  ...sceneConfiguration,',
    '  window: {',
    '    ...sceneConfiguration?.window,',
    '    gameloop(ctx) {',
    '      const { delta, camera, elements, controls, audio } = ctx;',
    '      // Game tick loop',
    '    },',
    '  },',
    '  elements: scene,',
    '});',
    '',
  ].join('\n');
}

/**
 * Minimal ESM `package.json` with `threejs-node-engine` dependency.
 * @param {string} dir
 * @returns {string}
 */
export function serializePackageJson(dir) {
  const pkg = {
    name: sanitizePackageName(dir),
    version: '0.1.0',
    private: true,
    type: 'module',
    main: './main.js',
    scripts: {
      start: 'node main.js',
    },
    engines: {
      node: '>=18',
    },
    dependencies: {
      'threejs-node-engine': `^${engineVersion}`,
    },
  };
  return `${JSON.stringify(pkg, null, 2)}\n`;
}

/**
 * Ensure `main.js` and `package.json` exist in the scene's directory.
 * Existing files are left untouched.
 * @param {string} sceneFilePath
 * @returns {{ mainCreated: boolean, packageCreated: boolean }}
 */
export function ensureProjectFiles(sceneFilePath) {
  const dir = path.dirname(path.resolve(sceneFilePath));
  const mainPath = path.join(dir, 'main.js');
  const packagePath = path.join(dir, 'package.json');

  let mainCreated = false;
  if (!existsSync(mainPath)) {
    writeFileSync(mainPath, serializeMainFile(sceneFilePath), 'utf8');
    mainCreated = true;
  }

  let packageCreated = false;
  if (!existsSync(packagePath)) {
    writeFileSync(packagePath, serializePackageJson(dir), 'utf8');
    packageCreated = true;
  }

  return { mainCreated, packageCreated };
}

/**
 * Copy `sourceFilePath` into `<sceneDir>/assets/` and return `./assets/<name>`.
 * @param {string} sceneFilePath
 * @param {string} sourceFilePath
 * @returns {string}
 */
export function importAssetFile(sceneFilePath, sourceFilePath) {
  const projectDir = path.dirname(path.resolve(sceneFilePath));
  const assetsDir = path.join(projectDir, 'assets');
  mkdirSync(assetsDir, { recursive: true });
  const src = path.resolve(sourceFilePath);
  const dest = path.join(assetsDir, path.basename(src));
  if (src !== dest) {
    copyFileSync(src, dest);
  }
  return `./${path.relative(projectDir, dest).split(path.sep).join('/')}`;
}

/**
 * Write the scene elements and configuration to a JavaScript file.
 * Adds `.js` when the path has another extension, and creates `main.js`
 * and `package.json` in the same directory if they do not exist yet.
 * @param {string} filePath
 * @param {object[]} elements
 * @param {object} configuration
 * @param {object} [editorSettings]
 * @returns {string} path that was written
 */
export function writeSceneFile(filePath, elements, configuration, editorSettings) {
  const file = ensureSceneJs(filePath);
  writeFileSync(file, serializeScene(elements, configuration, editorSettings), 'utf8');
  ensureProjectFiles(file);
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

/** System dialog for any file. Returns the path, or null if cancelled. */
export function openAnyFileDialog() {
  return openFileDialog({
    title: 'Choose file',
    linuxFilters: ['--file-filter=All files | *'],
    darwinPrompt: 'Choose file',
    darwinTypes: '',
    windowsFilter: 'All files (*.*)|*.*',
  });
}

/** System dialog for an audio file. Returns the path, or null if cancelled. */
export function openAudioDialog() {
  return openFileDialog({
    title: 'Choose audio',
    linuxFilters: [
      '--file-filter=Audio files | *.wav *.mp3 *.ogg *.flac',
      '--file-filter=All files | *',
    ],
    darwinPrompt: 'Choose audio',
    darwinTypes: '{"wav", "mp3", "ogg", "flac", "public.audio"}',
    windowsFilter: 'Audio files (*.wav;*.mp3;*.ogg;*.flac)|*.wav;*.mp3;*.ogg;*.flac|All files (*.*)|*.*',
  });
}

/**
 * @param {string} filePath
 * @returns {Promise<{ elements: object[], configuration: object | null, editorSettings: object | null }>}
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
  return {
    elements: normalizeElements(mod.scene),
    configuration: normalizeConfiguration(mod.sceneConfiguration),
    editorSettings: normalizeEditorSettings(mod.editorSettings),
  };
}

/**
 * @param {unknown} value
 * @param {string} exportName
 * @returns {object | null}
 */
function normalizeOptionalObject(value, exportName) {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Scene file must export const ${exportName} as an object`);
  }
  return value;
}

/**
 * `sceneConfiguration` is optional so a module that only exports `scene` still opens.
 * @param {unknown} value
 * @returns {object | null}
 */
export function normalizeConfiguration(value) {
  return normalizeOptionalObject(value, 'sceneConfiguration');
}

/**
 * `editorSettings` is optional so older scene modules still open.
 * @param {unknown} value
 * @returns {object | null}
 */
export function normalizeEditorSettings(value) {
  return normalizeOptionalObject(value, 'editorSettings');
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
  const typeFilter = spec.darwinTypes ? ` of type ${spec.darwinTypes}` : '';
  const choose = spec.save
    ? `choose file name with prompt "${spec.darwinPrompt}" default name "${path.basename(spec.filename || 'scene.js')}"${folder}`
    : `choose file with prompt "${spec.darwinPrompt}"${typeFilter}${folder}`;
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
