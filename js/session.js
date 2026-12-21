// Clock and splits. All times come from timestamps, so reloads and sleeping tabs lose nothing.

export function createSession(rooms, now) {
  const items = rooms.flatMap((room) =>
    room.chores.map((chore) => ({ choreId: chore.id, name: chore.name, room: room.name })));
  return { startedAt: now, pausedAt: null, pausedMs: 0, items, splits: [] };
}

export const elapsed = (s, now) => Math.max(0, (s.pausedAt ?? now) - s.startedAt - s.pausedMs);
export const lastSplitAt = (s) => s.splits.at(-1)?.at ?? 0;
export const currentElapsed = (s, now) => Math.max(0, elapsed(s, now) - lastSplitAt(s));
export const currentItem = (s) => s.items[s.splits.length] ?? null;
export const nextItem = (s) => s.items[s.splits.length + 1] ?? null;
export const isComplete = (s) => s.splits.length >= s.items.length;

export function split(s, now, status = 'done') {
  const item = currentItem(s);
  if (!item) return s;
  const at = Math.max(lastSplitAt(s), elapsed(s, now));
  return { ...s, splits: [...s.splits, { ...item, status, ms: at - lastSplitAt(s), at }] };
}

export const undoSplit = (s) => ({ ...s, splits: s.splits.slice(0, -1) });
export const pause = (s, now) => (s.pausedAt === null ? { ...s, pausedAt: now } : s);
export const resume = (s, now) => (s.pausedAt === null ? s
  : { ...s, pausedAt: null, pausedMs: s.pausedMs + Math.max(0, now - s.pausedAt) });

/** Close the session. Chores not reached are kept in the record as "not done". */
export function finish(s, now) {
  let closed = s;
  const totalMs = isComplete(s) ? lastSplitAt(s) : Math.max(lastSplitAt(s), elapsed(s, now));
  while (!isComplete(closed)) closed = split(closed, now, 'not done');
  return { startedAt: s.startedAt, totalMs, splits: closed.splits };
}

/** Fastest completed split for a chore, or null if it has never been finished. */
export function bestTime(history, choreId) {
  const times = history.flatMap((entry) => entry.splits)
    .filter((x) => x.choreId === choreId && x.status === 'done').map((x) => x.ms);
  return times.length ? Math.min(...times) : null;
}

export function formatTime(ms) {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function formatDelta(ms) {
  const seconds = Math.round(ms / 1000);
  if (seconds === 0) return 'same as best';
  return `${formatTime(Math.abs(seconds) * 1000)} ${seconds < 0 ? 'ahead' : 'behind'}`;
}

export function spokenTime(ms) {
  const total = Math.floor(ms / 1000);
  const parts = [[Math.floor(total / 3600), 'hour'], [Math.floor((total % 3600) / 60), 'minute'], [total % 60, 'second']]
    .filter(([n]) => n).map(([n, unit]) => `${n} ${unit}${n === 1 ? '' : 's'}`);
  return parts.join(' ') || '0 seconds';
}
