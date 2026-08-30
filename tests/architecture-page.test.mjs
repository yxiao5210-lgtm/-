import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const pagePath = resolve(process.cwd(), '交付文件', 'architecture.html');

async function readPage() {
  return readFile(pagePath, 'utf8');
}

test('architecture page exposes the required standalone sections and demos', async () => {
  const html = await readPage();

  for (const id of ['architecture', 'algorithms', 'demos', 'performance', 'adr']) {
    assert.match(html, new RegExp(`id=["']${id}["']`));
  }

  for (const id of ['sync-demo', 'judgement-demo', 'stress-demo']) {
    assert.match(html, new RegExp(`id=["']${id}["']`));
  }

  assert.match(html, /<title>Technical Architecture<\/title>/);
  assert.match(html, /<button[^>]*type=["']button["']/);
  assert.match(html, /<input[^>]*type=["']range["']/);
});
