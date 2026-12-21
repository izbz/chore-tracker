import test from 'node:test';
import assert from 'node:assert/strict';
import { splitChores, parsePlan, parseRun } from '../js/parser.js';

test('splits dictated sentences into chores', () => {
  const cases = {
    'vacuum the rug, wipe the counters and mop': ['Vacuum the rug', 'Wipe the counters', 'Mop'],
    'vacuum the rug wipe the counters and mop the floor': ['Vacuum the rug', 'Wipe the counters', 'Mop the floor'],
    'wipe the sink and taps': ['Wipe the sink and taps'],
    'wash and dry the dishes': ['Wash and dry the dishes'],
    'I need to take out the trash and then clean the oven.': ['Take out the trash', 'Clean the oven'],
    'dust the shelves, and sweep': ['Dust the shelves', 'Sweep'],
    'finish the laundry': ['Finish the laundry'],
    'help Tom clean the garage': ['Help Tom clean the garage'],
    ' , . ': [],
  };
  for (const [said, expected] of Object.entries(cases)) assert.deepEqual(splitChores(said), expected, said);
});

test('plan: rooms', () => {
  assert.deepEqual(parsePlan('add room garage'), { type: 'room', name: 'Garage' });
  assert.deepEqual(parsePlan('Add a room called sun room.'), { type: 'room', name: 'Sun room' });
  assert.deepEqual(parsePlan('go to the kitchen'), { type: 'room', name: 'Kitchen' });
  assert.deepEqual(parsePlan('Living room.'), { type: 'room', name: 'Living room' });
  assert.deepEqual(parsePlan("go to Sam's den", ["Sam's den"]), { type: 'room', name: "Sam's den" });
});

test('plan: chores aimed at a room', () => {
  const kitchen = { type: 'chores', room: 'Kitchen', chores: ['Clean the oven', 'Mop'] };
  assert.deepEqual(parsePlan('in the kitchen, clean the oven and mop'), kitchen);
  assert.deepEqual(parsePlan('In the kitchen clean the oven and mop'), kitchen);
  assert.deepEqual(parsePlan('Kitchen: clean the oven, mop'), kitchen);
  assert.deepEqual(parsePlan('in the kitchen I need to clean the oven and mop'), kitchen);
  assert.deepEqual(parsePlan('clean the kitchen'), { type: 'chores', chores: ['Clean the kitchen'] });
  assert.deepEqual(parsePlan('kitchen sink'), { type: 'chores', chores: ['Kitchen sink'] });
});

test('plan: commands only match whole phrases', () => {
  assert.equal(parsePlan('undo').type, 'undo');
  assert.equal(parsePlan('Start cleaning.').type, 'start');
  assert.equal(parsePlan('start the dishwasher').type, 'chores');
  assert.equal(parsePlan('open the windows').type, 'chores');
  assert.equal(parsePlan('  '), null);
});

test('run: commands', () => {
  const cases = {
    'Done.': 'done', next: 'done', 'done done': 'done', 'okay next': 'done', finished: 'done',
    'skip this one': 'skip', pause: 'pause', 'resume the timer': 'resume', undo: 'undo',
    'how long': 'time', "What's next?": 'upcoming', 'finish session': 'finish',
  };
  for (const [said, type] of Object.entries(cases)) assert.equal(parseRun(said)?.type, type, said);
});

test('run: ordinary talk does nothing', () => {
  for (const said of ['are you done with that', 'the next door neighbour', 'finish', 'I will pause for a bit', ''])
    assert.equal(parseRun(said), null, said);
});
