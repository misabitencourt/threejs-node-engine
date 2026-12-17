/**
 * App preferences in `scene-editor/config.json`.
 * Created on startup when missing. The last opened or saved scene path
 * supplies the starting directory for file dialogs.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONFIG_PATH = path.join(APP_DIR, 'config.json');

export const PROJECT_SETTING_KEYS = [
  'codeEditor',
  'aiCli',
  'spriteEditor',
  'tiled',
  'modeler3d',
];

function emptyProjectSettings() {
  return {
    codeEditor: '',
    aiCli: '',
    spriteEditor: '',
    tiled: '',
    modeler3d: '',
  };
}

/**
 * @param {unknown} raw
 */
function normalizeProjectSettings(raw) {
  const base = emptyProjectSettings();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  for (const key of PROJECT_SETTING_KEYS) {
    if (typeof raw[key] === 'string') base[key] = raw[key];
  }
  return base;
}

/** @type {{ lastPath: string | null, projectSettings: ReturnType<typeof emptyProjectSettings> }} */
let config = { lastPath: null, projectSettings: emptyProjectSettings() };

function writeConfig() {
  writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
}

/** Load preferences, or create an empty config file. */
export function ensureConfig() {
  if (!existsSync(CONFIG_PATH)) {
    config = { lastPath: null, projectSettings: emptyProjectSettings() };
    writeConfig();
    return config;
  }
  try {
    const parsed = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
    const lastPath = parsed && typeof parsed.lastPath === 'string' ? parsed.lastPath : null;
    config = {
      lastPath: lastPath || null,
      projectSettings: normalizeProjectSettings(parsed?.projectSettings),
    };
  } catch (error) {
    console.error('[scene-editor] Could not read config.json:', error);
    config = { lastPath: null, projectSettings: emptyProjectSettings() };
    writeConfig();
  }
  return config;
}

/** Current project settings (external tool commands). */
export function getProjectSettings() {
  return config.projectSettings;
}

/**
 * Update one project setting and persist to config.json.
 * @param {string} key
 * @param {string} value
 */
export function setProjectSetting(key, value) {
  if (!PROJECT_SETTING_KEYS.includes(key)) return false;
  const next = String(value ?? '');
  if (config.projectSettings[key] === next) return false;
  config.projectSettings[key] = next;
  writeConfig();
  return true;
}

/**
 * Copy loaded `editorSettings` onto the stored project settings and persist.
 * @param {unknown} raw
 */
export function adoptProjectSettings(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  config.projectSettings = normalizeProjectSettings(raw);
  writeConfig();
}

/** Directory of the last opened or saved file, if that folder still exists. */
export function getDialogDirectory() {
  if (!config.lastPath) return null;
  const dir = path.dirname(config.lastPath);
  return existsSync(dir) ? dir : null;
}

/**
 * Remember a scene file path and write it to config.json.
 * @param {string} filePath
 */
export function rememberPath(filePath) {
  if (!filePath) return;
  config.lastPath = path.resolve(filePath);
  writeConfig();
}
