function browserMajor(userAgent) {
  for (const [name, pattern] of [
    ['VivoBrowser', /VivoBrowser\/(\d+)/i],
    ['WeChat', /MicroMessenger\/(\d+)/i],
    ['Edge', /EdgA?\/(\d+)/i],
    ['Chrome', /Chrome\/(\d+)/i],
    ['Safari', /Version\/(\d+).+Safari/i],
  ]) {
    const match = userAgent.match(pattern);
    if (match) return `${name} ${match[1]}`;
  }
  return 'Unknown';
}

function average(values) {
  return values.length
    ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
    : 0;
}

function p95(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.ceil(sorted.length * 0.95) - 1];
}

export function appendRunDiagnostic(history, diagnostic) {
  return [...history, diagnostic].slice(-20);
}

export function createRunDiagnostic({
  viewport,
  userAgent,
  inputOffsets,
  frameWorkMs,
  audioDriftMs,
  failureType,
  tuning,
  feel,
}) {
  return {
    createdAt: new Date().toISOString(),
    viewport,
    browser: browserMajor(userAgent),
    averageOffsetMs: average(inputOffsets),
    p95FrameWorkMs: p95(frameWorkMs),
    audioDriftMs: Math.round(audioDriftMs),
    failureType,
    tuning,
    feel,
  };
}
