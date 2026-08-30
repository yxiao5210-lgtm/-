import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const pagePath = resolve(process.cwd(), '交付文件', 'engineering.html');

async function readPage() {
  return readFile(pagePath, 'utf8');
}

test('Pages build contract publishes the game and technical pages', async () => {
  const packageJson = JSON.parse(await readFile(resolve(process.cwd(), 'package.json'), 'utf8'));
  const script = await readFile(resolve(process.cwd(), 'scripts', 'build-pages.mjs'), 'utf8');

  assert.match(packageJson.scripts['build:pages'], /build:standalone/);
  assert.match(script, /pages-dist/);
  assert.match(script, /engineering\.html/);
});

test('engineering page documents the verified baseline and engineering sections', async () => {
  const html = await readPage();

  assert.match(html, /<title>Engineering Practices<\/title>/);
  for (const value of ['44', '100%', '85.56%', '99.56%', '86.59%']) {
    assert.match(html, new RegExp(value.replace(/[.%]/g, '\\$&')));
  }
  for (const id of ['coverage', 'cicd', 'quality', 'docs']) {
    assert.ok(html.includes('id="' + id + '"') || html.includes("id='" + id + "'"));
  }
  for (const term of ['c8', 'GitHub Actions', 'Prettier', 'Husky', 'JSDoc', 'ADR', 'song-chart.mjs']) {
    assert.match(html, new RegExp(term));
  }
});
