import assert from "node:assert/strict";
import test from "node:test";

test("the first eight bars deterministically contain thirty melody notes", async () => {
  const { ODE_TO_JOY_NOTES } = await import("../lib/song-chart.mjs");
  const firstEightBars = ODE_TO_JOY_NOTES.filter((note) => note.beat < 32);

  assert.equal(firstEightBars.length, 30);
  assert.deepEqual(firstEightBars.slice(0, 4).map(({ pitch, beat }) => ({ pitch, beat })), [
    { pitch: 64, beat: 0 },
    { pitch: 64, beat: 1 },
    { pitch: 65, beat: 2 },
    { pitch: 67, beat: 3 },
  ]);
});

test("one note table creates a complete four-lane chart with holds and double notes", async () => {
  const { ODE_TO_JOY_CHART, ODE_TO_JOY_NOTES, SONG_END_MS } = await import("../lib/song-chart.mjs");

  assert.ok(ODE_TO_JOY_NOTES.length > 50);
  assert.equal(new Set(ODE_TO_JOY_CHART.map((note) => note.lane)).size, 4);
  assert.ok(ODE_TO_JOY_CHART.filter((note) => note.duration > 0).length >= 3);
  assert.ok(new Set(ODE_TO_JOY_CHART.filter((note) => note.chordId).map((note) => note.chordId)).size >= 3);
  assert.ok(SONG_END_MS > ODE_TO_JOY_CHART.at(-1).hitAt);
});

test("beat conversion keeps the lead-in and 120 BPM timing exact", async () => {
  const { beatToMs } = await import("../lib/song-chart.mjs");

  assert.equal(beatToMs(0), 3000);
  assert.equal(beatToMs(1), 3500);
  assert.equal(beatToMs(8.5), 7250);
});
