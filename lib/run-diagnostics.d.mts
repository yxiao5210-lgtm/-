export type RunDiagnostic = {
  createdAt: string;
  viewport: { width: number; height: number };
  browser: string;
  averageOffsetMs: number;
  p95FrameWorkMs: number;
  audioDriftMs: number;
  failureType: string | null;
  tuning: Record<string, unknown>;
  feel: Record<string, string>;
};
export function appendRunDiagnostic<T>(history: readonly T[], diagnostic: T): T[];
export function createRunDiagnostic(input: {
  viewport: { width: number; height: number };
  userAgent: string;
  inputOffsets: readonly number[];
  frameWorkMs: readonly number[];
  audioDriftMs: number;
  failureType: string | null;
  tuning: Record<string, unknown>;
  feel: Record<string, string>;
}): RunDiagnostic;
