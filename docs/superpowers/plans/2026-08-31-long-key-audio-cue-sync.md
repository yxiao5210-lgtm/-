# 长键双音可视同步 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 恢复被删掉的旋律音，并让两个连续声音都由同一根可视长键表示；玩家只按住一次，不出现无画面声音或额外短按。

**Architecture:** 原始音符表继续保存并渲染全部音乐音符。谱面生成器把指定的“短音＋后续长音”组合为一个长键对象，在长键内部写入 `holdTicksMs` 节拍标记；音乐仍播放两个音，玩家只对组合长键执行一次按住。普通短键和双键关闭规则不变。

**Tech Stack:** JavaScript ES modules、React 19、CSS、Web Audio/MP3/OGG、Node.js test runner、c8、单文件 HTML 构建脚本。

**Spec:** 本对话中确认的规则：每个声音都有可见提示；组合长键只需一次持续按住；普通短键点击一次消失。

## Global Constraints

- 不新增依赖，不改大厅、资源、复活、结算和存档规则。
- 当前关卡不得生成 `chordId`，短键保持一次按下立即命中。
- 音频和谱面继续由 `lib/song-chart.mjs` 的同一音符表生成。
- 长键内部节拍标记只提示继续保持，不要求第二次输入。
- 音画目标偏差不超过 50ms，单文件 HTML 保持小于 1MB。

---

### Task 1: 恢复完整旋律并生成组合长键

**Files:**

- Modify: `lib/song-chart.mjs`
- Modify: `lib/game-engine.d.mts`
- Test: `tests/song-chart.test.mjs`

**Interfaces:**

- Consumes: `ODE_TO_JOY_NOTES`、`SONG_BEAT_MS`、`createPerformanceChart()`。
- Produces: 谱面音符新增可选字段 `holdTicksMs: number[]`；组合长键起点为第一个声音，标记点为第二个声音相对起点的毫秒偏移。

- [ ] **Step 1: 写失败测试，证明音乐音符与可玩长键可以一对多映射**

在 `tests/song-chart.test.mjs` 中断言：

```js
assert.equal(ODE_TO_JOY_NOTES.filter((note) => note.beat < 32).length, 30);

const groupedHold = ODE_TO_JOY_CHART.find((note) => note.id === 'tile-13');
assert.deepEqual(groupedHold.holdTicksMs, [500]);
assert.equal(groupedHold.duration, 1380);
assert.equal(
  ODE_TO_JOY_CHART.some((note) => note.id === 'tile-14'),
  false,
);
assert.equal(
  ODE_TO_JOY_CHART.some((note) => note.chordId),
  false,
);
```

- [ ] **Step 2: 运行测试并确认旧实现失败**

Run: `node --test tests/song-chart.test.mjs`

Expected: FAIL，原因是当前音符表只有 28 个前八小节音符，且没有 `holdTicksMs`。

- [ ] **Step 3: 恢复原音符，并只在游戏谱面中组合按键**

在 `lib/song-chart.mjs` 恢复：

```js
[
  [64, 1],
  [62, 1],
  [62, 2],
],
```

以及：

```js
[
  [62, 1],
  [60, 1],
  [60, 2],
],
```

增加本曲专用的最小映射：

```js
const HOLD_GROUPS = new Map([
  [13, 14],
  [28, 29],
]);
const HOLD_INDEXES = new Set([13, 28, 46, 52]);
const HOLD_CONTINUATIONS = new Set(HOLD_GROUPS.values());
```

生成谱面时跳过 `HOLD_CONTINUATIONS`，并把组合长键构造成：

```js
const continuation = ODE_TO_JOY_NOTES[HOLD_GROUPS.get(index)];
const durationBeats = continuation
  ? note.durationBeats + continuation.durationBeats
  : note.durationBeats;

return Object.freeze({
  id: `tile-${index}`,
  lane,
  pitch: note.pitch,
  hitAt: beatToMs(note.beat),
  duration: HOLD_INDEXES.has(index) ? durationBeats * SONG_BEAT_MS - 120 : 0,
  ...(continuation ? { holdTicksMs: [note.durationBeats * SONG_BEAT_MS] } : {}),
});
```

奖励索引恢复为原始音符索引 `55..61`。在 `lib/game-engine.d.mts` 的 `ChartNote` 增加：

```ts
holdTicksMs?: number[];
```

- [ ] **Step 4: 运行谱面测试**

Run: `node --test tests/song-chart.test.mjs tests/game-engine.test.mjs`

Expected: PASS；组合长键只占一个可玩对象，底层长按成功、提前松开失败测试仍通过。

- [ ] **Step 5: 提交谱面层改动**

```bash
git add lib/song-chart.mjs lib/game-engine.d.mts tests/song-chart.test.mjs
git commit -m "fix: map repeated notes into one hold"
```

### Task 2: 在长键内部显示第二个声音的节拍标记

**Files:**

- Modify: `app/page.tsx`
- Modify: `app/globals.css`
- Test: `tests/rendered-html.test.mjs`

**Interfaces:**

- Consumes: `ChartNote.holdTicksMs`、现有 `--tile-height` 和 `FALL_MS`。
- Produces: `.hold-tick` 视觉标记；标记随长键移动，不接收点击事件。

- [ ] **Step 1: 写失败测试**

在 `tests/rendered-html.test.mjs` 增加断言，要求服务端代码包含 `holdTicksMs` 渲染和 `.hold-tick` 样式，并要求标记 `pointer-events:none`。

- [ ] **Step 2: 运行测试并确认失败**

Run: `node --test tests/rendered-html.test.mjs`

Expected: FAIL，旧页面没有长键内部标记。

- [ ] **Step 3: 渲染长键节拍标记**

在 `app/page.tsx` 的长键元素内部遍历 `note.holdTicksMs ?? []`。标记距离长键头部的比例按真实时间计算：

```tsx
{
  (note.holdTicksMs ?? []).map((tickMs) => {
    const tileHeight = SHORT_TILE_HEIGHT + (note.duration / FALL_MS) * 100;
    const tickBottom = ((tickMs / FALL_MS) * 100 * 100) / tileHeight;
    return <i key={tickMs} className="hold-tick" style={{ bottom: `${tickBottom}%` }} />;
  });
}
```

在 `app/globals.css` 增加一条横向冰蓝标记线和中央亮点；保持 `pointer-events:none`，不得成为第二个按钮。标记经过判定线时，原始 MP3 中的第二个音同时响起。

- [ ] **Step 4: 运行页面测试**

Run: `node --test tests/rendered-html.test.mjs`

Expected: PASS。

- [ ] **Step 5: 提交模块版视觉改动**

```bash
git add app/page.tsx app/globals.css tests/rendered-html.test.mjs
git commit -m "feat: show beat cues inside hold notes"
```

### Task 3: 同步音频和单文件交付版

**Files:**

- Modify: `public/audio/ode-to-joy.mp3`
- Modify: `public/audio/ode-to-joy.ogg`
- Modify: `交付文件/欢乐键旅-单文件版.html`
- Test: `tests/standalone-mobile.test.mjs`

**Interfaces:**

- Consumes: `scripts/render-song.mjs` 和 `scripts/build-standalone.mjs`。
- Produces: 包含完整两个声音、组合长键及内部标记的单文件 HTML。

- [ ] **Step 1: 写单文件失败测试**

解析单文件中的 `chart`，断言：

```js
const groupedHold = context.chart.find((note) => note.id === 'tile-13-stage-0');
assert.deepEqual([...groupedHold.holdTicksMs], [500]);
assert.equal(
  context.chart.some((note) => note.id === 'tile-14-stage-0'),
  false,
);
assert.match(html, /class="hold-tick"/);
```

- [ ] **Step 2: 确认旧单文件测试失败**

Run: `node --test tests/standalone-mobile.test.mjs`

Expected: FAIL，旧单文件没有节拍标记和完整音符数据。

- [ ] **Step 3: 重新生成音频并同步单文件运行时**

Run:

```bash
node scripts/render-song.mjs
npm run build:standalone
```

在单文件模板的长键 DOM 生成处加入与 React 版相同的 `.hold-tick`，位置使用 `holdTicksMs` 和 `tileHeight(duration)` 计算。不要为标记绑定点击、按下或松开事件。

- [ ] **Step 4: 运行单文件测试**

Run: `node --test tests/standalone-mobile.test.mjs tests/static-export.test.mjs`

Expected: PASS；HTML 小于 1MB，MP3 已内联，谱面没有 `chordId`。

- [ ] **Step 5: 提交交付资产**

```bash
git add public/audio/ode-to-joy.mp3 public/audio/ode-to-joy.ogg tests/standalone-mobile.test.mjs "交付文件/欢乐键旅-单文件版.html"
git commit -m "fix: restore repeated notes in standalone audio"
```

### Task 4: 完整验证

**Files:**

- Verify: `pages-dist/`

**Interfaces:**

- Consumes: 前三项产生的谱面、页面、音频和单文件。
- Produces: 可发布 Pages 目录和可复查证据。

- [ ] **Step 1: 运行完整质量检查**

```bash
npm run test:coverage
npm run lint
npm run format:check
npm run build:pages
git diff --check
```

Expected: 0 项失败；核心行覆盖率不低于 99%，分支覆盖率不低于 85%。

- [ ] **Step 2: 浏览器验证 390×844 手机视口**

依次验证：

1. 普通短键点击一次立即消失并计分。
2. 第一个组合长键只有一个可点击对象。
3. 长键内部标记在第二个声音响起时经过判定线。
4. 玩家始终按住，不需要第二次点击。
5. 提前松开失败，按到尾部成功。
6. 控制台没有错误，页面无横向滚动。

- [ ] **Step 3: 最终提交**

如果格式化或构建产生必要修改：

```bash
git add -A
git commit -m "test: verify long note audio cues"
```

完成标准：旋律音符完整；每个声音都有短键或长键内部节拍标记；长键只需一次持续按住；模块版和单文件版表现一致。
