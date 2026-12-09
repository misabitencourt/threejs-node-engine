/**
 * Undo queue stored on the scene array as `state.actions`.
 * Mouse edits are appended in order. Undo removes the latest one.
 * The queue keeps at most 40 entries; the oldest is dropped.
 * The queue is not part of the saved scene module.
 */

const ACTION_LIMIT = 40;

/**
 * @param {object[] | null | undefined} state
 */
export function ensureActions(state) {
  if (!state || typeof state !== 'object') return [];
  if (!Array.isArray(state.actions)) state.actions = [];
  return state.actions;
}

/**
 * @param {object[] | null | undefined} state
 * @param {object} action
 */
export function pushAction(state, action) {
  const actions = ensureActions(state);
  actions.push(action);
  if (actions.length > ACTION_LIMIT) actions.splice(0, actions.length - ACTION_LIMIT);
}

/**
 * @param {object} def
 * @param {object | null | undefined} entry
 * @param {number[]} position
 */
function writePosition(def, entry, position) {
  const next = position.slice();
  def.position = next;
  if (entry?.position) entry.position = next.slice();
  if (entry?.def && entry.def !== def) entry.def.position = next.slice();
}

/**
 * Restore the snapshot captured when a mouse edit began.
 * @param {object} action
 * @param {object | null | undefined} entry
 */
function restoreAction(action, entry) {
  if (action.mode === 'move') {
    writePosition(action.def, entry, action.position);
    return;
  }

  if (action.mode === 'scale') {
    if (entry) entry.size = action.size.slice();
    writePosition(action.def, entry, action.position);
    if (action.hasSizeDef) {
      const size = Array.isArray(action.sizeDef) ? action.sizeDef.slice() : action.sizeDef;
      action.def.size = size;
      if (entry?.def && entry.def !== action.def) entry.def.size = Array.isArray(size) ? size.slice() : size;
    } else {
      delete action.def.size;
      if (entry?.def) delete entry.def.size;
    }
    return;
  }

  if (action.mode === 'axis') {
    const [x, y, z] = action.root;
    entry?.root?.position?.set(x, y, z);
    writePosition(action.def, entry, action.position);
    return;
  }

  if (action.mode === 'rotate' && entry?.root) {
    const [x, y, z] = action.rotation;
    entry.root.rotation.set(x, y, z);
    if (action.hadRotation) {
      const next = action.rotation.slice();
      action.def.rotation = next;
      if (entry.def && entry.def !== action.def) entry.def.rotation = next.slice();
    } else {
      delete action.def.rotation;
      if (entry.def && entry.def !== action.def) delete entry.def.rotation;
    }
  }
}

/**
 * Drop the latest mouse edit and put that element back.
 * @param {object[] | null | undefined} state
 * @param {Array<object | null> | null | undefined} entries
 * @returns {boolean}
 */
export function undoLastAction(state, entries) {
  const actions = state?.actions;
  if (!Array.isArray(actions) || actions.length === 0) return false;
  const action = actions.pop();
  const index = state.indexOf(action?.def);
  if (index < 0) return true;
  restoreAction(action, entries?.[index]);
  return true;
}
