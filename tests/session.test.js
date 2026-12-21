import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/session.js';

const rooms = [
  { name: 'Kitchen', chores: [{ id: 'a', name: 'Mop' }, { id: 'b', name: 'Dust' }] },
  { name: 'Empty', chores: [] },
  { name: 'Bath', chores: [{ id: 'c', name: 'Scrub' }] },
];

test('splits exclude paused time', () => {
  let s = S.createSession(rooms, 1000);
  s = S.split(s, 6000);
  s = S.pause(s, 8000);
  assert.equal(S.elapsed(s, 99000), 7000);
  s = S.resume(s, 18000);
  s = S.split(s, 20000);
  assert.deepEqual(s.splits.map((x) => x.ms), [5000, 4000]);
  assert.equal(S.currentItem(s).room, 'Bath');
});

test('undo gives the time back to the chore', () => {
  let s = S.split(S.createSession(rooms, 0), 5000);
  s = S.undoSplit(s);
  assert.equal(S.currentElapsed(s, 7000), 7000);
  assert.equal(S.currentItem(s).name, 'Mop');
});

test('finishing early keeps the rest as not done', () => {
  const s = S.split(S.createSession(rooms, 0), 5000, 'skipped');
  const entry = S.finish(s, 9000);
  assert.equal(entry.totalMs, 9000);
  assert.deepEqual(entry.splits.map((x) => [x.status, x.ms]), [['skipped', 5000], ['not done', 4000], ['not done', 0]]);
});

test('best time ignores skipped and unfinished splits', () => {
  const of = (status, ms) => ({ splits: [{ choreId: 'a', status, ms }] });
  assert.equal(S.bestTime([of('done', 9000), of('skipped', 10), of('done', 7000), of('not done', 5)], 'a'), 7000);
  assert.equal(S.bestTime([], 'a'), null);
});

test('time formats', () => {
  assert.equal(S.formatTime(65000), '1:05');
  assert.equal(S.formatTime(3661000), '1:01:01');
  assert.equal(S.formatDelta(-12000), '0:12 ahead');
  assert.equal(S.spokenTime(61000), '1 minute 1 second');
});
