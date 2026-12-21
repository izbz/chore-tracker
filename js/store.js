const KEY = 'chore-tracker';

const empty = () => ({ rooms: [], selectedRoomId: null, session: null, history: [], muted: false });

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (!saved || !Array.isArray(saved.rooms) || !Array.isArray(saved.history)) return empty();
    return { ...empty(), ...saved };
  } catch {
    return empty();
  }
}

/** Returns false when the browser refuses to save (private mode, storage full). */
export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
