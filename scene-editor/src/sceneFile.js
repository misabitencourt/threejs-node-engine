/**
 * Load a scene file into engine element definitions.
 *
 * JSON: an elements array, one element `{ type }`, or an engine config `{ elements }`.
 * JavaScript: the same shapes as `export default` or `export const elements`.
 */
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SCENE_EXTS = new Set(['.json', '.js', '.mjs', '.cjs']);

/**
 * System open-file dialog. Returns the chosen path, or null if cancelled.
 * @returns {string|null}
 */
export function openSceneDialog() {
  if (process.platform === 'linux') return openLinux();
  if (process.platform === 'darwin') return openDarwin();
  if (process.platform === 'win32') return openWindows();
  throw new Error(`No system file dialog for platform ${process.platform}`);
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

function openLinux() {
  const zenity = spawnSync(
    'zenity',
    [
      '--file-selection',
      '--title=Open scene',
      '--file-filter=Scene files (js, json) | *.js *.mjs *.cjs *.json',
      '--file-filter=All files | *',
    ],
    { encoding: 'utf8' },
  );
  if (zenity.error) {
    throw new Error('Could not open the system file dialog (zenity)');
  }
  if (zenity.status !== 0) return null;
  const chosen = zenity.stdout.trim();
  return chosen || null;
}

function openDarwin() {
  const script = [
    'try',
    'POSIX path of (choose file with prompt "Open scene" of type {"js", "mjs", "cjs", "json"})',
    'on error number -128',
    'return ""',
    'end try',
  ].join('\n');
  const result = spawnSync('osascript', ['-e', script], { encoding: 'utf8' });
  if (result.status !== 0) return null;
  const chosen = result.stdout.trim();
  return chosen || null;
}

function openWindows() {
  const ps = `
Add-Type -AssemblyName System.Windows.Forms
$dialog = New-Object System.Windows.Forms.OpenFileDialog
$dialog.Title = 'Open scene'
$dialog.Filter = 'Scene files (*.js;*.json)|*.js;*.mjs;*.cjs;*.json|All files (*.*)|*.*'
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
