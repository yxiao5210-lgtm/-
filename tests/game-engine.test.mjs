import test from "node:test";
import assert from "node:assert/strict";

test("a legacy mobile save with zero hearts is repaired instead of permanently locking play", async () => {
  let resourceModule;
  try {
    resourceModule = await import("../lib/resource-state.mjs");
  } catch {
    resourceModule = undefined;
  }

  assert.equal(typeof resourceModule?.restoreResources, "function", "restoreResources must exist");

  const now = 1_700_000_000_000;
  const restored = resourceModule.restoreResources(
    { hearts: 0, coins: 716, gems: 13, best: 98 },
    now,
  );

  assert.equal(restored.hearts, 10);
  assert.equal(restored.heartUpdatedAt, now);
  assert.equal(restored.coins, 716);
});

test("spent hearts regenerate from elapsed real time", async () => {
  const { restoreResources, HEART_REGEN_MS } = await import("../lib/resource-state.mjs");
  const savedAt = 1_700_000_000_000;
  const restored = restoreResources(
    { hearts: 0, coins: 520, gems: 13, best: 0, heartUpdatedAt: savedAt },
    savedAt + HEART_REGEN_MS * 2 + 15_000,
  );

  assert.equal(restored.hearts, 2);
  assert.equal(restored.heartUpdatedAt, savedAt + HEART_REGEN_MS * 2);
});

test("spending a heart starts the recovery clock when the meter was full", async () => {
  const resourceModule = await import("../lib/resource-state.mjs");
  assert.equal(typeof resourceModule.spendHeart, "function", "spendHeart must exist");

  const spent = resourceModule.spendHeart(
    { hearts: 10, coins: 520, gems: 13, best: 0, heartUpdatedAt: 10 },
    1_700_000_000_000,
  );

  assert.equal(spent.hearts, 9);
  assert.equal(spent.heartUpdatedAt, 1_700_000_000_000);
});

test("tapping the hittable lane consumes the note and awards combo score", async () => {
  let gameModule;
  try {
    gameModule = await import("../lib/game-engine.mjs");
  } catch {
    gameModule = undefined;
  }

  assert.equal(typeof gameModule?.createGameEngine, "function", "createGameEngine must exist");

  const game = gameModule.createGameEngine({
    notes: [{ id: "n1", lane: 2, hitAt: 1000, duration: 0 }],
    hitWindowMs: 160,
  });
  const result = game.tapLane(2, 1080);

  assert.deepEqual(result, { kind: "perfect", noteId: "n1", points: 3 });
  assert.equal(game.getState().combo, 1);
  assert.equal(game.getState().score, 3);
  assert.equal(game.getState().notes[0].status, "hit");
});

test("letting a note pass the hit window ends the run", async () => {
  const { createGameEngine } = await import("../lib/game-engine.mjs");
  const game = createGameEngine({
    notes: [{ id: "n1", lane: 0, hitAt: 1000, duration: 0 }],
    hitWindowMs: 160,
  });
  assert.equal(typeof game.advance, "function", "advance must exist");

  const result = game.advance(1161);

  assert.deepEqual(result, { kind: "miss", noteId: "n1" });
  assert.equal(game.getState().status, "failed");
  assert.equal(game.getState().combo, 0);
  assert.equal(game.getState().notes[0].status, "missed");
});

test("holding a long note through its end awards the hold bonus", async () => {
  const { createGameEngine } = await import("../lib/game-engine.mjs");
  const game = createGameEngine({
    notes: [{ id: "hold", lane: 1, hitAt: 1000, duration: 600 }],
    hitWindowMs: 160,
  });
  assert.equal(typeof game.pressLane, "function", "pressLane must exist");
  assert.equal(typeof game.releaseLane, "function", "releaseLane must exist");

  assert.deepEqual(game.pressLane(1, 1040), { kind: "hold-start", noteId: "hold" });
  assert.deepEqual(game.releaseLane(1, 1600), {
    kind: "hold-complete",
    noteId: "hold",
    points: 5,
  });
  assert.equal(game.getState().score, 5);
  assert.equal(game.getState().notes[0].status, "hit");
});

test("a scheduled long note leaves recovery time before the following note", async () => {
  const gameModule = await import("../lib/game-engine.mjs");
  assert.equal(
    typeof gameModule.scheduleRhythmNotes,
    "function",
    "scheduleRhythmNotes must exist",
  );

  const notes = gameModule.scheduleRhythmNotes(
    [
      { id: "lead", lane: 0, duration: 0 },
      { id: "hold", lane: 1, duration: 820 },
      { id: "after", lane: 2, duration: 0 },
    ],
    { firstHitAt: 1500, stepMs: 610, holdRecoveryMs: 300 },
  );

  assert.deepEqual(
    notes.map(({ id, hitAt }) => ({ id, hitAt })),
    [
      { id: "lead", hitAt: 1500 },
      { id: "hold", hitAt: 2110 },
      { id: "after", hitAt: 3230 },
    ],
  );

  const game = gameModule.createGameEngine({ notes, hitWindowMs: 210 });
  game.tapLane(0, 1500);
  assert.deepEqual(game.pressLane(1, 2110), { kind: "hold-start", noteId: "hold" });
  assert.deepEqual(game.releaseLane(1, 2930), {
    kind: "hold-complete",
    noteId: "hold",
    points: 5,
  });
  assert.deepEqual(game.advance(2931), { kind: "tick" });
  assert.equal(game.getState().status, "playing");
});

test("reset restores the original chart after a failed run", async () => {
  const { createGameEngine } = await import("../lib/game-engine.mjs");
  const game = createGameEngine({
    notes: [{ id: "n1", lane: 3, hitAt: 400, duration: 0 }],
    hitWindowMs: 100,
  });
  assert.equal(typeof game.advance, "function", "advance must exist");
  assert.equal(typeof game.reset, "function", "reset must exist");
  game.advance(501);

  game.reset();

  assert.equal(game.getState().status, "playing");
  assert.equal(game.getState().score, 0);
  assert.equal(game.getState().combo, 0);
  assert.equal(game.getState().notes[0].status, "pending");
});

test("revive resumes from the next pending note without restoring the missed note", async () => {
  const { createGameEngine } = await import("../lib/game-engine.mjs");
  const game = createGameEngine({
    notes: [
      { id: "missed", lane: 0, hitAt: 400, duration: 0 },
      { id: "next", lane: 2, hitAt: 1200, duration: 0 },
    ],
    hitWindowMs: 100,
  });
  game.advance(501);
  assert.equal(typeof game.revive, "function", "revive must exist");

  game.revive();

  assert.equal(game.getState().status, "playing");
  assert.equal(game.getState().notes[0].status, "missed");
  assert.equal(game.getState().notes[1].status, "pending");
});
