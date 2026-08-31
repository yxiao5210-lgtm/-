export const SONG_CATALOG = Object.freeze([
  Object.freeze({
    id: 'twinkle',
    title: '小星星',
    source: '传统民谣',
    difficulty: '简单',
    order: 1,
    unlockStars: 0,
    previewMs: 15_000,
  }),
  Object.freeze({
    id: 'ode-to-joy',
    title: '欢乐颂',
    source: '贝多芬主题旋律',
    difficulty: '简单',
    order: 2,
    unlockStars: 0,
    previewMs: 15_000,
  }),
  Object.freeze({
    id: 'canon',
    title: '卡农',
    source: '帕赫贝尔主题旋律',
    difficulty: '普通',
    order: 3,
    unlockStars: 3,
    previewMs: 15_000,
  }),
]);

export const SONG_IDS = Object.freeze(SONG_CATALOG.map((song) => song.id));

const RECOMMENDED_IDS = Object.freeze(['canon', 'ode-to-joy', 'twinkle']);

function asProgress(value) {
  const input = value && typeof value === 'object' ? value : {};
  return {
    best: Math.max(0, Number.isFinite(input.best) ? Math.trunc(input.best) : 0),
    stars: Math.max(0, Math.min(3, Number.isFinite(input.stars) ? Math.trunc(input.stars) : 0)),
  };
}

export function createSongProfile(saved, legacyBest = 0) {
  const input = saved && typeof saved === 'object' ? saved : {};
  const hasSavedSongs = input.songs && typeof input.songs === 'object';
  const songs = Object.fromEntries(
    SONG_IDS.map((id) => {
      const progress = asProgress(hasSavedSongs ? input.songs[id] : undefined);
      return [
        id,
        id === 'ode-to-joy' && !hasSavedSongs
          ? { ...progress, best: Math.max(progress.best, Math.max(0, Math.trunc(legacyBest || 0))) }
          : progress,
      ];
    }),
  );
  const selectedSongId = SONG_IDS.includes(input.selectedSongId) ? input.selectedSongId : 'twinkle';
  return {
    selectedSongId,
    favorites: SONG_IDS.filter(
      (id) => Array.isArray(input.favorites) && input.favorites.includes(id),
    ),
    songs,
  };
}

export function getTotalStars(profile) {
  return SONG_IDS.reduce((total, id) => total + asProgress(profile?.songs?.[id]).stars, 0);
}

export function isSongUnlocked(profile, songId) {
  const song = SONG_CATALOG.find((entry) => entry.id === songId);
  return Boolean(song) && getTotalStars(profile) >= song.unlockStars;
}

export function selectPlayableSong(profile, requestedId) {
  return isSongUnlocked(profile, requestedId) ? requestedId : 'twinkle';
}

export function getSongsForTab(profile, tab) {
  const ids =
    tab === 'hot'
      ? RECOMMENDED_IDS
      : tab === 'favorites'
        ? SONG_IDS.filter((id) => profile?.favorites?.includes(id))
        : SONG_IDS;
  return ids.map((id) => SONG_CATALOG.find((song) => song.id === id));
}
