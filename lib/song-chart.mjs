export const SONG_BPM = 120;
export const SONG_LEAD_IN_MS = 3000;
export const SONG_BEAT_MS = 60_000 / SONG_BPM;

const BARS = [
  [
    [64, 1],
    [64, 1],
    [65, 1],
    [67, 1],
  ],
  [
    [67, 1],
    [65, 1],
    [64, 1],
    [62, 1],
  ],
  [
    [60, 1],
    [60, 1],
    [62, 1],
    [64, 1],
  ],
  [
    [64, 1],
    [62, 1],
    [62, 2],
  ],
  [
    [64, 1],
    [64, 1],
    [65, 1],
    [67, 1],
  ],
  [
    [67, 1],
    [65, 1],
    [64, 1],
    [62, 1],
  ],
  [
    [60, 1],
    [60, 1],
    [62, 1],
    [64, 1],
  ],
  [
    [62, 1],
    [60, 1],
    [60, 2],
  ],
  [
    [62, 1],
    [62, 1],
    [64, 1],
    [60, 1],
  ],
  [
    [62, 1],
    [64, 0.5],
    [65, 0.5],
    [64, 1],
    [60, 1],
  ],
  [
    [62, 1],
    [64, 0.5],
    [65, 0.5],
    [64, 1],
    [62, 1],
  ],
  [
    [60, 1],
    [62, 1],
    [67, 2],
  ],
  [
    [64, 1],
    [64, 1],
    [65, 1],
    [67, 1],
  ],
  [
    [67, 1],
    [65, 1],
    [64, 1],
    [62, 1],
  ],
  [
    [60, 1],
    [60, 1],
    [62, 1],
    [64, 1],
  ],
  [
    [62, 1],
    [60, 1],
    [60, 2],
  ],
];

const HOLD_INDEXES = new Set([14, 29, 46, 52]);
const DOUBLE_INDEXES = new Set([10, 25, 47]);
const REWARD_SPECS = new Map([
  [55, Object.freeze({ kind: 'coin', amount: 60 })],
  [56, Object.freeze({ kind: 'gem', amount: 2 })],
  [57, Object.freeze({ kind: 'coin', amount: 60 })],
  [58, Object.freeze({ kind: 'coin', amount: 60 })],
  [59, Object.freeze({ kind: 'gem', amount: 3 })],
  [60, Object.freeze({ kind: 'coin', amount: 60 })],
  [61, Object.freeze({ kind: 'coin', amount: 60 })],
]);
const PITCH_LANES = new Map([
  [60, 0],
  [62, 1],
  [64, 2],
  [65, 3],
  [67, 1],
]);

export function beatToMs(beat) {
  return SONG_LEAD_IN_MS + beat * SONG_BEAT_MS;
}

let beat = 0;
export const ODE_TO_JOY_NOTES = Object.freeze(
  BARS.flat().map(([pitch, durationBeats], index) => {
    const note = Object.freeze({
      id: `melody-${index}`,
      pitch,
      beat,
      durationBeats,
      velocity: index % 4 === 0 ? 0.92 : 0.78,
    });
    beat += durationBeats;
    return note;
  }),
);

export const ODE_TO_JOY_CHART = Object.freeze(
  ODE_TO_JOY_NOTES.flatMap((note, index) => {
    const lane = PITCH_LANES.get(note.pitch);
    const chordId = DOUBLE_INDEXES.has(index) ? `chord-${index}` : undefined;
    const base = Object.freeze({
      id: `tile-${index}`,
      lane,
      pitch: note.pitch,
      hitAt: beatToMs(note.beat),
      duration: HOLD_INDEXES.has(index) ? note.durationBeats * SONG_BEAT_MS - 120 : 0,
      ...(REWARD_SPECS.has(index) ? { reward: REWARD_SPECS.get(index) } : {}),
      ...(chordId ? { chordId } : {}),
    });
    if (!chordId) return [base];
    return [
      base,
      Object.freeze({
        id: `tile-${index}-double`,
        lane: (lane + 2) % 4,
        pitch: note.pitch,
        hitAt: base.hitAt,
        duration: 0,
        chordId,
      }),
    ];
  }),
);

export const SONG_END_MS = beatToMs(beat) + 1000;

export function createPerformanceChart() {
  return [0, 1, 2, 3].flatMap((stage) =>
    ODE_TO_JOY_CHART.map((note) =>
      Object.freeze({
        ...note,
        id: `${note.id}-stage-${stage}`,
        hitAt: note.hitAt + stage * SONG_END_MS,
        stage,
        reward: stage === 0 ? note.reward : undefined,
        ...(note.chordId ? { chordId: `${note.chordId}-stage-${stage}` } : {}),
      }),
    ),
  );
}
