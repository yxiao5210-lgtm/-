import assert from 'node:assert/strict';
import { access, readFile, stat } from 'node:fs/promises';
import test from 'node:test';

async function render() {
  const workerUrl = new URL('../dist/server/index.js', import.meta.url);
  workerUrl.searchParams.set('test', `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request('http://localhost:3000/', { headers: { accept: 'text/html' } }),
    { ASSETS: { fetch: async () => new Response('Not found', { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test('server-renders the first-open loading shell and share metadata', async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<html lang="zh-CN">/);
  assert.match(html, /<title>欢乐键旅 · H5 钢琴节奏游戏<\/title>/);
  assert.match(html, /<h1>欢乐键旅<\/h1>/);
  assert.match(html, /<main class="boot-screen/);
  assert.match(html, /正在加载：/);
  assert.match(html, /src="\/assets\/melody-mascot-final\.webp"/);
  assert.doesNotMatch(html, /\/_next\/image\?/);
  assert.match(html, /property="og:image" content="http:\/\/localhost:3000\/og.png"/);
  assert.doesNotMatch(html, /codex-preview|SkeletonPreview|react-loading-skeleton/);
});

test('ships a budgeted mascot and the exact accessible playfield palette', async () => {
  const mascot = await stat(new URL('../public/assets/melody-mascot-final.webp', import.meta.url));
  const socialCard = await stat(new URL('../public/og.png', import.meta.url));
  const css = await readFile(new URL('../app/globals.css', import.meta.url), 'utf8');

  assert.ok(mascot.size <= 150_000);
  assert.ok(socialCard.size > 100_000);
  assert.match(css, /#B0D8FF/i);
  assert.match(css, /#D8C8FF/i);
  assert.match(css, /prefers-reduced-motion/);
  await assert.rejects(
    access(new URL('../app/_sites-preview/SkeletonPreview.tsx', import.meta.url)),
  );
});

test('keeps the first-run tutorial and recorded bonus feedback in the H5 client', async () => {
  const source = await readFile(new URL('../app/page.tsx', import.meta.url), 'utf8');
  const css = await readFile(new URL('../app/globals.css', import.meta.url), 'utf8');

  assert.match(source, /joyful-keys-tutorial-seen/);
  assert.match(source, /短块点一下/);
  assert.match(source, /按住下落的长黑块/);
  assert.match(source, /完美演奏!!/);
  assert.match(source, /reward-\$\{note\.reward\.kind\}/);
  assert.match(css, /\.tile\.reward-coin/);
  assert.match(css, /\.tile\.reward-gem/);
  assert.match(css, /\.tutorial-card/);
  assert.match(css, /\.bonus-hud/);
});

test('ships real local song, settings, and skin panels instead of placeholder notices', async () => {
  const source = await readFile(new URL('../app/page.tsx', import.meta.url), 'utf8');
  const css = await readFile(new URL('../app/globals.css', import.meta.url), 'utf8');

  assert.match(source, /joyful-keys-preferences/);
  assert.match(source, /LibraryScreen/);
  assert.match(source, /role="switch"/);
  assert.match(source, /声音/);
  assert.match(source, /震动/);
  assert.match(source, /元气粉/);
  assert.match(source, /夜空蓝/);
  assert.match(css, /\.theme-midnight/);
  assert.match(css, /\.lobby-modal/);
});

test('ships a full-screen local song library with preview, recommendations, and favorites', async () => {
  const source = await readFile(new URL('../app/page.tsx', import.meta.url), 'utf8');
  const css = await readFile(new URL('../app/globals.css', import.meta.url), 'utf8');

  assert.match(source, /本地推荐/);
  assert.match(source, /还没有收藏歌曲/);
  assert.match(source, /累计获得 3 星后解锁/);
  assert.match(source, /previewMs/);
  assert.match(source, /stopPreview/);
  assert.match(css, /\.song-library-screen/);
  assert.match(css, /safe-area-inset-bottom/);
});

test('ships a real first-open loading screen with retry and silent-practice exits', async () => {
  const source = await readFile(new URL('../app/page.tsx', import.meta.url), 'utf8');
  const css = await readFile(new URL('../app/globals.css', import.meta.url), 'utf8');

  assert.match(source, /BootScreen/);
  assert.match(source, /v0\.4\.0/);
  assert.match(source, /正在加载：/);
  assert.match(source, /无声练习/);
  assert.match(source, /重新尝试/);
  assert.match(css, /\.boot-screen/);
  assert.match(css, /\.boot-progress/);
});

test('matches the recorded black-key geometry and lane-local hit feedback', async () => {
  const source = await readFile(new URL('../app/page.tsx', import.meta.url), 'utf8');
  const css = await readFile(new URL('../app/globals.css', import.meta.url), 'utf8');

  assert.match(source, /const SHORT_TILE_HEIGHT = 25/);
  assert.match(source, /className={`hit-effect lane-\$\{effect\.lane\}/);
  assert.match(source, /judgementStars\(feedback\)/);
  assert.doesNotMatch(source, /<b>\{burst\.kind === 'perfect' \? 'Perfect' : 'Great'\}<\/b>/);
  assert.match(css, /\.tile \{[\s\S]*?left: 0;[\s\S]*?right: 0;[\s\S]*?background: #000;/);
  assert.match(css, /\.tile\.long \{[\s\S]*?linear-gradient\([\s\S]*?180deg/);
  assert.match(source, /note\.holdTicksMs \?\? \[\]/);
  assert.match(source, /className="hold-tick"/);
  assert.match(css, /\.hold-tick \{[\s\S]*?pointer-events: none;/);
  assert.match(css, /\.hit-effect\.hold-complete/);
  assert.match(css, /\.hit-effect-score/);
});

test('selects chart, audio, and saved results per catalog song', async () => {
  const source = await readFile(new URL('../app/page.tsx', import.meta.url), 'utf8');

  assert.match(source, /createPerformanceChart\(songId\)/);
  assert.match(source, /getSongDefinition\(profile\.selectedSongId\)/);
  assert.match(source, /song\.audio\.mp3/);
  assert.match(source, /songs:\s*\{[\s\S]*?\[songId\]/);
  assert.match(source, /songTitle=\{song\.title\}/);
  assert.match(source, /<span>\{songTitle\}<\/span>/);
  assert.doesNotMatch(source, /<span>欢乐颂<\/span>/);
});
