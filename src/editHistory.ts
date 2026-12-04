import type { Layer, Project } from './workspace';

export type EditHistory = { present: Project; past: Project[]; future: Project[] };
export type EditHistoryAction =
  | { type: 'commit'; update: (project: Project) => Project }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'replace'; project: Project }
  | { type: 'restore'; state: EditHistory }
  | { type: 'hydrate'; update: (project: Project) => Project };

const HISTORY_LIMIT = 40;

// Documents contain plain records and arrays; key order is not an edit.
function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) return false;
  const left = a as Record<string, unknown>, right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length &&
    keys.every(key => Object.prototype.hasOwnProperty.call(right, key) && equal(left[key], right[key]));
}

function content(layer: Layer) {
  const { locked, visible, muted, solo, ...rest } = layer;
  return rest;
}

function respectsLocks(before: Project, after: Project): boolean {
  const positions = new Map(after.layers.map((layer, index) => [layer.id, index]));
  for (let i = 0; i < before.layers.length; i++) {
    const layer = before.layers[i];
    if (!layer.locked) continue;
    const nextIndex = positions.get(layer.id);
    if (nextIndex === undefined || !equal(content(layer), content(after.layers[nextIndex]))) return false;
    // Only surviving peers count: inserting/deleting unlocked rows may shift an index.
    for (let j = 0; j < before.layers.length; j++) {
      if (j === i) continue;
      const peerIndex = positions.get(before.layers[j].id);
      if (peerIndex !== undefined && (j < i) !== (peerIndex < nextIndex)) return false;
    }
  }
  return true;
}

export function createEditHistory(project: Project): EditHistory {
  return { present: project, past: [], future: [] };
}

/** Updates must be immutable. History retains exact document snapshots, not clones. */
export function editHistoryReducer(state: EditHistory, action: EditHistoryAction): EditHistory {
  switch (action.type) {
    case 'commit': {
      const present = action.update(state.present);
      if (equal(state.present, present) || !respectsLocks(state.present, present)) return state;
      return { present, past: [...state.past, state.present].slice(-HISTORY_LIMIT), future: [] };
    }
    case 'undo': {
      if (!state.past.length) return state;
      return {
        present: state.past[state.past.length - 1],
        past: state.past.slice(0, -1),
        future: [state.present, ...state.future],
      };
    }
    case 'redo': {
      if (!state.future.length) return state;
      return {
        present: state.future[0],
        past: [...state.past, state.present].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
      };
    }
    case 'replace':
      return createEditHistory(action.project);
    case 'restore':
      return action.state;
    case 'hydrate': {
      const hydrate = (project: Project) => {
        const next = action.update(project);
        return equal(project, next) ? project : next;
      };
      const present = hydrate(state.present);
      const past = state.past.map(hydrate), future = state.future.map(hydrate);
      if (present === state.present && past.every((p, i) => p === state.past[i]) &&
        future.every((p, i) => p === state.future[i])) return state;
      return { present, past, future };
    }
  }
}
