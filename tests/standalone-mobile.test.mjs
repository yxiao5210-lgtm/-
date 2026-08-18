import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const gameFile = new URL("../交付文件/欢乐键旅-单文件版.html", import.meta.url);

test("standalone build leaves recovery time after long notes", async () => {
  const html = await readFile(gameFile, "utf8");
  const block = html.match(/var chart=\[[\s\S]*?(?=\s*function load\()/)?.[0];
  assert.ok(block, "chart setup must be present");
  const context = {};
  vm.runInNewContext(block, context);

  const holdIndex = context.chart.findIndex((note) => note.duration > 0);
  const hold = context.chart[holdIndex];
  const next = context.chart.slice(holdIndex + 1).find((note) => note.hitAt > hold.hitAt);
  assert.ok(hold);
  assert.ok(next.hitAt - (hold.hitAt + hold.duration) >= 120);
});

test("standalone build keeps mobile layout and touch input working on older browsers", async () => {
  const html = await readFile(gameFile, "utf8");
  assert.match(html, /\.shell\{min-height:100vh;min-height:100svh;/);
  assert.match(html, /\.screen\{[^}]*height:100vh;height:100svh;/);

  const handler = html.match(/lane\.onpointerdown=function\(e\)\{[^}]+\}/)?.[0];
  assert.ok(handler, "pointer-down handler must be present");
  assert.ok(handler.indexOf("pressLane") < handler.indexOf("setPointerCapture"));
});

test("standalone build includes the v3.1.1 chart, tuning, audio, and diagnostic hook within budget", async () => {
  const html = await readFile(gameFile, "utf8");

  assert.ok((await stat(gameFile)).size <= 1_000_000);
  assert.match(html, /doubleChordMs:120/);
  assert.match(html, /data:audio\/mpeg;base64,/);
  assert.match(html, /rhythm:run-complete/);
  assert.match(html, /chordId/);
  assert.match(html, /var toneContext/);
  assert.match(html, /toneContext\|\|\(toneContext=new C\(\)\)/);
  assert.doesNotMatch(html, /ctx\.close\(\)/);
  assert.match(html, /tone\(note\.pitch/);
  assert.doesNotMatch(html, /frequency\.value=\[261\.63,329\.63,392,523\.25\]\[lane\]/);
});
