export type RhythmNote = {
  id: string;
  lane: number;
  hitAt: number;
  duration: number;
  holdTicksMs?: number[];
  pitch?: number;
  chordId?: string;
  reward?: Readonly<{ kind: 'coin' | 'gem'; amount: number }>;
  status?: 'pending' | 'chord-pending' | 'holding' | 'hit' | 'missed';
};
export type GameState = {
  combo: number;
  score: number;
  status: 'playing' | 'paused' | 'failed';
  failureType: string | null;
  notes: RhythmNote[];
};
export type HitResult = { kind: string; noteId?: string; chordId?: string; points?: number };
export type GameplayTuning = {
  perfectMs: number;
  greatMs: number;
  missMs: number;
  doubleChordMs: number;
  holdReleaseMs: number;
  crownRates: readonly number[];
  perfectParticlesMs: number;
  greatParticlesMs: number;
  perfectVibrationMs: number;
  greatVibrationMs: number;
  missVibrationPattern: readonly number[];
};
export const GAMEPLAY_TUNING: Readonly<GameplayTuning>;
export function scheduleRhythmNotes(
  notes: Array<Omit<RhythmNote, 'hitAt'>>,
  options?: { firstHitAt?: number; stepMs?: number; holdRecoveryMs?: number },
): RhythmNote[];
export function createGameEngine(options: {
  notes: RhythmNote[];
  hitWindowMs?: number;
  tuning?: Partial<GameplayTuning>;
}): {
  tapLane(lane: number, timeMs: number): HitResult;
  pressLane(lane: number, timeMs: number): HitResult;
  releaseLane(lane: number, timeMs: number): HitResult;
  cancelLane(lane: number, timeMs?: number): HitResult;
  advance(timeMs: number): HitResult;
  pause(): HitResult;
  resume(): HitResult;
  reset(): void;
  revive(): void;
  getStageRate(index: number): number;
  getState(): GameState;
};
