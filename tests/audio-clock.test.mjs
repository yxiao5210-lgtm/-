import assert from 'node:assert/strict';
import test from 'node:test';

test('maps audio time to song time and preserves position across pause and rate changes', async () => {
  const { createAudioClock } = await import('../lib/audio-clock.mjs');
  let now = 10;
  const clock = createAudioClock({ now: () => now });

  clock.start(5000, 1);
  now = 11;
  assert.equal(clock.songTime(), 6000);
  clock.pause();
  now = 20;
  assert.equal(clock.songTime(), 6000);
  clock.setPlaybackRate(1.5);
  clock.resume();
  now = 22;
  assert.equal(clock.songTime(), 9000);
});

test('reanchors after audio context reconstruction and classifies drift', async () => {
  const { createAudioClock } = await import('../lib/audio-clock.mjs');
  let now = 4;
  const clock = createAudioClock({ now: () => now });
  clock.start(1000);
  now = 5;

  assert.deepEqual(clock.calibrate(1970), { kind: 'stable', driftMs: 30 });
  assert.deepEqual(clock.calibrate(1900), { kind: 'visual', driftMs: 100 });
  assert.deepEqual(clock.calibrate(1750), { kind: 'seek', driftMs: 250 });
  assert.equal(clock.songTime(), 1750);
  clock.reanchor(6000);
  now = 6;
  assert.equal(clock.songTime(), 7000);
});

test('audio loading falls back from encoded sources to synth then silent practice', async () => {
  const { loadAudioWithFallback } = await import('../lib/audio-clock.mjs');
  const attempts = [];
  const decoded = await loadAudioWithFallback({
    sources: ['song.mp3', 'song.ogg'],
    decode: async (source) => {
      attempts.push(source);
      if (source.endsWith('.mp3')) throw new Error('decode failed');
      return { duration: 30 };
    },
    synthAvailable: true,
  });
  assert.deepEqual(attempts, ['song.mp3', 'song.ogg']);
  assert.equal(decoded.mode, 'buffer');

  const synth = await loadAudioWithFallback({
    sources: ['bad.mp3'],
    decode: async () => {
      throw new Error('bad');
    },
    synthAvailable: true,
  });
  assert.equal(synth.mode, 'synth');
  assert.match(synth.reason, /bad/);

  const silent = await loadAudioWithFallback({
    sources: [],
    decode: async () => null,
    synthAvailable: false,
  });
  assert.equal(silent.mode, 'silent-practice');
});

test('requests a second sound gesture only after the unlock grace period', async () => {
  const { needsSoundGesture } = await import('../lib/audio-clock.mjs');

  assert.equal(needsSoundGesture('running', 900), false);
  assert.equal(needsSoundGesture('suspended', 500), false);
  assert.equal(needsSoundGesture('suspended', 501), true);
});

test('enters interactive play one miss window before countdown target', async () => {
  const { shouldEnterPlay } = await import('../lib/audio-clock.mjs');

  assert.equal(shouldEnterPlay(181, 180), false);
  assert.equal(shouldEnterPlay(180, 180), true);
  assert.equal(shouldEnterPlay(-1, 180), true);
});

test('calculates weighted boot progress and identifies an eight-second timeout', async () => {
  const { getBootProgress, classifyPreloadFailure } = await import('../lib/audio-clock.mjs');

  assert.equal(getBootProgress(new Set(['storage', 'ui', 'catalog'])), 55);
  assert.equal(getBootProgress(new Set(['storage', 'ui', 'catalog', 'audio', 'ready'])), 100);
  assert.deepEqual(classifyPreloadFailure(new Error('加载超时 /audio/twinkle.mp3')), {
    kind: 'timeout',
    retryable: true,
  });
});
