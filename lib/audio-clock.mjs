export function createAudioClock({ now = () => performance.now() / 1000 } = {}) {
  let anchorSongTime = 0;
  let anchorAudioClock = now();
  let playbackRate = 1;
  let running = false;

  function songTime() {
    return anchorSongTime + (running ? (now() - anchorAudioClock) * 1000 * playbackRate : 0);
  }

  function reanchor(nextSongTime) {
    anchorSongTime = nextSongTime;
    anchorAudioClock = now();
  }

  return {
    start(songTimeMs = 0, rate = 1) {
      playbackRate = rate;
      running = true;
      reanchor(songTimeMs);
    },
    pause() {
      if (!running) return anchorSongTime;
      const pausedAt = songTime();
      running = false;
      reanchor(pausedAt);
      return pausedAt;
    },
    resume() {
      if (running) return anchorSongTime;
      running = true;
      anchorAudioClock = now();
      return anchorSongTime;
    },
    seek: reanchor,
    reanchor,
    setPlaybackRate(rate) {
      const current = songTime();
      playbackRate = rate;
      reanchor(current);
    },
    songTime,
    calibrate(mediaSongTime) {
      const driftMs = songTime() - mediaSongTime;
      const difference = Math.abs(driftMs);
      if (difference > 200) {
        reanchor(mediaSongTime);
        return { kind: 'seek', driftMs };
      }
      return { kind: difference > 50 ? 'visual' : 'stable', driftMs };
    },
    getState() {
      return { anchorSongTime, anchorAudioClock, playbackRate, running };
    },
  };
}

export async function loadAudioWithFallback({ sources, decode, synthAvailable }) {
  let lastError = null;
  for (const source of sources) {
    try {
      return { mode: 'buffer', source, buffer: await decode(source) };
    } catch (error) {
      lastError = error;
    }
  }
  const reason = lastError instanceof Error ? lastError.message : 'audio unavailable';
  return synthAvailable ? { mode: 'synth', reason } : { mode: 'silent-practice', reason };
}

export function needsSoundGesture(contextState, elapsedMs) {
  return contextState !== 'running' && elapsedMs > 500;
}

export function shouldEnterPlay(remainingMs, missWindowMs) {
  return remainingMs <= missWindowMs;
}

const BOOT_WEIGHTS = Object.freeze({ storage: 10, ui: 25, catalog: 20, audio: 40, ready: 5 });

export function getBootProgress(completed) {
  return Object.entries(BOOT_WEIGHTS).reduce(
    (total, [key, weight]) => total + (completed.has(key) ? weight : 0),
    0,
  );
}

export function classifyPreloadFailure(error) {
  const message = error instanceof Error ? error.message : 'audio unavailable';
  return { kind: /超时|timeout/i.test(message) ? 'timeout' : 'audio', retryable: true };
}
