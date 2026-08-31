import assert from 'node:assert/strict';
import test from 'node:test';

test('the first eight bars retain all thirty melody notes', async () => {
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

test('one note table creates a complete four-lane chart with single-press short notes', async () => {
  const { ODE_TO_JOY_CHART, ODE_TO_JOY_NOTES, SONG_END_MS } = await import('../lib/song-chart.mjs');

  assert.ok(ODE_TO_JOY_NOTES.length > 50);
  assert.equal(new Set(ODE_TO_JOY_CHART.map((note) => note.lane)).size, 4);
  assert.ok(ODE_TO_JOY_CHART.filter((note) => note.duration > 0).length >= 3);
  assert.equal(
    ODE_TO_JOY_CHART.some((note) => note.chordId),
    false,
  );
  assert.ok(SONG_END_MS > ODE_TO_JOY_CHART.at(-1).hitAt);
  assert.deepEqual(
    ODE_TO_JOY_CHART.slice(0, 4).map((note) => note.pitch),
    [64, 64, 65, 67],
  );

  const groupedHold = ODE_TO_JOY_CHART.find((note) => note.id === 'tile-13');
  assert.deepEqual(groupedHold.holdTicksMs, [500]);
  assert.equal(groupedHold.duration, 1380);
  assert.equal(
    ODE_TO_JOY_CHART.some((note) => note.id === 'tile-14'),
    false,
  );

  for (const [index, note] of ODE_TO_JOY_CHART.entries()) {
    if (note.duration <= 0) continue;
    const previous = ODE_TO_JOY_CHART[index - 1];
    assert.ok(!previous || previous.lane !== note.lane || note.hitAt - previous.hitAt > 500);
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
  assert.equal(
    chart.some((note) => note.chordId),
    false,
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

test('builds all catalog songs from one note table each without double notes', async () => {
  const { createPerformanceChart, getSongChart, getSongDefinition } =
    await import('../lib/song-chart.mjs');

  for (const id of ['twinkle', 'ode-to-joy', 'canon']) {
    const song = getSongDefinition(id);
    const chart = getSongChart(id);

    assert.equal(song.id, id);
    assert.equal(new Set(chart.map((note) => note.lane)).size, 4);
    assert.ok(chart.filter((note) => note.duration > 0).length >= 3);
    assert.equal(
      chart.some((note) => note.chordId),
      false,
    );
    assert.equal(createPerformanceChart(id).length, chart.length * 4);
    assert.match(song.audio.mp3, new RegExp(`/audio/${id}\\.mp3$`));
  }
});

test('uses the same source onset for every rendered tile and synthesized note', async () => {
  const { getSongChart, getSongDefinition } = await import('../lib/song-chart.mjs');

  for (const id of ['twinkle', 'ode-to-joy', 'canon']) {
    const song = getSongDefinition(id);
    const chartHits = new Set(getSongChart(id).map((note) => note.hitAt));
    const sourceOnsets = song.notes
      .filter((note) => !note.isHoldContinuation)
      .map((note) => song.leadInMs + note.beat * (60_000 / song.bpm));

    assert.ok(sourceOnsets.every((hitAt) => chartHits.has(hitAt)));
  }
});
