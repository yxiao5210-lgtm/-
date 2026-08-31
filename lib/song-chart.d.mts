import type { RhythmNote } from './game-engine.mjs';

export type MelodyNote = Readonly<{
  id: string;
  pitch: number;
  beat: number;
  durationBeats: number;
  velocity: number;
}>;
export const SONG_BPM: number;
export const SONG_LEAD_IN_MS: number;
export const SONG_BEAT_MS: number;
export const ODE_TO_JOY_NOTES: readonly MelodyNote[];
export const ODE_TO_JOY_CHART: readonly RhythmNote[];
export const SONG_END_MS: number;
export function beatToMs(beat: number): number;
export function createPerformanceChart(): Array<RhythmNote & { stage: number }>;
