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

export function createGameEngine({ notes, hitWindowMs = 160 }) {
  const chart = notes.map((note) => ({ ...note }));
  const state = {
    combo: 0,
    score: 0,
    status: "playing",
    notes: chart.map((note) => ({ ...note, status: "pending" })),
  };

  function findHittable(lane, timeMs) {
    return state.notes.find(
      (candidate) =>
        candidate.status === "pending" &&
        candidate.lane === lane &&
        Math.abs(candidate.hitAt - timeMs) <= hitWindowMs,
    );
  }

  return {
    tapLane(lane, timeMs) {
      const note = findHittable(lane, timeMs);
      if (!note) return { kind: "empty" };

      note.status = "hit";
      state.combo += 1;
      const points = Math.abs(note.hitAt - timeMs) <= hitWindowMs * 0.55 ? 3 : 2;
      state.score += points;
      return { kind: points === 3 ? "perfect" : "great", noteId: note.id, points };
    },
    pressLane(lane, timeMs) {
      const note = findHittable(lane, timeMs);
      if (!note) return { kind: "empty" };
      if (!note.duration) return this.tapLane(lane, timeMs);
      note.status = "holding";
      return { kind: "hold-start", noteId: note.id };
    },
    releaseLane(lane, timeMs) {
      const note = state.notes.find(
        (candidate) => candidate.status === "holding" && candidate.lane === lane,
      );
      if (!note) return { kind: "empty" };
      if (timeMs < note.hitAt + note.duration - hitWindowMs) {
        note.status = "missed";
        state.combo = 0;
        state.status = "failed";
        return { kind: "miss", noteId: note.id };
      }
      note.status = "hit";
      state.combo += 1;
      state.score += 5;
      return { kind: "hold-complete", noteId: note.id, points: 5 };
    },
    advance(timeMs) {
      if (state.status !== "playing") return { kind: "idle" };
      const note = state.notes.find(
        (candidate) =>
          candidate.status === "pending" && timeMs > candidate.hitAt + hitWindowMs,
      );
      if (!note) return { kind: "tick" };
      note.status = "missed";
      state.combo = 0;
      state.status = "failed";
      return { kind: "miss", noteId: note.id };
    },
    reset() {
      state.combo = 0;
      state.score = 0;
      state.status = "playing";
      state.notes = chart.map((note) => ({ ...note, status: "pending" }));
    },
    revive() {
      if (state.status !== "failed") return;
      state.status = "playing";
      state.combo = 0;
    },
    getState() {
      return state;
    },
  };
}
