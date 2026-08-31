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

test('architecture page documents the supplied Mermaid graph and core timing algorithms', async () => {
  const html = await readPage();

  for (const label of [
    '用户输入',
    'Pointer Events',
    '游戏引擎',
    '判定系统',
    'Web Audio API',
    '最高分/资源',
  ]) {
    assert.match(html, new RegExp(label));
  }

  assert.match(html, /graph TD/);
  assert.match(html, /id=["']mermaid-fallback["']/);
  assert.match(html, /AudioContext\.currentTime/);
  assert.match(html, /Perfect.*70ms/);
  assert.match(html, /Great.*150ms/);
  assert.match(html, /Miss.*300ms/);
  assert.match(html, /音符表.*轨道/);
});

test('sync and judgement demos expose isolated runnable controls', async () => {
  const html = await readPage();

  for (const name of [
    'startSyncDemo',
    'judgeOffset',
    'sync-histogram',
    'sync-p95',
    'judgement-combo',
    'Miss',
  ]) {
    assert.match(html, new RegExp(name));
  }

  assert.match(html, /data-sync-preset=["']heavy["']/);
  assert.match(html, /data-judge-offset=["']-?\d+["']/);
  assert.match(html, /visibilitychange/);
  assert.match(html, /70.*150.*300/s);
});

test('stress demo measures DOM notes and identifies measurement limits', async () => {
  const html = await readPage();

  for (const name of [
    'startStressDemo',
    'stress-1000',
    'use-pool',
    'use-culling',
    'stress-fps',
    'stress-memory',
  ]) {
    assert.match(html, new RegExp(name));
  }

  assert.match(html, /performance\.memory/);
  assert.match(html, /帧耗时代理/);
  assert.match(html, /120 visual notes/);
});

test('architecture page records decisions and leaves device checks honest', async () => {
  const html = await readPage();

  for (const heading of [
    '为什么选择H5而非原生？',
    '为什么Pointer Events而非Touch Events？',
    '为什么保留单文件版？',
  ]) {
    assert.match(html, new RegExp(heading));
  }

  for (const browser of ['Chrome桌面版', 'Safari移动版', '微信内置浏览器', '国产浏览器']) {
    assert.match(html, new RegExp(browser));
  }

  assert.match(html, /type=["']checkbox["']/);
  assert.match(html, /未验证/);
});
