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

/** @type {{ lastPath: string | null }} */
let config = { lastPath: null };

function writeConfig() {
  writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
}

/** Load preferences, or create an empty config file. */
export function ensureConfig() {
  if (!existsSync(CONFIG_PATH)) {
    config = { lastPath: null };
    writeConfig();
    return config;
  }
  try {
    const parsed = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
    const lastPath = parsed && typeof parsed.lastPath === 'string' ? parsed.lastPath : null;
    config = { lastPath: lastPath || null };
  } catch (error) {
    console.error('[scene-editor] Could not read config.json:', error);
    config = { lastPath: null };
    writeConfig();
  }
  return config;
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
