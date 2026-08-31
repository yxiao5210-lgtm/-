import assert from 'node:assert/strict';
import test from 'node:test';

test('the first eight bars deterministically contain thirty melody notes', async () => {
  const { ODE_TO_JOY_NOTES } = await import('../lib/song-chart.mjs');
  const firstEightBars = ODE_TO_JOY_NOTES.filter((note) => note.beat < 32);

  assert.equal(firstEightBars.length, 30);
  assert.deepEqual(
    firstEightBars.slice(0, 4).map(({ pitch, beat }) => ({ pitch, beat })),
    [
      { pitch: 64, beat: 0 },
      { pitch: 64, beat: 1 },
      { pitch: 65, beat: 2 },
      { pitch: 67, beat: 3 },
    ],
  );
});

test('one note table creates a complete four-lane chart with holds and double notes', async () => {
  const { ODE_TO_JOY_CHART, ODE_TO_JOY_NOTES, SONG_END_MS } = await import('../lib/song-chart.mjs');

  assert.ok(ODE_TO_JOY_NOTES.length > 50);
  assert.equal(new Set(ODE_TO_JOY_CHART.map((note) => note.lane)).size, 4);
  assert.ok(ODE_TO_JOY_CHART.filter((note) => note.duration > 0).length >= 3);
  assert.ok(
    new Set(ODE_TO_JOY_CHART.filter((note) => note.chordId).map((note) => note.chordId)).size >= 3,
  );
  assert.ok(SONG_END_MS > ODE_TO_JOY_CHART.at(-1).hitAt);
  assert.deepEqual(
    ODE_TO_JOY_CHART.slice(0, 4).map((note) => note.pitch),
    [64, 64, 65, 67],
  );

  for (const [index, note] of ODE_TO_JOY_CHART.entries()) {
    if (note.duration <= 0) continue;
    const next = ODE_TO_JOY_CHART.slice(index + 1).find(
      (candidate) => candidate.hitAt > note.hitAt,
    );
    assert.ok(!next || next.hitAt - (note.hitAt + note.duration) >= 120);
  }
});

test('beat conversion keeps the lead-in and 120 BPM timing exact', async () => {
  const { beatToMs } = await import('../lib/song-chart.mjs');

  assert.equal(beatToMs(0), 3000);
  assert.equal(beatToMs(1), 3500);
  assert.equal(beatToMs(8.5), 7250);
});

test('builds a main round followed by three isolated crown rounds', async () => {
  const { createPerformanceChart, ODE_TO_JOY_CHART, SONG_END_MS } =
    await import('../lib/song-chart.mjs');

  const chart = createPerformanceChart();

  assert.equal(chart.length, ODE_TO_JOY_CHART.length * 4);
  assert.deepEqual([...new Set(chart.map((note) => note.stage))], [0, 1, 2, 3]);
  assert.equal(chart[ODE_TO_JOY_CHART.length].hitAt, ODE_TO_JOY_CHART[0].hitAt + SONG_END_MS);
  const firstChordIndex = ODE_TO_JOY_CHART.findIndex((note) => note.chordId);
  assert.notEqual(
    chart[firstChordIndex].chordId,
    chart[firstChordIndex + ODE_TO_JOY_CHART.length].chordId,
  );
});

test('ends the main round with the recorded coin and diamond bonus run', async () => {
  const { createPerformanceChart } = await import('../lib/song-chart.mjs');
  const chart = createPerformanceChart();
  const rewards = chart.filter((note) => note.reward);

  assert.equal(rewards.length, 7);
  assert.ok(rewards.every((note) => note.stage === 0 && note.duration === 0));
  assert.equal(
    rewards
      .filter((note) => note.reward.kind === 'coin')
      .reduce((sum, note) => sum + note.reward.amount, 0),
    300,
  );
  assert.equal(
    rewards
      .filter((note) => note.reward.kind === 'gem')
      .reduce((sum, note) => sum + note.reward.amount, 0),
    5,
  );
});
