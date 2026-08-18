import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const gameFile = new URL("../交付文件/欢乐键旅-单文件版.html", import.meta.url);

test("standalone build leaves recovery time after long notes", async () => {
  const html = await readFile(gameFile, "utf8");
  const block = html.match(/var chart=\[\][\s\S]*?(?=\s*function load\()/)?.[0];
  assert.ok(block, "chart setup must be present");
  const context = {};
  vm.runInNewContext(block, context);

  assert.equal(context.chart[6].duration, 820);
  assert.equal(context.chart[7].hitAt - (context.chart[6].hitAt + context.chart[6].duration), 300);
});

test("standalone build keeps mobile layout and touch input working on older browsers", async () => {
  const html = await readFile(gameFile, "utf8");
  assert.match(html, /\.shell\{min-height:100vh;min-height:100svh;/);
  assert.match(html, /\.screen\{[^}]*height:100vh;height:100svh;/);

  const handler = html.match(/lane\.onpointerdown=function\(e\)\{[^}]+\}/)?.[0];
  assert.ok(handler, "pointer-down handler must be present");
  assert.ok(handler.indexOf("pressLane") < handler.indexOf("setPointerCapture"));
});
