import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('builds a self-contained static site that keeps the game interactive', async () => {
  let exporter;
  try {
    exporter = await import('../scripts/build-static.mjs');
  } catch {
    exporter = undefined;
  }
  assert.equal(typeof exporter?.buildStaticSite, 'function', 'buildStaticSite must exist');

  const outputDir = await mkdtemp(path.join(tmpdir(), 'joyful-keys-static-'));
  await exporter.buildStaticSite({
    distDir: new URL('../dist/', import.meta.url),
    outputDir,
  });

  const html = await readFile(path.join(outputDir, 'index.html'), 'utf8');
  assert.match(html, /aria-label="欢乐键旅加载中"/);
  assert.match(html, /正在加载：/);
  assert.match(html, /src="\/assets\/melody-mascot-final\.webp"/);
  assert.match(html, /src="\/assets\/loading-key-companion\.webp"/);
  assert.doesNotMatch(html, /\/_next\/image\?/);
  assert.ok(
    (await stat(path.join(outputDir, 'assets', 'melody-mascot-final.webp'))).size <= 150_000,
  );
  assert.ok(
    (await stat(path.join(outputDir, 'assets', 'loading-key-companion.webp'))).size <= 150_000,
  );
  for (const songId of ['twinkle', 'ode-to-joy', 'canon']) {
    assert.ok((await stat(path.join(outputDir, 'audio', `${songId}.mp3`))).size > 0);
    assert.ok((await stat(path.join(outputDir, 'audio', `${songId}.ogg`))).size > 0);
  }
  assert.ok((await stat(path.join(outputDir, '_next', 'static'))).isDirectory());
});
