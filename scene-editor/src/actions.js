/**
 * Undo queue stored on the scene array as `state.actions`.
 * Mouse edits are appended in order. Undo removes the latest one and
 * keeps it on `state.redo` so Ctrl+Y can apply it again.
 * A new edit clears redo. Each queue keeps at most 40 entries; the oldest is dropped.
 * Neither queue is part of the saved scene module.
 */

const ACTION_LIMIT = 40;

/**
 * @param {object[] | null | undefined} state
 */
export function ensureActions(state) {
  if (!state || typeof state !== 'object') return [];
  if (!Array.isArray(state.actions)) state.actions = [];
  if (!Array.isArray(state.redo)) state.redo = [];
  return state.actions;
}

/**
 * @param {object[]} actions
 */
function cap(actions) {
  if (actions.length > ACTION_LIMIT) actions.splice(0, actions.length - ACTION_LIMIT);
}

/**
 * @param {object[] | null | undefined} state
 * @param {object} action
 */
export function pushAction(state, action) {
  const actions = ensureActions(state);
  actions.push(action);
  cap(actions);
  state.redo = [];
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
 * Put one before/after pose onto the element.
 * @param {object} action
 * @param {object | null | undefined} pose
 * @param {object | null | undefined} entry
 */
function applyPose(action, pose, entry) {
  if (!pose) return;
  if (action.mode === 'move') {
    writePosition(action.def, entry, pose.position);
    return;
  }

  if (action.mode === 'scale') {
    if (entry && Array.isArray(pose.size)) entry.size = pose.size.slice();
    writePosition(action.def, entry, pose.position);
    if (pose.hasSizeDef) {
      const size = Array.isArray(pose.sizeDef) ? pose.sizeDef.slice() : pose.sizeDef;
      action.def.size = size;
      if (entry?.def && entry.def !== action.def) entry.def.size = Array.isArray(size) ? size.slice() : size;
    } else {
      delete action.def.size;
      if (entry?.def) delete entry.def.size;
    }
    return;
  }

  if (action.mode === 'axis') {
    const [x, y, z] = pose.root;
    entry?.root?.position?.set(x, y, z);
    writePosition(action.def, entry, pose.position);
    return;
  }

  if (action.mode === 'rotate' && entry?.root && Array.isArray(pose.rotation)) {
    const [x, y, z] = pose.rotation;
    entry.root.rotation.set(x, y, z);
    if (pose.hadRotation) {
      const next = pose.rotation.slice();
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
 * The edit stays on `state.redo`.
 * @param {object[] | null | undefined} state
 * @param {Array<object | null> | null | undefined} entries
 * @returns {boolean}
 */
export function undoLastAction(state, entries) {
  const actions = state?.actions;
  if (!Array.isArray(actions) || actions.length === 0) return false;
  const action = actions.pop();
  ensureActions(state);
  const redo = state.redo;
  redo.push(action);
  cap(redo);
  const index = state.indexOf(action?.def);
  if (index < 0) return true;
  applyPose(action, action.before, entries?.[index]);
  return true;
}

/**
 * Reapply the latest undone mouse edit.
 * @param {object[] | null | undefined} state
 * @param {Array<object | null> | null | undefined} entries
 * @returns {boolean}
 */
export function redoLastAction(state, entries) {
  const redo = state?.redo;
  if (!Array.isArray(redo) || redo.length === 0) return false;
  const action = redo.pop();
  const actions = ensureActions(state);
  actions.push(action);
  cap(actions);
  const index = state.indexOf(action?.def);
  if (index < 0) return true;
  applyPose(action, action.after, entries?.[index]);
  return true;
}
