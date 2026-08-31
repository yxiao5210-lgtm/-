import assert from 'node:assert/strict';
import test from 'node:test';

test('keeps only the latest twenty local run diagnostics', async () => {
  const { appendRunDiagnostic } = await import('../lib/run-diagnostics.mjs');
  const history = Array.from({ length: 20 }, (_, id) => ({ id }));

  const result = appendRunDiagnostic(history, { id: 20 });

  assert.deepEqual(
    result.map((item) => item.id),
    Array.from({ length: 20 }, (_, index) => index + 1),
  );
});

test('builds an anonymous diagnostic with hand-checked averages and p95', async () => {
  const { createRunDiagnostic } = await import('../lib/run-diagnostics.mjs');

  const result = createRunDiagnostic({
    viewport: { width: 390, height: 844 },
    userAgent: 'Mozilla/5.0 Chrome/140.0.0.0 Mobile',
    inputOffsets: [-20, 10, 40],
    frameWorkMs: [2, 4, 7, 12, 20],
    audioDriftMs: 31,
    failureType: 'wrong-lane',
    tuning: { perfectMs: 70 },
    feel: { timing: '合适', strictness: '太严' },
  });

  assert.deepEqual(result.viewport, { width: 390, height: 844 });
  assert.equal(result.browser, 'Chrome 140');
  assert.equal(result.averageOffsetMs, 10);
  assert.equal(result.p95FrameWorkMs, 20);
  assert.equal(result.audioDriftMs, 31);
  assert.equal('name' in result, false);
  assert.equal('ip' in result, false);
});

test('handles empty samples without producing NaN', async () => {
  const { createRunDiagnostic } = await import('../lib/run-diagnostics.mjs');

  const result = createRunDiagnostic({
    viewport: { width: 360, height: 800 },
    userAgent: 'VivoBrowser/23.8',
    inputOffsets: [],
    frameWorkMs: [],
    audioDriftMs: 0,
    failureType: null,
    tuning: {},
    feel: {},
  });

  assert.equal(result.averageOffsetMs, 0);
  assert.equal(result.p95FrameWorkMs, 0);
  assert.equal(result.browser, 'VivoBrowser 23');
});
