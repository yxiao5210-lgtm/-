export type GameResources = {
  hearts: number;
  coins: number;
  gems: number;
  best: number;
  heartUpdatedAt: number;
};

export const MAX_HEARTS: number;
export const HEART_REGEN_MS: number;
export function restoreResources(
  saved: Partial<GameResources> | null | undefined,
  now?: number,
): GameResources;
export function spendHeart(resources: GameResources, now?: number): GameResources;
