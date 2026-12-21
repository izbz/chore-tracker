import { parsePlan, parseRoomReply, parseRun, normalize } from './parser.js';
import * as S from './session.js';
import { load, save } from './store.js';
import { Voice } from './speech.js';

const $ = (id) => document.getElementById(id);
const state = load();
const ui = { view: 'plan', drafts: {}, added: [], openEntry: null, namingRoom: false };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const choreCount = () => state.rooms.reduce((n, room) => n + room.chores.length, 0);
const selectedRoom = () => state.rooms.find((room) => room.id === state.selectedRoomId) ?? null;

// ---------- Drawing helpers ----------

/** Build an element. Text always goes in as text nodes, never as HTML. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === false || value === null || value === undefined) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'value') el.value = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return el;
}

function commit() {
  if (!save(state)) say('This browser is not saving data. Changes will be lost when you close the page.');
  render();
}

function render() {
  const focused = document.activeElement?.id;
  const scroll = document.querySelector('.rooms')?.scrollLeft ?? 0;
  document.body.dataset.view = ui.view;
  $('top').replaceChildren(...header());
  $('main').replaceChildren(...[{ plan: planView, run: runView, history: historyView }[ui.view]()].flat());
  const rooms = document.querySelector('.rooms');
  if (rooms) rooms.scrollLeft = scroll;
  if (focused && document.activeElement?.id !== focused) $(focused)?.focus();
  document.querySelectorAll('.name').forEach(fitHeight);
  tick();
}

function say(message, { aloud = false } = {}) {
  $('feedback').textContent = message;
  if (aloud && voice.on && !state.muted) voice.speak(typeof aloud === 'string' ? aloud : message);
}

function show(view) {
  ui.view = view;
  ui.namingRoom = false;
  $('heard').textContent = '';
  say(hint());
  render();
  scrollTo(0, 0);
}

function hint() {
  if (!Voice.supported) return 'Voice is not available in this browser. Buttons and typing still work.';
  if (ui.view === 'run') return 'Say “done”, “skip”, “pause”, “how long” or “finish session”.';
  if (ui.view === 'history') return 'Voice works on the Plan and cleaning screens.';
  return selectedRoom() ? `Say what ${selectedRoom().name} needs, or “new room”.` : 'Say a room name to begin, such as “kitchen”.';
}

function header() {
  const tab = (view, label) => h('button', {
    class: 'tab', id: `tab-${view}`, type: 'button', 'aria-current': ui.view === view && 'page', onclick: () => show(view),
  }, label);
  return [
    h('h1', {}, 'Chore tracker'),
    state.session ? tab('run', 'Cleaning') : null,
    tab('plan', 'Plan'),
    tab('history', 'History'),
    'speechSynthesis' in window ? h('button', {
      class: 'tab', id: 'mute', type: 'button', 'aria-pressed': String(!state.muted),
      onclick: () => { state.muted = !state.muted; if (state.muted) window.speechSynthesis.cancel(); commit(); },
    }, state.muted ? 'Replies off' : 'Replies on') : null,
  ].filter(Boolean);
}

// ---------- Plan ----------

function selectOrAddRoom(name) {
  const clean = name.trim();
  if (!clean) return null;
  let room = state.rooms.find((r) => normalize(r.name) === normalize(clean));
  const isNew = !room;
  if (isNew) state.rooms.push(room = { id: uid(), name: clean, chores: [] });
  state.selectedRoomId = room.id;
  return { room, isNew };
}

/** Add chores, remembering them (and the room, if it is new) for "undo". */
function addChores(names, room, isNew = false) {
  const chores = names.map((name) => ({ id: uid(), name }));
  room.chores.push(...chores);
  ui.added.push({ choreIds: chores.map((chore) => chore.id), roomId: isNew ? room.id : null });
}

function undoAdd() {
  const last = ui.added.pop();
  if (!last) return 'Nothing to undo.';
  let removed = 0;
  for (const room of state.rooms) {
    const before = room.chores.length;
    room.chores = room.chores.filter((chore) => !last.choreIds.includes(chore.id));
    removed += before - room.chores.length;
  }
  // Take back a new room too, unless other chores have been put in it since.
  const room = state.rooms.find((r) => r.id === last.roomId && !r.chores.length);
  if (room) {
    state.rooms = state.rooms.filter((r) => r !== room);
    if (state.selectedRoomId === room.id) state.selectedRoomId = state.rooms.at(-1)?.id ?? null;
    return `Removed ${room.name}.`;
  }
  return removed ? `Removed ${plural(removed, 'chore')}.` : 'Nothing to undo.';
}

function removeRoom(room) {
  if (room.chores.length && !confirm(`Delete ${room.name} and its ${plural(room.chores.length, 'chore')}?`)) return;
  state.rooms = state.rooms.filter((r) => r !== room);
  state.selectedRoomId = state.rooms[0]?.id ?? null;
  say(`Deleted ${room.name}.`);
  commit();
}

/** Ask for a room name and treat the next thing said as the answer. */
function askForRoom() {
  if (!Voice.supported) return say('Type a name for the new room.');
  voice.start();
  ui.namingRoom = true;
  say('What is the new room called?', { aloud: true });
}

function addForm(id, label, button, onAdd, onEmpty) {
  const input = h('input', {
    id, 'aria-label': label, placeholder: label, autocomplete: 'off', value: ui.drafts[id] ?? '',
    oninput: (e) => { ui.drafts[id] = e.target.value; },
  });
  return h('form', {
    class: 'add',
    onsubmit: (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) {
        input.focus();
        return onEmpty?.();
      }
      ui.drafts[id] = '';
      onAdd(text);
      $(id)?.focus();
    },
  }, input, h('button', { class: 'secondary', type: 'submit' }, button));
}

/** Grow a name field to fit its text in browsers without CSS field-sizing. */
function fitHeight(field) {
  if (CSS.supports('field-sizing', 'content')) return;
  field.style.height = 'auto';
  field.style.height = `${field.scrollHeight + 2}px`;
}

/** A name that is edited in place. An emptied name goes back to what it was. */
function nameField(item, label, onRename) {
  // A textarea, so that long dictated names wrap instead of being cut off.
  return h('textarea', {
    class: 'name', id: `name-${item.id}`, rows: 1, value: item.name, 'aria-label': label, autocomplete: 'off',
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } },
    oninput: (e) => fitHeight(e.target),
    onchange: (e) => {
      item.name = e.target.value.replace(/\s+/g, ' ').trim() || item.name;
      e.target.value = item.name;
      fitHeight(e.target);
      onRename?.(item.name);
      if (!save(state)) say('This browser is not saving data. Changes will be lost when you close the page.');
    },
  });
}

function addRoomFromUi(name) {
  const { room, isNew } = selectOrAddRoom(name);
  ui.namingRoom = false;
  if (isNew) addChores([], room, true);
  say(isNew ? `Added ${room.name}. Now say what it needs.` : `${room.name} selected.`);
  commit();
}

function planView() {
  const room = selectedRoom();
  if (!room) {
    return h('section', { class: 'empty' },
      h('h2', {}, 'Which room needs work?'),
      h('p', {}, 'Tap Speak and say a room, then say everything it needs. Or start with one of these.'),
      h('div', { class: 'suggestions' }, ['Kitchen', 'Bathroom', 'Living room', 'Bedroom'].map((name) =>
        h('button', { class: 'secondary', type: 'button', onclick: () => addRoomFromUi(name) }, name))),
      addForm('new-room', 'Another room', 'Add room', addRoomFromUi, askForRoom));
  }
  const total = choreCount();
  return [h('div', { class: 'plan' },
    h('nav', { class: 'rooms-column', 'aria-label': 'Rooms' },
      h('div', { class: 'rooms' }, state.rooms.map((r) => h('button', {
        class: 'room-tab', id: `room-${r.id}`, type: 'button', 'aria-current': r === room && 'true',
        onclick: () => { state.selectedRoomId = r.id; ui.namingRoom = false; commit(); say(hint()); },
      }, h('span', {}, r.name), h('span', { 'aria-label': plural(r.chores.length, 'chore') }, String(r.chores.length))))),
      addForm('new-room', 'New room', 'Add', addRoomFromUi, askForRoom)),
    h('section', { class: 'room', 'aria-label': room.name },
      h('div', { class: 'row' },
        nameField(room, 'Room name', (name) => { $(`room-${room.id}`).firstChild.textContent = name; }),
        h('button', { class: 'icon', type: 'button', 'aria-label': `Delete ${room.name}`, onclick: () => removeRoom(room) }, '×')),
      room.chores.length ? null : h('p', { class: 'quiet' }, 'Nothing here yet. Try saying “wipe the counters, mop and take out the trash”.'),
      h('ul', { class: 'chores' }, room.chores.map((chore) => {
        const best = S.bestTime(state.history, chore.id);
        return h('li', { class: 'row' },
          nameField(chore, 'Chore name'),
          best === null ? null : h('span', { class: 'best' }, `best ${S.formatTime(best)}`),
          h('button', {
            class: 'icon', type: 'button', 'aria-label': `Delete ${chore.name}`,
            onclick: () => { room.chores = room.chores.filter((c) => c !== chore); say(`Deleted ${chore.name}.`); commit(); },
          }, '×'));
      })),
      addForm('new-chore', 'Type a chore', 'Add chore', (text) => {
        addChores([text], room);
        say(`Added to ${room.name}.`);
        commit();
      }))),
  h('div', { class: 'start' },
    h('button', { class: 'primary', type: 'button', disabled: !total && !state.session, onclick: startSession },
      state.session ? 'Back to cleaning' : 'Start cleaning'),
    h('span', { class: 'quiet' }, state.session ? 'Changes here apply to your next session.'
      : total ? `${plural(total, 'chore')} in ${plural(state.rooms.filter((r) => r.chores.length).length, 'room')}` : 'Add a chore to start the timer.'))];
}

// ---------- Run ----------

const announce = (s) => {
  const item = S.currentItem(s);
  const previous = s.splits.at(-1);
  return previous?.room === item.room ? item.name : `${item.room}. ${item.name}`;
};

function startSession() {
  if (state.session) return show('run');
  if (!choreCount()) return say('Add a chore first, then start.', { aloud: true });
  state.session = S.createSession(state.rooms, Date.now());
  save(state);
  show('run');
  say('Clock started.', { aloud: `Clock started. ${announce(state.session)}` });
}

function finishSession() {
  const entry = { id: uid(), ...S.finish(state.session, Date.now()) };
  const done = entry.splits.filter((x) => x.status === 'done').length;
  state.history.unshift(entry);
  state.session = null;
  ui.openEntry = entry.id;
  save(state);
  show('history');
  say(`Session saved: ${plural(done, 'chore')} in ${S.formatTime(entry.totalMs)}.`,
    { aloud: `Session saved. ${plural(done, 'chore')} in ${S.spokenTime(entry.totalMs)}.` });
}

function runAction(type) {
  const now = Date.now();
  const s = state.session;
  if (!s) return;
  switch (type) {
    case 'done':
    case 'skip': {
      const item = S.currentItem(s);
      state.session = S.split(s, now, type === 'done' ? 'done' : 'skipped');
      if (S.isComplete(state.session)) return finishSession();
      const { ms } = state.session.splits.at(-1);
      say(type === 'done' ? `${item.name}: ${S.formatTime(ms)}` : `Skipped ${item.name}.`, { aloud: `Next, ${announce(state.session)}` });
      break;
    }
    case 'pause':
      state.session = S.pause(s, now);
      say('Paused. Say “resume” to continue.', { aloud: 'Paused' });
      break;
    case 'resume':
      state.session = S.resume(s, now);
      say('Clock running.', { aloud: 'Resumed' });
      break;
    case 'undo': {
      const last = s.splits.at(-1);
      if (!last) return say('There is no split to undo.', { aloud: true });
      state.session = S.undoSplit(s);
      say(`Back to ${last.name}.`, { aloud: true });
      break;
    }
    case 'time':
      return say(`${S.formatTime(S.currentElapsed(s, now))} on this chore, ${S.formatTime(S.elapsed(s, now))} in total.`,
        { aloud: `${S.spokenTime(S.currentElapsed(s, now))} on this chore. ${S.spokenTime(S.elapsed(s, now))} in total.` });
    case 'upcoming': {
      const next = S.nextItem(s);
      return say(next ? `Next: ${next.name} in ${next.room}.` : 'This is the last chore.', { aloud: true });
    }
    case 'finish':
      return finishSession();
  }
  commit();
}

function splitRow(x, history) {
  const best = x.status === 'done' ? S.bestTime(history, x.choreId) : null;
  const delta = best === null ? null : x.ms - best;
  const tone = delta === null || Math.round(delta / 1000) === 0 ? '' : delta < 0 ? 'ahead' : 'behind';
  return h('li', {},
    h('span', {}, x.name), h('span', { class: 'time' }, x.status === 'not done' && !x.ms ? '–' : S.formatTime(x.ms)),
    h('span', { class: 'sub' }, x.room),
    h('span', { class: `sub time ${tone}` }, x.status !== 'done' ? x.status : delta === null ? 'first time' : S.formatDelta(delta)));
}

function runView() {
  const s = state.session;
  if (!s) { ui.view = 'plan'; return planView(); }
  const item = S.currentItem(s);
  const next = S.nextItem(s);
  const paused = s.pausedAt !== null;
  const best = S.bestTime(state.history, item.choreId);
  const control = (type, label, disabled) =>
    h('button', { class: 'secondary', id: `do-${type}`, type: 'button', disabled, onclick: () => runAction(type) }, label);
  return h('div', { class: `run ${paused ? 'paused' : ''}` },
    h('section', { class: 'now', 'aria-label': 'Current chore' },
      h('p', { class: 'where' }, `${item.room} · ${s.splits.length + 1} of ${s.items.length}`),
      h('h2', {}, item.name),
      h('p', { class: 'clock', id: 'split-clock', role: 'timer', 'aria-label': 'Time on this chore' }),
      h('p', { class: 'meta' },
        h('span', {}, paused ? 'Paused at ' : 'Session ', h('b', { id: 'total-clock' })),
        best === null ? null : h('span', {}, 'Best ', h('b', {}, S.formatTime(best)))),
      h('button', { class: 'primary done', id: 'do-done', type: 'button', onclick: () => runAction('done') }, 'Done'),
      h('div', { class: 'controls' },
        paused ? control('resume', 'Resume') : control('pause', 'Pause'),
        control('skip', 'Skip'),
        control('undo', 'Undo', !s.splits.length),
        h('button', {
          class: 'secondary', type: 'button',
          onclick: () => { if (confirm('Finish now? Chores you have not reached are saved as not done.')) finishSession(); },
        }, 'Finish')),
      h('p', { class: 'upnext quiet' }, next ? `Next: ${next.name}${next.room === item.room ? '' : ` in ${next.room}`}` : 'Last chore')),
    h('section', { class: 'splits' },
      h('h3', {}, 'Splits'),
      s.splits.length ? h('ol', {}, [...s.splits].reverse().map((x) => splitRow(x, state.history)))
        : h('p', { class: 'quiet' }, 'Each finished chore lands here with its time.')));
}

function tick() {
  if (ui.view !== 'run' || !state.session || !$('split-clock')) return;
  const now = Date.now();
  $('split-clock').textContent = S.formatTime(S.currentElapsed(state.session, now));
  $('total-clock').textContent = S.formatTime(S.elapsed(state.session, now));
}

// ---------- History ----------

function historyView() {
  if (!state.history.length) {
    return h('section', { class: 'empty' }, h('h2', {}, 'No sessions yet'),
      h('p', {}, 'Finish a cleaning session and its splits are kept here, so you can see where the time goes.'));
  }
  return state.history.map((entry, i) => {
    const done = entry.splits.filter((x) => x.status === 'done').length;
    const date = new Date(entry.startedAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    return h('details', { class: 'entry', open: entry.id === ui.openEntry },
      h('summary', {}, h('span', {}, date, h('span', { class: 'quiet' }, ` · ${done} of ${entry.splits.length} done`)),
        h('span', { class: 'time' }, S.formatTime(entry.totalMs))),
      // Compare each split only with the sessions that came before it.
      h('ol', {}, entry.splits.map((x) => splitRow(x, state.history.slice(i + 1)))),
      h('button', {
        class: 'secondary', type: 'button',
        onclick: () => {
          if (!confirm('Delete this session and its times?')) return;
          state.history = state.history.filter((e) => e !== entry);
          say('Session deleted.');
          commit();
        },
      }, 'Delete session'));
  });
}

// ---------- Voice ----------

function onPlanSpeech(text) {
  const action = ui.namingRoom ? parseRoomReply(text) : parsePlan(text, state.rooms.map((room) => room.name));
  if (!action) return;
  if (action.type === 'askRoom') return askForRoom();
  ui.namingRoom = false;
  if (action.type === 'cancel') return say('No room added.');
  if (action.type === 'stopListening') return voice.stop();
  if (action.type === 'start') return startSession();
  if (action.type === 'undo') {
    say(undoAdd());
    return commit();
  }
  if (action.type === 'room') return addRoomFromUi(action.name);
  if (!action.room && !selectedRoom()) return say('Say a room first, such as “kitchen”.');
  const { room, isNew } = action.room ? selectOrAddRoom(action.room) : { room: selectedRoom(), isNew: false };
  addChores(action.chores, room, isNew);
  say(`Added to ${room.name}: ${action.chores.join(', ')}`);
  commit();
}

function onSpeech(options) {
  $('heard').textContent = `Heard: ${options[0]}`;
  if (ui.view === 'plan') return onPlanSpeech(options[0]);
  if (ui.view === 'history') {
    if (parseRun(options[0])?.type === 'stopListening') return voice.stop();
    return say(hint());
  }
  // The recogniser's second or third guess is often the command that was meant.
  const action = options.map(parseRun).find(Boolean);
  if (!action) return say('Not a command. Try “done”, “skip” or “pause”.');
  if (action.type === 'stopListening') return voice.stop();
  runAction(action.type);
}

const voice = new Voice({
  onText: onSpeech,
  onInterim: (text) => { $('heard').textContent = text; },
  onState: (on, reason) => {
    ui.namingRoom = false;
    $('mic').setAttribute('aria-pressed', String(on));
    $('mic-label').textContent = on ? 'Listening' : 'Speak';
    $('heard').textContent = '';
    say(reason ?? hint());
  },
});

$('mic').disabled = !Voice.supported;
$('mic').addEventListener('click', () => (voice.on ? voice.stop() : voice.start()));

// ---------- Keep the screen awake while the clock runs ----------

let wakeLock = null;
async function updateWakeLock() {
  const wanted = Boolean(state.session) && state.session.pausedAt === null && ui.view === 'run' && !document.hidden;
  if (wanted && !wakeLock && navigator.wakeLock) {
    wakeLock = 'pending';
    wakeLock = await navigator.wakeLock.request('screen').catch(() => null);
    wakeLock?.addEventListener('release', () => { wakeLock = null; });
  } else if (!wanted && wakeLock?.release) {
    wakeLock.release();
  }
}

// Another tab changed the data: take its version rather than overwriting it later.
addEventListener('storage', () => { Object.assign(state, load()); render(); });
document.addEventListener('visibilitychange', tick);
setInterval(() => { tick(); updateWakeLock(); }, 250);

show(state.session ? 'run' : 'plan');
