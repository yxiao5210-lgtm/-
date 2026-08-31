export type AudioMode = 'buffer' | 'synth' | 'silent-practice';
export function createAudioClock(options?: { now?: () => number }): {
  start(songTimeMs?: number, rate?: number): void;
  pause(): number;
  resume(): number;
  seek(songTimeMs: number): void;
  reanchor(songTimeMs: number): void;
  setPlaybackRate(rate: number): void;
  songTime(): number;
  calibrate(mediaSongTime: number): { kind: 'stable' | 'visual' | 'seek'; driftMs: number };
  getState(): {
    anchorSongTime: number;
    anchorAudioClock: number;
    playbackRate: number;
    running: boolean;
  };
};
export function loadAudioWithFallback<T>(options: {
  sources: readonly string[];
  decode: (source: string) => Promise<T>;
  synthAvailable: boolean;
}): Promise<{ mode: AudioMode; source?: string; buffer?: T; reason?: string }>;
export function needsSoundGesture(contextState: string, elapsedMs: number): boolean;
export function shouldEnterPlay(remainingMs: number, missWindowMs: number): boolean;
