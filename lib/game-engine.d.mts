export type RhythmNote = { id: string; lane: number; hitAt: number; duration: number; status?: "pending" | "holding" | "hit" | "missed" };
export type GameState = { combo: number; score: number; status: "playing" | "failed"; notes: RhythmNote[] };
export type HitResult = { kind: string; noteId?: string; points?: number };
export function scheduleRhythmNotes(
  notes: Array<Omit<RhythmNote, "hitAt">>,
  options?: { firstHitAt?: number; stepMs?: number; holdRecoveryMs?: number },
): RhythmNote[];
export function createGameEngine(options: { notes: RhythmNote[]; hitWindowMs?: number }): {
  tapLane(lane: number, timeMs: number): HitResult;
  pressLane(lane: number, timeMs: number): HitResult;
  releaseLane(lane: number, timeMs: number): HitResult;
  advance(timeMs: number): HitResult;
  reset(): void;
  revive(): void;
  getState(): GameState;
};
