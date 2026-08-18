export function scheduleRhythmNotes(
  notes,
  { firstHitAt = 1500, stepMs = 610, holdRecoveryMs = 300 } = {},
) {
  let hitAt = firstHitAt;
  return notes.map((note, index) => {
    if (index > 0) {
      const previous = notes[index - 1];
      hitAt += Math.max(stepMs, (previous.duration || 0) + holdRecoveryMs);
    }
    return { ...note, hitAt };
  });
}

export const GAMEPLAY_TUNING = Object.freeze({
  perfectMs: 70,
  greatMs: 150,
  missMs: 300,
  doubleChordMs: 120,
  holdReleaseMs: 120,
  crownRates: Object.freeze([1.15, 1.3, 1.45]),
  perfectParticlesMs: 240,
  greatParticlesMs: 160,
  perfectVibrationMs: 12,
  greatVibrationMs: 8,
  missVibrationPattern: Object.freeze([20, 40, 20]),
});

export function createGameEngine({ notes, tuning = {}, hitWindowMs }) {
  const chart = notes.map((note) => ({ ...note }));
  const legacyWindow = Number.isFinite(hitWindowMs) ? hitWindowMs : null;
  const settings = {
    ...GAMEPLAY_TUNING,
    ...(legacyWindow === null
      ? tuning
      : {
          perfectMs: legacyWindow * 0.55,
          greatMs: legacyWindow,
          missMs: legacyWindow,
          holdReleaseMs: legacyWindow,
          ...tuning,
        }),
  };
  const state = {
    combo: 0,
    score: 0,
    status: "playing",
    failureType: null,
    notes: chart.map((note) => ({ ...note, status: "pending" })),
  };

  function isHittable(candidate, timeMs) {
    const offsetMs = timeMs - candidate.hitAt;
    return offsetMs >= -settings.greatMs && offsetMs <= settings.missMs;
  }

  function findHittable(lane, timeMs) {
    return state.notes.find(
      (candidate) =>
        candidate.status === "pending" &&
        candidate.lane === lane &&
        isHittable(candidate, timeMs),
    );
  }

  function fail(note, failureType) {
    note.status = "missed";
    state.combo = 0;
    state.status = "failed";
    state.failureType = failureType;
    return { kind: "miss", noteId: note.id };
  }

  function failChord(note, failureType) {
    for (const member of state.notes) {
      if (member.chordId === note.chordId && member.status !== "hit") member.status = "missed";
    }
    return fail(note, failureType);
  }

  function completeHold(note) {
    note.status = "hit";
    state.combo += 1;
    state.score += 5;
    return { kind: "hold-complete", noteId: note.id, points: 5 };
  }

  function tapLane(lane, timeMs) {
    if (state.status !== "playing") return { kind: "idle" };
    const note = findHittable(lane, timeMs);
    if (!note) {
      const active = state.notes.find(
        (candidate) =>
          (candidate.status === "pending" || candidate.status === "chord-pending") &&
          isHittable(candidate, timeMs),
      );
      return active ? fail(active, "wrong-lane") : { kind: "empty" };
    }

    const errorMs = Math.abs(note.hitAt - timeMs);
    if (note.chordId) {
      const waiting = state.notes.find(
        (candidate) =>
          candidate.chordId === note.chordId && candidate.status === "chord-pending",
      );
      if (!waiting) {
        note.status = "chord-pending";
        note.pressedAt = timeMs;
        note.errorMs = errorMs;
        return { kind: "chord-pending", noteId: note.id, chordId: note.chordId };
      }
      if (timeMs - waiting.pressedAt > settings.doubleChordMs) {
        return failChord(note, "missing-chord");
      }
      const chord = state.notes.filter((candidate) => candidate.chordId === note.chordId);
      const chordError = Math.max(errorMs, waiting.errorMs);
      const pointsEach = chordError <= settings.perfectMs ? 3 : chordError <= settings.greatMs ? 2 : 1;
      for (const member of chord) member.status = "hit";
      state.combo += 1;
      state.score += pointsEach * chord.length;
      return {
        kind: pointsEach === 3 ? "perfect" : pointsEach === 2 ? "great" : "late",
        noteId: note.id,
        chordId: note.chordId,
        points: pointsEach * chord.length,
      };
    }
    note.status = "hit";
    state.combo += 1;
    const points = errorMs <= settings.perfectMs ? 3 : errorMs <= settings.greatMs ? 2 : 1;
    state.score += points;
    return { kind: points === 3 ? "perfect" : points === 2 ? "great" : "late", noteId: note.id, points };
  }

  return {
    tapLane,
    pressLane(lane, timeMs) {
      if (state.status !== "playing") return { kind: "idle" };
      const note = findHittable(lane, timeMs);
      if (!note || !note.duration) return tapLane(lane, timeMs);
      note.status = "holding";
      return { kind: "hold-start", noteId: note.id };
    },
    releaseLane(lane, timeMs) {
      const note = state.notes.find(
        (candidate) => candidate.status === "holding" && candidate.lane === lane,
      );
      if (!note) return { kind: "empty" };
      if (timeMs < note.hitAt + note.duration - settings.holdReleaseMs) {
        return fail(note, "hold-released-early");
      }
      return completeHold(note);
    },
    cancelLane(lane) {
      const note = state.notes.find(
        (candidate) => candidate.status === "holding" && candidate.lane === lane,
      );
      return note ? fail(note, "input-cancelled") : { kind: "empty" };
    },
    advance(timeMs) {
      if (state.status !== "playing") return { kind: "idle" };
      const completedHold = state.notes.find(
        (candidate) =>
          candidate.status === "holding" && timeMs >= candidate.hitAt + candidate.duration,
      );
      if (completedHold) return completeHold(completedHold);
      const incompleteChord = state.notes.find(
        (candidate) =>
          candidate.status === "chord-pending" &&
          timeMs > candidate.pressedAt + settings.doubleChordMs,
      );
      if (incompleteChord) return failChord(incompleteChord, "missing-chord");
      const note = state.notes.find(
        (candidate) =>
          candidate.status === "pending" && timeMs > candidate.hitAt + settings.missMs,
      );
      if (!note) return { kind: "tick" };
      return fail(note, "late");
    },
    pause() {
      if (state.status !== "playing") return { kind: "idle" };
      state.status = "paused";
      return { kind: "paused" };
    },
    resume() {
      if (state.status !== "paused") return { kind: "idle" };
      state.status = "playing";
      return { kind: "resumed" };
    },
    reset() {
      state.combo = 0;
      state.score = 0;
      state.status = "playing";
      state.failureType = null;
      state.notes = chart.map((note) => ({ ...note, status: "pending" }));
    },
    revive() {
      if (state.status !== "failed") return;
      state.status = "playing";
      state.combo = 0;
      state.failureType = null;
    },
    getStageRate(index) {
      const rates = settings.crownRates;
      const safeIndex = Math.max(0, Math.min(rates.length - 1, Math.trunc(index)));
      return rates[safeIndex];
    },
    getState() {
      return state;
    },
  };
}
