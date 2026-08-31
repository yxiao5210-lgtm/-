import assert from 'node:assert/strict';
import test from 'node:test';

import {
  SONG_CATALOG,
  createSongProfile,
  getSongsForTab,
  getTotalStars,
  isSongUnlocked,
  selectPlayableSong,
} from '../lib/song-catalog.mjs';

test('migrates the old global best into ode-to-joy and defaults to twinkle', () => {
  const profile = createSongProfile(undefined, 42);

  assert.equal(profile.selectedSongId, 'twinkle');
  assert.deepEqual(profile.songs['ode-to-joy'], { best: 42, stars: 0 });
  assert.deepEqual(
    SONG_CATALOG.map((song) => song.id),
    ['twinkle', 'ode-to-joy', 'canon'],
  );
});

test('unlocks canon only at three historical stars', () => {
  const profile = createSongProfile(
    { songs: { twinkle: { best: 9, stars: 2 }, 'ode-to-joy': { best: 10, stars: 1 } } },
    0,
  );

  assert.equal(getTotalStars(profile), 3);
  assert.equal(isSongUnlocked(profile, 'canon'), true);
  assert.equal(selectPlayableSong(profile, 'missing'), 'twinkle');
});

test('uses the local recommendation order and only shows saved favorites', () => {
  const profile = createSongProfile({ favorites: ['ode-to-joy'] }, 0);

  assert.deepEqual(
    getSongsForTab(profile, 'hot').map((song) => song.id),
    ['canon', 'ode-to-joy', 'twinkle'],
  );
  assert.deepEqual(
    getSongsForTab(profile, 'favorites').map((song) => song.id),
    ['ode-to-joy'],
  );
});
