// Turns recognised speech into actions. No DOM access, so it can be tested in Node.

const VERBS = new Set(`vacuum hoover mop sweep dust wipe scrub clean wash dry rinse polish tidy
organize organise declutter fold iron hang empty take put pick make change replace water load unload
disinfect sanitize sanitise bleach descale defrost shake beat sort throw toss recycle straighten
restock refill clear squeegee unclog fix feed brush rake mow remove move strip degrease`.split(/\s+/));

// Words that show a verb is being used as one: "wipe the counters", "take out the trash".
const AFTER_VERB = new Set('the my all our every out up down off under away behind'.split(' '));

export const COMMON_ROOMS = ['kitchen', 'bathroom', 'living room', 'bedroom', 'dining room',
  'laundry room', 'hallway', 'garage', 'office', 'entryway', 'basement', 'attic', 'playroom',
  'guest room', 'master bedroom', 'kids room', 'pantry', 'patio', 'balcony', 'porch', 'yard'];

export const normalize = (text) => text.toLowerCase().replace(/[’‘]/g, "'")
  .replace(/[^\p{L}\p{N}'\s]/gu, ' ').replace(/\s+/g, ' ').trim();

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const LEAD_IN = /^(?:(?:and|also|then|um|uh|okay|ok|so|please|next)\s+|(?:i|we|you)(?:'ll)?\s+(?:also\s+)?(?:need|have|want)\s+to\s+|(?:it\s+)?needs?\s+to\s+(?:be\s+)?|add\s+(?!to\b))+/i;

/** Split one dictated sentence into separate chore names. */
export function splitChores(text) {
  const chores = [];
  const pieces = text.replace(/[’‘]/g, "'").split(/[,;:!?\n]+|\.(?=\s|$)|\b(?:and\s+)?then\b/i);
  for (const piece of pieces) {
    const words = piece.trim().replace(LEAD_IN, '').split(/\s+/).filter(Boolean);
    let current = [];
    const flush = () => { if (current.length) chores.push(current); current = []; };
    words.forEach((word, i) => {
      const next = words[i + 1]?.toLowerCase();
      const lower = word.toLowerCase();
      // "wipe the counters and mop" is two chores; "wash and dry the dishes" is one.
      if (lower === 'and' && VERBS.has(next) && current.length >= 2) return flush();
      // Recognisers often leave out commas: "vacuum the rug wipe the counters".
      if (VERBS.has(lower) && AFTER_VERB.has(next) && current.length >= 2
          && VERBS.has(current[0].toLowerCase()) && current.at(-1).toLowerCase() !== 'and') flush();
      current.push(word);
    });
    flush();
  }
  return chores.map((words) => capitalize(words.join(' '))).filter((name) => /[\p{L}\p{N}]/u.test(name));
}

const cleanRoomName = (text) => capitalize(normalize(text).replace(/^(?:the|a|called|named)\s+/, ''));

/** Plan screen: speech adds chores unless the whole phrase is a command. */
export function parsePlan(text, roomNames = []) {
  const said = normalize(text).replace(/^(?:please|okay|ok)\s+/, '');
  if (!said) return null;
  if (/^(?:undo(?: that)?|scratch that|delete that|remove that)$/.test(said)) return { type: 'undo' };
  if (/^(?:start|begin)(?: the)?(?: cleaning| session| timer| clock)?$/.test(said)) return { type: 'start' };
  if (/^stop listening$/.test(said)) return { type: 'stopListening' };

  const known = [...new Set([...roomNames.map(normalize), ...COMMON_ROOMS])].filter(Boolean)
    .sort((a, b) => b.length - a.length);

  let match = said.match(/^(?:add|create|make|new)(?: a| another)?(?: new)? room (.+)$/) || said.match(/^new room (.+)$/);
  if (match) return { type: 'room', name: cleanRoomName(match[1]) };

  match = said.match(/^(?:(?:go|switch|move|change) to |select |open |add )?(?:the )?(.+)$/);
  if (match && known.includes(match[1])) return { type: 'room', name: capitalize(match[1]) };

  const rooms = known.map((name) => escapeRegExp(name).replace(/ /g, '\\s+')).join('|');
  const scoped = text.trim().replace(/[’‘]/g, "'").match(new RegExp(
    `^(?:(?:okay|ok|and|then|now)[,\\s]+)?(?:(?:in|for)\\s+(?:the\\s+|my\\s+)?(${rooms})\\b[\\s,:.]*|(?:the\\s+)?(${rooms})(?:\\s*[:,]\\s*|\\s+(?=needs?\\s+to\\b)))(.+)$`, 'i'));
  if (scoped) {
    const chores = splitChores(scoped[3]);
    if (chores.length) return { type: 'chores', room: cleanRoomName(scoped[1] || scoped[2]), chores };
  }

  const chores = splitChores(text);
  return chores.length ? { type: 'chores', chores } : null;
}

const RUN_COMMANDS = [
  ['finish', /^(?:finish|end|stop)(?: the| this| my)? (?:session|cleaning)$/],
  ['done', /^(?:done|i'm done|im done|all done|that's done|finished|i'm finished|next|next one|next chore|split|lap|complete|completed)$/],
  ['skip', /^skip(?: it| this| that| this one| that one| chore)?$/],
  ['pause', /^(?:pause|hold on|wait|stop)(?: the)?(?: timer| clock)?$/],
  ['resume', /^(?:resume|continue|unpause|start|go|keep going)(?: the)?(?: timer| clock)?$/],
  ['undo', /^(?:undo|undo that|go back|scratch that)$/],
  ['time', /^(?:how long|time|what's the time|how much time)(?: has it been| so far| is it)?$/],
  ['upcoming', /^(?:what's|what is|whats) (?:next|after this|up next)$/],
  ['stopListening', /^stop listening$/],
];

/** Run screen: only short phrases that match a command do anything. */
export function parseRun(text) {
  let said = normalize(text).replace(/^(?:okay|ok|hey|please|and)\s+/, '').replace(/\s+please$/, '');
  // "done done" or "next next" from an impatient speaker counts once.
  said = said.replace(/^(\w+)(?: \1)+$/, '$1');
  const found = RUN_COMMANDS.find(([, pattern]) => pattern.test(said));
  return found ? { type: found[0] } : null;
}
