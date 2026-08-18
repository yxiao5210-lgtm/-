export const MAX_HEARTS = 10;
export const HEART_REGEN_MS = 5 * 60 * 1000;

const DEFAULT_RESOURCES = {
  hearts: MAX_HEARTS,
  coins: 520,
  gems: 13,
  best: 0,
};

export function restoreResources(saved, now = Date.now()) {
  const restored = { ...DEFAULT_RESOURCES, ...(saved || {}) };
  const isLegacySave = !Number.isFinite(restored.heartUpdatedAt);

  if (isLegacySave) {
    return {
      ...restored,
      hearts: restored.hearts < 1 ? MAX_HEARTS : restored.hearts,
      heartUpdatedAt: now,
    };
  }

  const elapsed = Math.max(0, now - restored.heartUpdatedAt);
  const recovered = Math.floor(elapsed / HEART_REGEN_MS);
  if (recovered < 1 || restored.hearts >= MAX_HEARTS) return restored;

  const hearts = Math.min(MAX_HEARTS, restored.hearts + recovered);
  return {
    ...restored,
    hearts,
    heartUpdatedAt: hearts === MAX_HEARTS
      ? now
      : restored.heartUpdatedAt + recovered * HEART_REGEN_MS,
  };
}

export function spendHeart(resources, now = Date.now()) {
  if (resources.hearts < 1) return resources;
  return {
    ...resources,
    hearts: resources.hearts - 1,
    heartUpdatedAt: resources.hearts >= MAX_HEARTS
      ? now
      : resources.heartUpdatedAt,
  };
}
