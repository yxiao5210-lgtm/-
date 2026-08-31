import test from 'node:test';
import assert from 'node:assert/strict';

test('a legacy mobile save with zero hearts is repaired instead of permanently locking play', async () => {
  let resourceModule;
  try {
    resourceModule = await import('../lib/resource-state.mjs');
  } catch {
    resourceModule = undefined;
  }

  assert.equal(typeof resourceModule?.restoreResources, 'function', 'restoreResources must exist');

  const now = 1_700_000_000_000;
  const restored = resourceModule.restoreResources(
    { hearts: 0, coins: 716, gems: 13, best: 98 },
    now,
  );

  assert.equal(restored.hearts, 10);
  assert.equal(restored.heartUpdatedAt, now);
  assert.equal(restored.coins, 716);
});

test('spent hearts regenerate from elapsed real time', async () => {
  const { restoreResources, HEART_REGEN_MS } = await import('../lib/resource-state.mjs');
  const savedAt = 1_700_000_000_000;
  const restored = restoreResources(
    { hearts: 0, coins: 520, gems: 13, best: 0, heartUpdatedAt: savedAt },
    savedAt + HEART_REGEN_MS * 2 + 15_000,
  );

  assert.equal(restored.hearts, 2);
  assert.equal(restored.heartUpdatedAt, savedAt + HEART_REGEN_MS * 2);
});

test('spending a heart starts the recovery clock when the meter was full', async () => {
  const resourceModule = await import('../lib/resource-state.mjs');
  assert.equal(typeof resourceModule.spendHeart, 'function', 'spendHeart must exist');

  const spent = resourceModule.spendHeart(
    { hearts: 10, coins: 520, gems: 13, best: 0, heartUpdatedAt: 10 },
    1_700_000_000_000,
  );

  assert.equal(spent.hearts, 9);
  assert.equal(spent.heartUpdatedAt, 1_700_000_000_000);
});

test('resource recovery handles defaults, caps, and an empty meter safely', async () => {
  const { HEART_REGEN_MS, restoreResources, spendHeart } =
    await import('../lib/resource-state.mjs');
  const now = 1_700_000_000_000;

  assert.deepEqual(restoreResources(undefined, now), {
    hearts: 10,
    coins: 520,
    gems: 13,
    best: 0,
    heartUpdatedAt: now,
  });

  const full = restoreResources(
    { hearts: 9, coins: 1, gems: 2, best: 3, heartUpdatedAt: now - HEART_REGEN_MS * 3 },
    now,
  );
  assert.equal(full.hearts, 10);
  assert.equal(full.heartUpdatedAt, now);

  const partial = { hearts: 4, coins: 1, gems: 2, best: 3, heartUpdatedAt: now - 1 };
  assert.deepEqual(restoreResources(partial, now), partial);
  assert.equal(spendHeart({ ...partial, hearts: 0 }, now).hearts, 0);
  assert.equal(spendHeart(partial, now).heartUpdatedAt, partial.heartUpdatedAt);
});

test('tapping the hittable lane consumes the note and awards combo score', async () => {
  let gameModule;
  try {
    gameModule = await import('../lib/game-engine.mjs');
  } catch {
    gameModule = undefined;
  }

  assert.equal(typeof gameModule?.createGameEngine, 'function', 'createGameEngine must exist');

  const game = gameModule.createGameEngine({
    notes: [{ id: 'n1', lane: 2, hitAt: 1000, duration: 0 }],
    hitWindowMs: 160,
  });
  const result = game.tapLane(2, 1080);

  assert.deepEqual(result, { kind: 'perfect', noteId: 'n1', points: 3 });
  assert.equal(game.getState().combo, 1);
  assert.equal(game.getState().score, 3);
  assert.equal(game.getState().notes[0].status, 'hit');
});

test('letting a note pass the hit window ends the run', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const game = createGameEngine({
    notes: [{ id: 'n1', lane: 0, hitAt: 1000, duration: 0 }],
    hitWindowMs: 160,
  });
  assert.equal(typeof game.advance, 'function', 'advance must exist');

  const result = game.advance(1161);

  assert.deepEqual(result, { kind: 'miss', noteId: 'n1' });
  assert.equal(game.getState().status, 'failed');
  assert.equal(game.getState().combo, 0);
  assert.equal(game.getState().notes[0].status, 'missed');
});

test('holding a long note through its end awards the hold bonus', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const game = createGameEngine({
    notes: [{ id: 'hold', lane: 1, hitAt: 1000, duration: 600 }],
    hitWindowMs: 160,
  });
  assert.equal(typeof game.pressLane, 'function', 'pressLane must exist');
  assert.equal(typeof game.releaseLane, 'function', 'releaseLane must exist');

  assert.deepEqual(game.pressLane(1, 1040), { kind: 'hold-start', noteId: 'hold' });
  assert.deepEqual(game.releaseLane(1, 1600), {
    kind: 'hold-complete',
    noteId: 'hold',
    points: 5,
  });
  assert.equal(game.getState().score, 5);
  assert.equal(game.getState().notes[0].status, 'hit');
});

test('a scheduled long note leaves recovery time before the following note', async () => {
  const gameModule = await import('../lib/game-engine.mjs');
  assert.equal(typeof gameModule.scheduleRhythmNotes, 'function', 'scheduleRhythmNotes must exist');

  const notes = gameModule.scheduleRhythmNotes(
    [
      { id: 'lead', lane: 0, duration: 0 },
      { id: 'hold', lane: 1, duration: 820 },
      { id: 'after', lane: 2, duration: 0 },
    ],
    { firstHitAt: 1500, stepMs: 610, holdRecoveryMs: 300 },
  );

  assert.deepEqual(
    notes.map(({ id, hitAt }) => ({ id, hitAt })),
    [
      { id: 'lead', hitAt: 1500 },
      { id: 'hold', hitAt: 2110 },
      { id: 'after', hitAt: 3230 },
    ],
  );

  const game = gameModule.createGameEngine({ notes, hitWindowMs: 210 });
  game.tapLane(0, 1500);
  assert.deepEqual(game.pressLane(1, 2110), { kind: 'hold-start', noteId: 'hold' });
  assert.deepEqual(game.releaseLane(1, 2930), {
    kind: 'hold-complete',
    noteId: 'hold',
    points: 5,
  });
  assert.deepEqual(game.advance(2931), { kind: 'tick' });
  assert.equal(game.getState().status, 'playing');
});

test('reset restores the original chart after a failed run', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const game = createGameEngine({
    notes: [{ id: 'n1', lane: 3, hitAt: 400, duration: 0 }],
    hitWindowMs: 100,
  });
  assert.equal(typeof game.advance, 'function', 'advance must exist');
  assert.equal(typeof game.reset, 'function', 'reset must exist');
  game.advance(501);

  game.reset();

  assert.equal(game.getState().status, 'playing');
  assert.equal(game.getState().score, 0);
  assert.equal(game.getState().combo, 0);
  assert.equal(game.getState().notes[0].status, 'pending');
});

test('revive resumes from the next pending note without restoring the missed note', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const game = createGameEngine({
    notes: [
      { id: 'missed', lane: 0, hitAt: 400, duration: 0 },
      { id: 'next', lane: 2, hitAt: 1200, duration: 0 },
    ],
    hitWindowMs: 100,
  });
  game.advance(501);
  assert.equal(typeof game.revive, 'function', 'revive must exist');

  game.revive();

  assert.equal(game.getState().status, 'playing');
  assert.equal(game.getState().notes[0].status, 'missed');
  assert.equal(game.getState().notes[1].status, 'pending');
});

test('uses configurable perfect, great, and miss boundaries', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const notes = [{ id: 'n1', lane: 0, hitAt: 1000, duration: 0 }];

  const perfect = createGameEngine({ notes, tuning: { perfectMs: 70, greatMs: 150, missMs: 180 } });
  assert.equal(perfect.tapLane(0, 1070).kind, 'perfect');

  const great = createGameEngine({ notes, tuning: { perfectMs: 70, greatMs: 150, missMs: 180 } });
  assert.equal(great.tapLane(0, 1150).kind, 'great');

  const missed = createGameEngine({ notes, tuning: { perfectMs: 70, greatMs: 150, missMs: 180 } });
  assert.equal(missed.tapLane(0, 1151).kind, 'late');

  const passed = createGameEngine({ notes, tuning: { perfectMs: 70, greatMs: 150, missMs: 180 } });
  assert.equal(passed.advance(1181).kind, 'miss');
  assert.equal(passed.getState().failureType, 'late');
});

test('accepts a late tap until two thirds of the tile has crossed the line', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const notes = [{ id: 'n1', lane: 0, hitAt: 1000, duration: 0 }];

  const boundary = createGameEngine({ notes });
  assert.deepEqual(boundary.tapLane(0, 1300), {
    kind: 'late',
    noteId: 'n1',
    points: 1,
  });
  assert.equal(boundary.getState().status, 'playing');

  const passed = createGameEngine({ notes });
  assert.equal(passed.advance(1300).kind, 'tick');
  assert.equal(passed.advance(1301).kind, 'miss');
  assert.equal(passed.getState().failureType, 'late');
});

test('uses the same late boundary for the head of a long note', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const notes = [{ id: 'hold', lane: 1, hitAt: 1000, duration: 600 }];

  const boundary = createGameEngine({ notes });
  assert.deepEqual(boundary.pressLane(1, 1300), {
    kind: 'hold-start',
    noteId: 'hold',
  });

  const passed = createGameEngine({ notes });
  assert.equal(passed.advance(1301).kind, 'miss');
});

test('pressing an empty lane during an active note fails immediately', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const game = createGameEngine({
    notes: [{ id: 'n1', lane: 1, hitAt: 1000, duration: 0 }],
  });

  assert.deepEqual(game.tapLane(0, 1000), {
    kind: 'miss',
    noteId: 'n1',
  });
  assert.equal(game.getState().status, 'failed');
  assert.equal(game.getState().failureType, 'wrong-lane');
});

test('completes a double note in either lane order at the chord boundary', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const notes = [
    { id: 'left', lane: 0, hitAt: 1000, duration: 0, chordId: 'c1' },
    { id: 'right', lane: 3, hitAt: 1000, duration: 0, chordId: 'c1' },
  ];
  for (const [first, second] of [
    [0, 3],
    [3, 0],
  ]) {
    const game = createGameEngine({ notes });
    assert.deepEqual(game.tapLane(first, 1000), {
      kind: 'chord-pending',
      noteId: first === 0 ? 'left' : 'right',
      chordId: 'c1',
    });
    const result = game.tapLane(second, 1120);
    assert.equal(result.kind, 'great');
    assert.equal(result.points, 4);
    assert.equal(
      game.getState().notes.every((note) => note.status === 'hit'),
      true,
    );
  }
});

test('fails when the second lane of a double note misses its window', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const game = createGameEngine({
    notes: [
      { id: 'left', lane: 0, hitAt: 1000, duration: 0, chordId: 'c1' },
      { id: 'right', lane: 3, hitAt: 1000, duration: 0, chordId: 'c1' },
    ],
  });
  game.tapLane(0, 1000);

  assert.equal(game.advance(1121).kind, 'miss');
  assert.equal(game.getState().failureType, 'missing-chord');
});

test('fails a double note when its second press arrives after 120ms', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const game = createGameEngine({
    notes: [
      { id: 'left', lane: 0, hitAt: 1000, duration: 0, chordId: 'c1' },
      { id: 'right', lane: 3, hitAt: 1000, duration: 0, chordId: 'c1' },
    ],
  });
  game.tapLane(0, 1000);

  assert.equal(game.tapLane(3, 1121).kind, 'miss');
  assert.equal(game.getState().failureType, 'missing-chord');
});

test('uses the hold release tolerance and fails cancelled holds', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const note = [{ id: 'hold', lane: 1, hitAt: 1000, duration: 600 }];
  const boundary = createGameEngine({ notes: note, tuning: { holdReleaseMs: 120 } });
  boundary.pressLane(1, 1000);
  assert.equal(boundary.releaseLane(1, 1480).kind, 'hold-complete');

  const early = createGameEngine({ notes: note, tuning: { holdReleaseMs: 120 } });
  early.pressLane(1, 1000);
  assert.equal(early.releaseLane(1, 1479).kind, 'miss');
  assert.equal(early.getState().failureType, 'hold-released-early');

  const cancelled = createGameEngine({ notes: note });
  cancelled.pressLane(1, 1000);
  assert.equal(cancelled.cancelLane(1, 1200).kind, 'miss');
  assert.equal(cancelled.getState().failureType, 'input-cancelled');
});

test('ignores scoring input after failure', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const game = createGameEngine({
    notes: [
      { id: 'missed', lane: 0, hitAt: 1000, duration: 0 },
      { id: 'next', lane: 1, hitAt: 1500, duration: 0 },
    ],
  });
  game.tapLane(3, 1000);

  assert.equal(game.tapLane(1, 1500).kind, 'idle');
  assert.equal(game.getState().score, 0);
});

test('pauses judgement and resumes without consuming notes', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const game = createGameEngine({
    notes: [{ id: 'n1', lane: 0, hitAt: 1000, duration: 0 }],
  });

  assert.equal(game.pause().kind, 'paused');
  assert.equal(game.advance(5000).kind, 'idle');
  assert.equal(game.getState().notes[0].status, 'pending');
  assert.equal(game.resume().kind, 'resumed');
  assert.equal(game.tapLane(0, 1000).kind, 'perfect');
});

test('completes a held note once its tail crosses the line', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const game = createGameEngine({
    notes: [{ id: 'hold', lane: 2, hitAt: 1000, duration: 600 }],
  });
  game.pressLane(2, 1000);

  assert.deepEqual(game.advance(1600), {
    kind: 'hold-complete',
    noteId: 'hold',
    points: 5,
  });
  assert.equal(game.getState().score, 5);
});

test('returns the configured crown speed and clamps invalid indexes', async () => {
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  const game = createGameEngine({ notes: [], tuning: { crownRates: [1.1, 1.2, 1.3] } });

  assert.deepEqual([-1, 0, 1, 2, 9].map(game.getStageRate), [1.1, 1.1, 1.2, 1.3, 1.3]);
});
