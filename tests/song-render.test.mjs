import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));

test('renders module and standalone audio from every catalog song', async () => {
  await run(process.execPath, ['scripts/render-song.mjs'], { cwd: root });

  for (const id of ['twinkle', 'ode-to-joy', 'canon']) {
    assert.ok((await stat(new URL(`../public/audio/${id}.mp3`, import.meta.url))).size > 0);
    assert.ok((await stat(new URL(`../public/audio/${id}.ogg`, import.meta.url))).size > 0);
    assert.ok(
      (await stat(new URL(`../public/audio/standalone/${id}.mp3`, import.meta.url))).size > 0,
    );
  }
});
