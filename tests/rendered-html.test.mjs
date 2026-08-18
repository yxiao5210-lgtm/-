import assert from "node:assert/strict";
import { access, stat } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost:3000/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the playable Chinese rhythm-game lobby and share metadata", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<html lang="zh-CN">/);
  assert.match(html, /<title>欢乐键旅 · H5 钢琴节奏游戏<\/title>/);
  assert.match(html, /<h1>欢乐键旅<\/h1>/);
  assert.match(html, /<button class="start-button">开始演奏<\/button>/);
  assert.match(html, /alt="粉色音乐吉祥物"/);
  assert.match(html, /src="\/assets\/melody-mascot-final\.png"/);
  assert.doesNotMatch(html, /\/_next\/image\?/);
  assert.match(html, /property="og:image" content="http:\/\/localhost:3000\/og.png"/);
  assert.doesNotMatch(html, /codex-preview|SkeletonPreview|react-loading-skeleton/);
});

test("ships the mascot and social-preview assets without starter preview files", async () => {
  const mascot = await stat(new URL("../public/assets/melody-mascot-final.png", import.meta.url));
  const socialCard = await stat(new URL("../public/og.png", import.meta.url));

  assert.ok(mascot.size > 100_000);
  assert.ok(socialCard.size > 100_000);
  await assert.rejects(access(new URL("../app/_sites-preview/SkeletonPreview.tsx", import.meta.url)));
});
