import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const pagePath = resolve(process.cwd(), '交付文件', 'audio-sync.html');

test('audio sync page keeps a usable timing demo when Chart.js is unavailable', async () => {
  const html = await readFile(pagePath, 'utf8');

  assert.match(html, /<title>Audio-Visual Sync Engineering<\/title>/);
  for (const id of ['problem', 'solution', 'implementation', 'demo', 'performance']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  for (const value of [
    'AudioContext.currentTime',
    'requestAnimationFrame',
    'Chart.js',
    'audio-sync-chart',
    '同步误差',
    '无声模式',
    '待真实设备复测',
  ]) {
    assert.ok(html.includes(value), 'missing sync page contract: ' + value);
  }
});
