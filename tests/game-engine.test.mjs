import test from "node:test";
import assert from "node:assert/strict";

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
