import test from 'node:test';
import assert from 'node:assert/strict';
import { splitChores, parsePlan, parseRoomReply, parseRun } from '../js/parser.js';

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

test('plan: new room prompt', () => {
  for (const said of ['new room', 'New room.', 'add room', 'add a room', 'add a new room', 'another room', 'create a new room', 'make a new room'])
    assert.deepEqual(parsePlan(said), { type: 'askRoom' }, said);
  const sunRoom = { type: 'chores', room: 'Sun room', chores: ['Vacuum the rug', 'Dust'] };
  assert.deepEqual(parsePlan('new room sun room, vacuum the rug and dust'), sunRoom);
  assert.deepEqual(parsePlan('new room called sun room vacuum the rug and dust'), sunRoom);
  assert.deepEqual(parsePlan('add room sun room needs to vacuum the rug, dust'), sunRoom);
  assert.equal(parsePlan('make room for the boxes').type, 'chores');
  assert.equal(parsePlan('add room freshener').type, 'room');
});

test('plan: reply to the new room prompt', () => {
  for (const said of ['sun room', 'Sun room.', 'the sun room', "it's called sun room", 'call it sun room', 'new room sun room'])
    assert.deepEqual(parseRoomReply(said), { type: 'room', name: 'Sun room' }, said);
  assert.deepEqual(parseRoomReply('sun room, sweep'), { type: 'chores', room: 'Sun room', chores: ['Sweep'] });
  assert.deepEqual(parseRoomReply('Wash room'), { type: 'room', name: 'Wash room' });
  assert.equal(parseRoomReply('never mind').type, 'cancel');
  assert.equal(parseRoomReply('new room').type, 'askRoom');
  assert.equal(parseRoomReply('stop listening').type, 'stopListening');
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
