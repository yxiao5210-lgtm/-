export const SONG_BPM = 120;
export const SONG_LEAD_IN_MS = 3000;
export const SONG_BEAT_MS = 60_000 / SONG_BPM;

const ODE_BARS = [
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

const TWINKLE_BARS = [
  [
    [60, 1],
    [60, 1],
    [67, 1],
    [67, 1],
  ],
  [
    [69, 1],
    [69, 1],
    [67, 2],
  ],
  [
    [65, 1],
    [65, 1],
    [64, 1],
    [64, 1],
  ],
  [
    [62, 1],
    [62, 1],
    [60, 2],
  ],
  [
    [67, 1],
    [67, 1],
    [65, 1],
    [65, 1],
  ],
  [
    [64, 1],
    [64, 1],
    [62, 2],
  ],
  [
    [67, 1],
    [67, 1],
    [65, 1],
    [65, 1],
  ],
  [
    [64, 1],
    [64, 1],
    [62, 2],
  ],
  [
    [60, 1],
    [60, 1],
    [67, 1],
    [67, 1],
  ],
  [
    [69, 1],
    [69, 1],
    [67, 2],
  ],
  [
    [65, 1],
    [65, 1],
    [64, 1],
    [64, 1],
  ],
  [
    [62, 1],
    [62, 1],
    [60, 2],
  ],
];

const CANON_PHRASE = [
  [
    [69, 1],
    [66, 1],
    [67, 1],
    [64, 1],
  ],
  [
    [66, 1],
    [62, 1],
    [64, 1],
    [61, 1],
  ],
  [
    [62, 1],
    [69, 1],
    [66, 1],
    [67, 1],
  ],
  [
    [64, 1],
    [66, 1],
    [62, 1],
    [64, 1],
  ],
  [
    [69, 1],
    [66, 1],
    [67, 1],
    [64, 1],
  ],
  [
    [66, 1],
    [62, 1],
    [64, 1],
    [61, 1],
  ],
  [
    [62, 1],
    [64, 1],
    [66, 1],
    [67, 1],
  ],
  [
    [69, 1],
    [67, 1],
    [66, 1],
    [64, 1],
  ],
  [
    [62, 1],
    [64, 1],
    [66, 1],
    [62, 1],
  ],
  [
    [66, 1],
    [67, 1],
    [69, 1],
    [66, 1],
  ],
  [
    [67, 1],
    [64, 1],
    [66, 1],
    [62, 1],
  ],
  [
    [64, 1],
    [61, 1],
    [62, 2],
  ],
  [
    [69, 1],
    [66, 1],
    [67, 1],
    [64, 1],
  ],
  [
    [66, 1],
    [62, 1],
    [64, 1],
    [61, 1],
  ],
  [
    [62, 1],
    [64, 1],
    [66, 1],
    [67, 1],
  ],
  [
    [69, 1],
    [67, 1],
    [66, 1],
    [64, 1],
  ],
];

const DEFAULT_PITCH_LANES = new Map([
  [60, 0],
  [61, 3],
  [62, 1],
  [64, 2],
  [65, 3],
  [66, 0],
  [67, 1],
  [69, 2],
]);
const ODE_REWARDS = new Map([
  [55, Object.freeze({ kind: 'coin', amount: 60 })],
  [56, Object.freeze({ kind: 'coin', amount: 60 })],
  [57, Object.freeze({ kind: 'gem', amount: 2 })],
  [58, Object.freeze({ kind: 'coin', amount: 60 })],
  [59, Object.freeze({ kind: 'coin', amount: 60 })],
  [60, Object.freeze({ kind: 'gem', amount: 3 })],
  [61, Object.freeze({ kind: 'coin', amount: 60 })],
]);

function createSongDefinition({
  id,
  bpm,
  bars,
  holdGroups = new Map(),
  holdIndexes = new Set(),
  rewards = new Map(),
  tailMs = 1000,
}) {
  const beatMs = 60_000 / bpm;
  let beat = 0;
  const continuations = new Set(holdGroups.values());
  const notes = Object.freeze(
    bars.flat().map(([pitch, durationBeats], index) => {
      const note = Object.freeze({
        id: `${id}-melody-${index}`,
        pitch,
        beat,
        durationBeats,
        velocity: index % 4 === 0 ? 0.92 : 0.78,
        ...(continuations.has(index) ? { isHoldContinuation: true } : {}),
      });
      beat += durationBeats;
      return note;
    }),
  );
  let previousLane = null;
  const chart = Object.freeze(
    notes.flatMap((note, index) => {
      if (continuations.has(index)) return [];
      const continuation = notes[holdGroups.get(index)];
      const durationBeats = continuation
        ? note.durationBeats + continuation.durationBeats
        : note.durationBeats;
      const preferredLane = DEFAULT_PITCH_LANES.get(note.pitch) ?? index % 4;
      const lane =
        holdIndexes.has(index) && preferredLane === previousLane
          ? (preferredLane + 1) % 4
          : preferredLane;
      previousLane = lane;
      return [
        Object.freeze({
          id: `tile-${index}`,
          lane,
          pitch: note.pitch,
          hitAt: SONG_LEAD_IN_MS + note.beat * beatMs,
          duration: holdIndexes.has(index) ? durationBeats * beatMs - 120 : 0,
          ...(continuation ? { holdTicksMs: [note.durationBeats * beatMs] } : {}),
          ...(rewards.has(index) ? { reward: rewards.get(index) } : {}),
        }),
      ];
    }),
  );
  return Object.freeze({
    id,
    bpm,
    leadInMs: SONG_LEAD_IN_MS,
    notes,
    chart,
    endMs: SONG_LEAD_IN_MS + beat * beatMs + tailMs,
    audio: Object.freeze({ mp3: `/audio/${id}.mp3`, ogg: `/audio/${id}.ogg` }),
  });
}

const SONGS = Object.freeze({
  twinkle: createSongDefinition({
    id: 'twinkle',
    bpm: 112,
    bars: TWINKLE_BARS,
    holdIndexes: new Set([6, 13, 20]),
  }),
  'ode-to-joy': createSongDefinition({
    id: 'ode-to-joy',
    bpm: SONG_BPM,
    bars: ODE_BARS,
    holdGroups: new Map([
      [13, 14],
      [28, 29],
    ]),
    holdIndexes: new Set([13, 28, 46, 52]),
    rewards: ODE_REWARDS,
  }),
  canon: createSongDefinition({
    id: 'canon',
    bpm: 126,
    bars: [...CANON_PHRASE, ...CANON_PHRASE],
    holdIndexes: new Set([11, 27, 47, 75, 91, 111]),
    tailMs: 0,
  }),
});

export function getSongDefinition(songId) {
  return SONGS[songId] ?? SONGS['ode-to-joy'];
}

export function getSongChart(songId) {
  return getSongDefinition(songId).chart;
}

export function beatToMs(beat) {
  return SONG_LEAD_IN_MS + beat * SONG_BEAT_MS;
}

export const ODE_TO_JOY_NOTES = SONGS['ode-to-joy'].notes;
export const ODE_TO_JOY_CHART = SONGS['ode-to-joy'].chart;
export const SONG_END_MS = SONGS['ode-to-joy'].endMs;

export function createPerformanceChart(songId = 'ode-to-joy') {
  const song = getSongDefinition(songId);
  return [0, 1, 2, 3].flatMap((stage) =>
    song.chart.map((note) =>
      Object.freeze({
        ...note,
        id: `${note.id}-stage-${stage}`,
        hitAt: note.hitAt + stage * song.endMs,
        stage,
        reward: stage === 0 ? note.reward : undefined,
      }),
    ),
  );
}
