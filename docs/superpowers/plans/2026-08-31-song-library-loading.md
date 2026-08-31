# 三曲目曲库与真实首屏加载 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不改变现有四轨判定内核的前提下，交付《小星星》《欢乐颂》《卡农》的本地曲库、每曲进度与解锁循环，以及使用真实资源状态的首屏加载页，并保持模块版和单文件版一致可玩。

**Architecture:** 新建一个很小的纯数据 `song-catalog` 模块，负责曲目元数据、进度迁移、解锁和排序；`song-chart` 只负责由确定性音符表生成谱面。React 页面只持有当前曲目、加载与曲库界面状态，仍复用现有 `game-engine`、`audio-clock` 和单一共享音频实例；单文件构建直接内联同一目录、谱面与三段音频，避免维护第二套规则。

**Tech Stack:** React 19 + TypeScript、现有 Vinext 静态构建、原生 Web Audio/HTMLAudioElement、Node `node:test`、CSS、现有 `ffmpeg` 调用；不新增依赖。

**Spec:** `docs/superpowers/specs/2026-08-31-song-library-loading-design.md`

## Global Constraints

- 不复制参考游戏的 Logo、商标、角色、贴图、录音、年龄标识、许可证信息或代码；加载页只使用原创“欢乐键旅”字标、现有粉色吉祥物和原创深蓝琴键伙伴。
- 三首歌顺序固定为 `twinkle`、`ode-to-joy`、`canon`；前两首默认解锁，`totalStars >= 3` 才解锁 `canon`。
- 三首歌均复用 `GAMEPLAY_TUNING`、四轨短键/长键、失败/复活/结算/皇冠循环；正式谱面不产生双键。
- 所有音频由项目确定性音符表合成，模块版输出 MP3 + OGG；单文件版只内联受体积控制的 MP3，交付 HTML 目标不超过 1MB。
- 不新增状态管理库、通用游戏引擎、图表库、分析后端或联网曲库；热曲必须标注为本地推荐。
- 首屏只预载当前已解锁歌曲，最短展示 700ms、完成后 300ms 淡出；8 秒失败显示重试和无声练习；不在首屏申请播放权限。
- 390×844 与 360×800 不横向滚动；固定底栏必须避开 `safe-area-inset-bottom`；`prefers-reduced-motion` 下关闭光带与角色位移动画。

---

## File map

| 文件                                                     | 改动责任                                                                                      |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `lib/song-catalog.mjs`                                   | 新建纯函数：元数据、进度默认值/迁移、选曲回退、解锁、总星和本地推荐排序。                     |
| `lib/song-chart.mjs`                                     | 保留现有《欢乐颂》兼容导出，新增三首确定性音符表、各自谱面与按曲 ID 构建四阶段谱面的入口。    |
| `lib/audio-clock.mjs`                                    | 增加不播放的预载状态计算与有界超时分类；继续使用既有编码回退函数，不创建第二套时钟。          |
| `app/page.tsx`                                           | 启动 `boot` 状态、进度迁移、当前曲目驱动的演奏、全屏曲库、试听和每曲结算写入。                |
| `app/globals.css`                                        | 原创加载舞台、曲库卡片/标签页/空收藏页、可访问焦点和移动端安全区样式。                        |
| `public/assets/loading-key-companion.webp`               | 新生成的原创深蓝琴键伙伴；仅用于加载页，压缩后不超过 150KB。                                  |
| `public/audio/{twinkle,ode-to-joy,canon}.{mp3,ogg}`      | 模块版脚本生成的 64kbps 项目自有合成钢琴音频。                                                |
| `public/audio/standalone/{twinkle,ode-to-joy,canon}.mp3` | 单文件构建专用的 32kbps 单声道音频，避免把模块版质量与单文件体积绑定。                        |
| `scripts/render-song.mjs`                                | 由目录遍历三首音符表，生成 MP3/OGG；复用单一 WAV 合成路径。                                   |
| `scripts/build-standalone.mjs`                           | 将目录、每曲四阶段谱面和三段 MP3 内联到现有交付 HTML。                                        |
| `scripts/build-static.mjs`                               | 维持现有 `dist/client` 整体复制；验收其包含新增 public 音频和加载资产，不另建第二份资源清单。 |
| `交付文件/欢乐键旅-单文件版.html`                        | 保持原生单文件交付物与模块版相同的加载、曲库、试听、解锁和选曲规则。                          |
| `tests/song-catalog.test.mjs`                            | 新增纯目录/存档/解锁/排序边界测试。                                                           |
| `tests/song-chart.test.mjs`                              | 扩展三曲音符表、谱面、时间轴、四轨、长键和无双键测试。                                        |
| `tests/audio-clock.test.mjs`                             | 扩展预载成功、MP3→OGG、双失败和 8 秒超时分类测试。                                            |
| `tests/rendered-html.test.mjs`                           | 断言模块版包含原创加载页、三曲库与正确的本地交互文案。                                        |
| `tests/standalone-mobile.test.mjs`                       | 断言单文件三曲内联、锁定试听、同规则存档、加载页和移动端底栏。                                |
| `tests/static-export.test.mjs`                           | 扩展静态产物检查，确认所有三曲模块版音频已输出。                                              |

## Task 1: 曲目目录、旧存档迁移与解锁规则

**Files:**

- Create: `lib/song-catalog.mjs`
- Create: `tests/song-catalog.test.mjs`

**Interfaces:**

- Consumes: `restoreResources(saved, now)` 返回的现有资源字段。
- Produces: `SONG_CATALOG`, `SONG_IDS`, `createSongProfile(saved, legacyBest)`, `selectPlayableSong(profile, requestedId)`, `isSongUnlocked(profile, songId)`, `getTotalStars(profile)`, `getSongsForTab(profile, tab)`。
- Returned profile shape is exactly `{ selectedSongId: string, favorites: string[], songs: Record<string, { best: number, stars: number }> }`.

- [ ] **Step 1: Write failing catalog tests**

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SONG_CATALOG,
  createSongProfile,
  getSongsForTab,
  getTotalStars,
  isSongUnlocked,
  selectPlayableSong,
} from '../lib/song-catalog.mjs';

test('migrates the old global best into ode-to-joy and defaults to twinkle', () => {
  const profile = createSongProfile(undefined, 42);
  assert.equal(profile.selectedSongId, 'twinkle');
  assert.deepEqual(profile.songs['ode-to-joy'], { best: 42, stars: 0 });
  assert.deepEqual(
    SONG_CATALOG.map((song) => song.id),
    ['twinkle', 'ode-to-joy', 'canon'],
  );
});

test('unlocks canon only at three historical stars and never double-counts runs', () => {
  const profile = createSongProfile(
    { songs: { twinkle: { best: 9, stars: 2 }, 'ode-to-joy': { best: 10, stars: 1 } } },
    0,
  );
  assert.equal(getTotalStars(profile), 3);
  assert.equal(isSongUnlocked(profile, 'canon'), true);
  assert.equal(selectPlayableSong(profile, 'missing'), 'twinkle');
});

test('uses the local recommendation order and only shows saved favorites', () => {
  const profile = createSongProfile({ favorites: ['ode-to-joy'] }, 0);
  assert.deepEqual(
    getSongsForTab(profile, 'hot').map((song) => song.id),
    ['canon', 'ode-to-joy', 'twinkle'],
  );
  assert.deepEqual(
    getSongsForTab(profile, 'favorites').map((song) => song.id),
    ['ode-to-joy'],
  );
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/song-catalog.test.mjs`  
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `lib/song-catalog.mjs`.

- [ ] **Step 3: Implement the smallest compatible pure catalog module**

```js
export const SONG_CATALOG = Object.freeze([
  Object.freeze({
    id: 'twinkle',
    title: '小星星',
    source: '传统民谣',
    difficulty: '简单',
    order: 1,
    unlockStars: 0,
    previewMs: 15_000,
  }),
  Object.freeze({
    id: 'ode-to-joy',
    title: '欢乐颂',
    source: '贝多芬主题旋律',
    difficulty: '简单',
    order: 2,
    unlockStars: 0,
    previewMs: 15_000,
  }),
  Object.freeze({
    id: 'canon',
    title: '卡农',
    source: '帕赫贝尔主题旋律',
    difficulty: '普通',
    order: 3,
    unlockStars: 3,
    previewMs: 15_000,
  }),
]);
export const SONG_IDS = Object.freeze(SONG_CATALOG.map((song) => song.id));
const EMPTY_PROGRESS = Object.freeze({ best: 0, stars: 0 });

export function createSongProfile(saved, legacyBest = 0) {
  const input = saved && typeof saved === 'object' ? saved : {};
  const song = (id) => ({ ...EMPTY_PROGRESS, ...(input.songs?.[id] ?? {}) });
  return {
    selectedSongId: SONG_IDS.includes(input.selectedSongId) ? input.selectedSongId : 'twinkle',
    favorites: SONG_IDS.filter((id) => input.favorites?.includes(id)),
    songs: Object.fromEntries(
      SONG_IDS.map((id) => [
        id,
        id === 'ode-to-joy' && !input.songs ? { ...song(id), best: legacyBest } : song(id),
      ]),
    ),
  };
}
```

Add the remaining exported helpers using only `SONG_CATALOG`: `getTotalStars` sums `songs[id].stars`, `isSongUnlocked` compares that sum to `unlockStars`, `selectPlayableSong` falls back to `twinkle`, and `getSongsForTab` returns catalog, `[canon, ode-to-joy, twinkle]`, or favorites without mutating state. Keep the song profile in its own `joyful-keys-song-profile` local-storage key; do not modify `resource-state.mjs`, which already safely preserves the existing resource save.

- [ ] **Step 4: Run the focused test and existing resource tests**

Run: `node --test tests/song-catalog.test.mjs tests/game-engine.test.mjs`  
Expected: PASS; resource-regeneration and engine behavior remain unchanged.

- [ ] **Step 5: Commit**

```bash
git add lib/song-catalog.mjs tests/song-catalog.test.mjs tests/game-engine.test.mjs
git commit -m "feat: add local song catalog progress"
```

### Task 2: 三首确定性音符表、四轨谱面和原声音频

**Files:**

- Modify: `lib/song-chart.mjs:1-185`
- Modify: `scripts/render-song.mjs:1-75`
- Modify: `tests/song-chart.test.mjs:1-101`

**Interfaces:**

- Consumes: `SONG_IDS` from `lib/song-catalog.mjs`.
- Produces: `getSongDefinition(songId)`, `getSongChart(songId)`, `createPerformanceChart(songId = 'ode-to-joy')`, plus existing `ODE_TO_JOY_NOTES`, `ODE_TO_JOY_CHART`, `SONG_END_MS`, `beatToMs` compatibility exports.
- A song definition is `{ id, bpm, leadInMs, notes, chart, endMs, audio: { mp3, ogg } }`; note entries are `{ id, pitch, beat, durationBeats, velocity }`; chart entries retain `{ id, lane, pitch, hitAt, duration, holdTicksMs? }`.

- [ ] **Step 1: Write failing multi-song chart tests**

```js
test('builds all three songs from one note table each without formal double notes', async () => {
  const { getSongDefinition, getSongChart, createPerformanceChart } =
    await import('../lib/song-chart.mjs');
  for (const id of ['twinkle', 'ode-to-joy', 'canon']) {
    const song = getSongDefinition(id);
    const chart = getSongChart(id);
    assert.equal(song.id, id);
    assert.equal(new Set(chart.map((note) => note.lane)).size, 4);
    assert.ok(chart.filter((note) => note.duration > 0).length >= 3);
    assert.equal(
      chart.some((note) => note.chordId),
      false,
    );
    assert.equal(createPerformanceChart(id).length, chart.length * 4);
    assert.match(song.audio.mp3, new RegExp(`/audio/${id}\\.mp3$`));
  }
});

test('the audio and tile clocks share every melody onset', async () => {
  const { getSongDefinition, getSongChart } = await import('../lib/song-chart.mjs');
  for (const id of ['twinkle', 'ode-to-joy', 'canon']) {
    const song = getSongDefinition(id);
    const hits = new Set(getSongChart(id).map((note) => note.hitAt));
    assert.ok(
      song.notes.every(
        (note) =>
          hits.has(song.leadInMs + note.beat * (60_000 / song.bpm)) || note.isHoldContinuation,
      ),
    );
  }
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/song-chart.test.mjs`  
Expected: FAIL because `getSongDefinition` and `getSongChart` do not exist.

- [ ] **Step 3: Generalize the existing chart generator without changing old ODE imports**

Use a single `createSongDefinition({ id, bpm, bars, holdGroups, holdIndexes, rewards })` helper inside `lib/song-chart.mjs`; it constructs notes, then chart, then `endMs`. Keep the existing ODE bar array and exports by assigning them from `getSongDefinition('ode-to-joy')`.

Use these deterministic melody pitches and beat durations for the new songs (each `[pitch, durationBeats]` entry is the source used by both chart and audio):

```js
const TWINKLE_BARS = [
  [
    [60, 1],
    [60, 1],
    [67, 1],
    [67, 1],
  ],
  [
    [69, 1],
    [69, 1],
    [67, 2],
  ],
  [
    [65, 1],
    [65, 1],
    [64, 1],
    [64, 1],
  ],
  [
    [62, 1],
    [62, 1],
    [60, 2],
  ],
  [
    [67, 1],
    [67, 1],
    [65, 1],
    [65, 1],
  ],
  [
    [64, 1],
    [64, 1],
    [62, 2],
  ],
  [
    [67, 1],
    [67, 1],
    [65, 1],
    [65, 1],
  ],
  [
    [64, 1],
    [64, 1],
    [62, 2],
  ],
  [
    [60, 1],
    [60, 1],
    [67, 1],
    [67, 1],
  ],
  [
    [69, 1],
    [69, 1],
    [67, 2],
  ],
  [
    [65, 1],
    [65, 1],
    [64, 1],
    [64, 1],
  ],
  [
    [62, 1],
    [62, 1],
    [60, 2],
  ],
];
const CANON_BARS = [
  [
    [69, 1],
    [66, 1],
    [67, 1],
    [64, 1],
  ],
  [
    [66, 1],
    [62, 1],
    [64, 1],
    [61, 1],
  ],
  [
    [62, 1],
    [69, 1],
    [66, 1],
    [67, 1],
  ],
  [
    [64, 1],
    [66, 1],
    [62, 1],
    [64, 1],
  ],
  [
    [69, 1],
    [66, 1],
    [67, 1],
    [64, 1],
  ],
  [
    [66, 1],
    [62, 1],
    [64, 1],
    [61, 1],
  ],
  [
    [62, 1],
    [64, 1],
    [66, 1],
    [67, 1],
  ],
  [
    [69, 1],
    [67, 1],
    [66, 1],
    [64, 1],
  ],
  [
    [62, 1],
    [64, 1],
    [66, 1],
    [62, 1],
  ],
  [
    [66, 1],
    [67, 1],
    [69, 1],
    [66, 1],
  ],
  [
    [67, 1],
    [64, 1],
    [66, 1],
    [62, 1],
  ],
  [
    [64, 1],
    [61, 1],
    [62, 2],
  ],
  [
    [69, 1],
    [66, 1],
    [67, 1],
    [64, 1],
  ],
  [
    [66, 1],
    [62, 1],
    [64, 1],
    [61, 1],
  ],
  [
    [62, 1],
    [64, 1],
    [66, 1],
    [67, 1],
  ],
  [
    [69, 1],
    [67, 1],
    [66, 1],
    [64, 1],
  ],
];
```

Set Twinkle to 112 BPM with hold indices `[6, 13, 20]`. Define `const CANON_64_BARS = [...CANON_BARS, ...CANON_BARS]`, use it at 126 BPM with hold indices `[11, 27, 47, 75, 91, 111]`, and set `leadInMs: 3000`; 128 beats at 126 BPM plus this lead-in is about 63.95 seconds, so no silent padding is needed. Leave each hold in a lane different from the immediately preceding same-lane tile. Continue to use all four lane mappings, applying an index rotation when a pitch mapping repeats consecutively.

- [ ] **Step 4: Make synthesis iterate the catalog rather than a single filename**

```js
for (const id of SONG_IDS) {
  const song = getSongDefinition(id);
  const wavPath = path.join(outputDir, `${id}.tmp.wav`);
  const samples = renderSongPcm(song);
  await writeFile(wavPath, createWav(samples));
  for (const [extension, codec] of [
    ['mp3', 'libmp3lame'],
    ['ogg', 'libvorbis'],
  ]) {
    encodeWithFfmpeg(wavPath, path.join(outputDir, `${id}.${extension}`), codec);
  }
  await rm(wavPath);
}
```

`renderSongPcm(song)` must use `song.leadInMs + note.beat * (60_000 / song.bpm)` for oscillator starts, `note.durationBeats` for envelope duration, one mono 44.1kHz buffer, and the existing three-part sine timbre. Encode the module MP3/OGG at 64kbps. From the same temporary WAV, additionally encode `public/audio/standalone/<id>.mp3` at 32kbps mono; do not import external sound files.

- [ ] **Step 5: Run focused chart/audio generation checks**

Run: `node --test tests/song-chart.test.mjs && node scripts/render-song.mjs && Get-ChildItem public/audio/twinkle.*,public/audio/ode-to-joy.*,public/audio/canon.* | Select-Object Name,Length`  
Expected: PASS; six audio files exist and each chart/audio timeline test passes.

- [ ] **Step 6: Commit**

```bash
git add lib/song-chart.mjs scripts/render-song.mjs tests/song-chart.test.mjs public/audio
git commit -m "feat: add deterministic three-song charts and audio"
```

### Task 3: 当前曲目驱动的演奏与每曲结算存档

**Files:**

- Modify: `app/page.tsx:1-1200`
- Modify: `tests/rendered-html.test.mjs:1-130`
- Modify: `tests/game-engine.test.mjs:1-420`

**Interfaces:**

- Consumes: `SongProfile` helpers from `lib/song-catalog.mjs` and `getSongDefinition(id)`, `createPerformanceChart(id)` from `lib/song-chart.mjs`.
- Produces: `selectedSongId` state in `Home`; `PlayScreen` receives `songId`, `song`, `onRunComplete`; a result updates `profile.songs[songId]` exactly once.
- `Resources.best` remains a legacy global maximum and becomes `Math.max(...Object.values(profile.songs).map(({ best }) => best))` after a result.

- [ ] **Step 1: Write failing source-level behavior assertions**

```js
test('selects a real chart and audio source per song instead of a global ODE constant', async () => {
  const source = await readFile(new URL('../app/page.tsx', import.meta.url), 'utf8');
  assert.match(source, /createPerformanceChart\(songId\)/);
  assert.match(source, /getSongDefinition\(songId\)/);
  assert.match(source, /song\.audio\.mp3/);
  assert.match(source, /profile\.songs\[songId\]/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm run build && node --test tests/rendered-html.test.mjs`  
Expected: FAIL because `PlayScreen` still uses `RUN_CHART`, `AUDIO_URLS` and `ODE_TO_JOY_NOTES`.

- [ ] **Step 3: Replace global run constants with a selected-song dependency**

In `Home`, restore `joyful-keys-song-profile` by calling `createSongProfile(parsed, restored.best)`. Keep the profile in a `useState`, persist it under the same key whenever selection/favorite/result changes, and choose an initial playable ID through `selectPlayableSong`.

Change the play screen signature to:

```ts
function PlayScreen({
  songId,
  song,
  onRunComplete,
  ...existingProps
}: {
  songId: string;
  song: ReturnType<typeof getSongDefinition>;
  onRunComplete: (songId: string, score: number, stars: number) => void;
  // existing props stay unchanged
});
```

Inside `PlayScreen`, use `useMemo(() => createPerformanceChart(songId), [songId])`, compute `runEndMs` from `song.endMs * 4`, and pass `song` into `prepareEncodedAudio(song.audio)` and `scheduleSynthSong(song, songTimeMs, rate)`. Replace `AUDIO_URLS`, `RUN_CHART`, `RUN_END_MS`, `FIRST_REWARD_AT`, and `ODE_TO_JOY_NOTES` references with these scoped values. On the existing guarded result commit, calculate stars from final note states: 3 when no note is `missed`, 2 when exactly one note is `missed`, otherwise 1; call `onRunComplete(songId, score, stars)` before showing `Results`. The existing ref must continue preventing duplicate reward and score writes.

- [ ] **Step 4: Preserve engine behavior with a compact multi-chart test**

```js
test('all catalog charts run through the existing short-key and hold paths', async () => {
  const { getSongChart } = await import('../lib/song-chart.mjs');
  const { createGameEngine } = await import('../lib/game-engine.mjs');
  for (const id of ['twinkle', 'ode-to-joy', 'canon']) {
    const notes = getSongChart(id);
    const game = createGameEngine({ notes });
    const short = notes.find((note) => note.duration === 0);
    const hold = notes.find((note) => note.duration > 0);
    assert.notEqual(game.tapLane(short.lane, short.hitAt).kind, 'miss');
    assert.equal(game.pressLane(hold.lane, hold.hitAt).kind, 'hold-start');
  }
});
```

- [ ] **Step 5: Run build and the focused suite**

Run: `npm run build && node --test tests/game-engine.test.mjs tests/rendered-html.test.mjs tests/song-catalog.test.mjs`  
Expected: PASS; an old profile still opens on Twinkle while the old ODE best is visible in ODE data.

- [ ] **Step 6: Commit**

```bash
git add app/page.tsx tests/game-engine.test.mjs tests/rendered-html.test.mjs
git commit -m "feat: play and save progress per selected song"
```

### Task 4: 全屏曲库、热曲、收藏与 15 秒试听

**Files:**

- Modify: `app/page.tsx:218-490`
- Modify: `app/globals.css:1-430`
- Modify: `tests/rendered-html.test.mjs:1-130`

**Interfaces:**

- Consumes: `getSongsForTab(profile, tab)`, `isSongUnlocked(profile, id)`, `getSongDefinition(id)`.
- Produces: `LibraryScreen` local component with `tab: 'library' | 'hot' | 'favorites'`, `previewSongId: string | null`; `startSelectedSong(id)` and `toggleFavorite(id)` in `Home`.
- Preview contract: `startPreview(song)` starts `audio.currentTime = 0`, pauses at `Math.min(song.previewMs, 15000)`, and returns a cleanup function that always pauses and resets current time.

- [ ] **Step 1: Write failing UI assertions**

```js
test('ships a full-screen local song library instead of the old two-button modal', async () => {
  const source = await readFile(new URL('../app/page.tsx', import.meta.url), 'utf8');
  const css = await readFile(new URL('../app/globals.css', import.meta.url), 'utf8');
  assert.match(source, /本地推荐/);
  assert.match(source, /还没有收藏歌曲/);
  assert.match(source, /累计获得 3 星后解锁/);
  assert.match(source, /previewMs/);
  assert.match(css, /\.song-library-screen/);
  assert.match(css, /padding-bottom: max\([^)]*safe-area-inset-bottom/);
});
```

- [ ] **Step 2: Run the assertion to verify it fails**

Run: `npm run build && node --test tests/rendered-html.test.mjs`  
Expected: FAIL because the lobby still renders `lobby-modal` with a static ODE card.

- [ ] **Step 3: Implement a dedicated screen, not an expanded modal**

Replace only the `panel === 'library'` branch with `<LibraryScreen ... />`; keep settings and skins in their existing modal. `LibraryScreen` must render:

```tsx
<main className="song-library-screen" aria-label="曲库">
  <ResourceBar resources={resources} />
  <section className="song-list" aria-live="polite">
    {/* cards */}
  </section>
  <nav className="song-library-tabs" aria-label="曲库导航">
    <button onClick={onBack}>返回</button>
    <button aria-pressed={tab === 'library'}>曲库</button>
    <button aria-pressed={tab === 'hot'}>热曲</button>
    <button aria-pressed={tab === 'favorites'}>收藏</button>
  </nav>
</main>
```

For every card render a CSS-drawn numbered side rail, text `简单` or `普通`, title/source, three text star shapes drawn by CSS pseudo-elements, a real button named `收藏`/`取消收藏`, a `试听`/`停止试听` button, and one primary action. The primary action is `开始` if unlocked, otherwise disabled with `累计获得 3 星后解锁`; do not offer diamond purchase. Show `本地推荐` above the hot list. Empty favorites show `还没有收藏歌曲` plus a button that sets `tab` to `library`.

- [ ] **Step 4: Implement one-audio preview cleanup path**

```ts
const previewStopRef = useRef<(() => void) | null>(null);
const stopPreview = () => {
  previewStopRef.current?.();
  previewStopRef.current = null;
  setPreviewSongId(null);
};

const startPreview = async (song: SongDefinition) => {
  stopPreview();
  const audio = getSharedAudio();
  await prepareEncodedAudio(song.audio);
  audio.currentTime = 0;
  await audio.play();
  const timer = window.setTimeout(stopPreview, Math.min(song.previewMs, 15_000));
  previewStopRef.current = () => {
    window.clearTimeout(timer);
    audio.pause();
    audio.currentTime = 0;
  };
  setPreviewSongId(song.id);
};
```

Call `stopPreview` before leaving library, changing tab, starting a game, unmounting, and when a new preview starts. Never mutate profile, resources, score, stars or selected song on preview.

- [ ] **Step 5: Add CSS using existing blue lobby palette and verify focus/motion behavior**

Use scroll containment on `.song-list`, `overscroll-behavior: contain`, a fixed safe-area-aware tab bar, and `button:focus-visible` outline. Under `prefers-reduced-motion: reduce`, remove card entrance transitions and any progress shimmer; do not remove button focus styling.

- [ ] **Step 6: Run focused tests**

Run: `npm run build && node --test tests/rendered-html.test.mjs tests/song-catalog.test.mjs`  
Expected: PASS; the generated HTML contains the three tab labels and all source-level interactions.

- [ ] **Step 7: Commit**

```bash
git add app/page.tsx app/globals.css tests/rendered-html.test.mjs
git commit -m "feat: add local song library and preview"
```

### Task 5: 真实首屏加载状态、音频预载与降级

**Files:**

- Modify: `lib/audio-clock.mjs:1-78`
- Modify: `tests/audio-clock.test.mjs:1-102`
- Modify: `app/page.tsx:21-220,218-490`
- Modify: `app/globals.css:1-180`
- Create: `public/assets/loading-key-companion.webp`

**Interfaces:**

- Consumes: `createSongProfile`, `selectPlayableSong`, `getSongDefinition`, existing `loadAudioWithFallback` and `waitForAudio` logic.
- Produces: `phase: 'boot' | ...existing Phase`; `getBootProgress(completed: Set<'storage'|'ui'|'catalog'|'audio'|'ready'>): number`; `BootScreen({ progress, status, failure, onRetry, onSilentPractice })`.
- `getBootProgress` uses exact weights `{ storage: 10, ui: 25, catalog: 20, audio: 40, ready: 5 }` and must return an integer 0–100.

- [ ] **Step 1: Write failing deterministic loader tests**

```js
test('calculates real weighted boot progress and identifies an eight-second timeout', async () => {
  const { getBootProgress, classifyPreloadFailure } = await import('../lib/audio-clock.mjs');
  assert.equal(getBootProgress(new Set(['storage', 'ui', 'catalog'])), 55);
  assert.equal(getBootProgress(new Set(['storage', 'ui', 'catalog', 'audio', 'ready'])), 100);
  assert.deepEqual(classifyPreloadFailure(new Error('加载超时 /audio/twinkle.mp3')), {
    kind: 'timeout',
    retryable: true,
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test tests/audio-clock.test.mjs`  
Expected: FAIL because boot progress helpers do not exist.

- [ ] **Step 3: Add pure boot helpers and keep audio fallback in one place**

```js
const BOOT_WEIGHTS = Object.freeze({ storage: 10, ui: 25, catalog: 20, audio: 40, ready: 5 });
export function getBootProgress(completed) {
  return Object.entries(BOOT_WEIGHTS).reduce(
    (total, [key, weight]) => total + (completed.has(key) ? weight : 0),
    0,
  );
}
export function classifyPreloadFailure(error) {
  const message = error instanceof Error ? error.message : 'audio unavailable';
  return { kind: /超时|timeout/i.test(message) ? 'timeout' : 'audio', retryable: true };
}
```

Retain `loadAudioWithFallback` unchanged for MP3→OGG→synth/silent behavior; it is the only encoder fallback. `getBootProgress` must not touch browser APIs, making it testable in Node.

- [ ] **Step 4: Implement the boot effect with no autoplay**

Set initial phase to `boot`. In one cancellable `useEffect`: (1) parse/migrate storage and mark `storage`; (2) wait for the existing mascot image and `loading-key-companion.webp` image `load`/`error`, then mark `ui`; (3) resolve selected playable song and mark `catalog`; (4) call `prepareEncodedAudio(song.audio)` but never call `audio.play()`, then mark `audio`; (5) mark `ready`, wait only for `Math.max(0, 700 - elapsedMs)`, then set `bootFading`, wait 300ms and enter `lobby`. A failed encoded load leaves `phase === 'boot'`, displays the specific failure type and offers `重新尝试` plus `无声练习`; the latter enters lobby with `bootAudioMode = 'silent-practice'`.

`BootScreen` must show version `v0.4.0`, the exact project title `欢乐键旅`, text `正在加载：${status} ${progress}%`, a CSS width transition based on `progress`, and `请合理安排游戏时间`. It must not render reference branding, legal/permit copy, age-badge imagery, a mini-program capsule, or copied character likeness.

- [ ] **Step 5: Generate and optimize the original loading companion**

Use the `imagegen` skill before this action. Generate a transparent WebP-friendly asset with this prompt:

```text
Original cute deep navy-blue rounded piano-key mascot, small teal quiff, two large friendly blue eyes, white scarf-like collar, seated on a glowing cyan piano-key runway, soft cyan and lavender rim light, toy-like 3D mobile game render, no text, no logos, no resemblance to existing game characters, isolated transparent background, centered full body, portrait composition.
```

Inspect the output visually; crop transparent margins, encode as `public/assets/loading-key-companion.webp`, and keep it at or below 150KB. Record the tool-provided stable generation ID and prompt in an HTML comment near the asset import or in `docs/assets.md`; do not claim a generated asset is accepted until inspected.

- [ ] **Step 6: Add CSS and reduced-motion behavior**

Create `.boot-screen`, `.boot-stage`, `.boot-wordmark`, `.boot-characters`, `.boot-progress`, `.boot-error` with deep blue/cyan/lavender gradients, low-contrast light bands and perspective keyboard stripes. Animation must use transforms/opacity only; the reduced-motion media query sets animations and transitions to none while leaving loader status readable.

- [ ] **Step 7: Run focused tests and asset budget check**

Run: `npm run build && node --test tests/audio-clock.test.mjs tests/rendered-html.test.mjs && (Get-Item public/assets/loading-key-companion.webp).Length`  
Expected: PASS; companion file is no larger than `153600` bytes.

- [ ] **Step 8: Commit**

```bash
git add lib/audio-clock.mjs tests/audio-clock.test.mjs app/page.tsx app/globals.css public/assets/loading-key-companion.webp docs/assets.md tests/rendered-html.test.mjs
git commit -m "feat: add real boot loading experience"
```

### Task 6: 单文件构建保持三曲规则和加载页一致

**Files:**

- Modify: `scripts/build-standalone.mjs:1-20`
- Modify: `交付文件/欢乐键旅-单文件版.html`
- Modify: `tests/standalone-mobile.test.mjs:1-245`

**Interfaces:**

- Consumes: `SONG_CATALOG`, `createSongProfile`, `getSongDefinition`, `createPerformanceChart` and `public/audio/standalone/<id>.mp3`.
- Produces: one HTML whose runtime has `SONGS`, `songProfile`, `selectedSongId`, `chartForSong(songId)`, one active `songAudio`, and the same `{ selectedSongId, favorites, songs }` local-storage shape.

- [ ] **Step 1: Write failing standalone parity tests**

```js
test('standalone embeds all catalog rules and audio while preserving the size budget', async () => {
  const html = await readFile(gameFile, 'utf8');
  assert.match(html, /var SONGS=\{/);
  assert.match(html, /"twinkle"/);
  assert.match(html, /"ode-to-joy"/);
  assert.match(html, /"canon"/);
  assert.equal((html.match(/data:audio\/mpeg;base64,/g) ?? []).length, 3);
  assert.match(html, /累计获得 3 星后解锁/);
  assert.match(html, /正在加载：/);
  assert.ok((await stat(gameFile)).size <= 1_000_000);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm run build:standalone && node --test tests/standalone-mobile.test.mjs`  
Expected: FAIL because the runtime has only `SONG_AUDIO` and a single ODE `chart`.

- [ ] **Step 3: Make the build inject three compact MP3 data URLs and JSON generated from module source**

```js
const songs = Object.fromEntries(
  await Promise.all(
    SONG_IDS.map(async (id) => {
      const song = getSongDefinition(id);
      const mp3 = await readFile(new URL(`../public/audio/standalone/${id}.mp3`, import.meta.url));
      return [
        id,
        {
          ...song,
          chart: createPerformanceChart(id),
          audio: `data:audio/mpeg;base64,${mp3.toString('base64')}`,
        },
      ];
    }),
  ),
);
const runtime = `var SONGS=${JSON.stringify(songs)},songProfile=loadSongProfile(),selectedSongId=songProfile.selectedSongId;`;
```

Replace the previous `SONG_AUDIO`/single `chart` injection and update the original HTML runtime so `startRun`, `tone`, `currentTime`, chart rendering, results and library all read `SONGS[selectedSongId]`. Keep a single active `Audio` element; preview pauses/resets before play. Implement the same `localStorage` migration with malformed JSON falling back to Twinkle. The single-file build always reads its separate 32kbps files; retain module OGG plus 64kbps MP3.

- [ ] **Step 4: Add direct runtime tests for lock/preview boundaries**

```js
test('standalone treats locked canon preview as non-scoring and unlocks at exactly three stars', async () => {
  const html = await readFile(gameFile, 'utf8');
  assert.match(html, /function isSongUnlocked\(id\)/);
  assert.match(html, /function startPreview\(id\)/);
  assert.match(html, /setTimeout\(stopPreview,15000\)/);
  assert.match(html, /totalStars\(\)>=3/);
});
```

- [ ] **Step 5: Run single-file suite and build Pages directory**

Run: `npm run build:standalone && node --test tests/standalone-mobile.test.mjs && npm run build:pages`  
Expected: PASS; `pages-dist/index.html` is the updated single-file game.

- [ ] **Step 6: Commit**

```bash
git add scripts/build-standalone.mjs 交付文件/欢乐键旅-单文件版.html tests/standalone-mobile.test.mjs pages-dist
git commit -m "feat: sync standalone song library and boot flow"
```

### Task 7: 静态产物、完整自动验证与移动端人工验收

**Files:**

- Modify: `tests/static-export.test.mjs:1-45`
- Modify: `tests/rendered-html.test.mjs:1-130`
- Modify: `README.md` (only if it already describes the playable entry; append actual catalog/command facts)

**Interfaces:**

- Consumes: final module build, final standalone build, generated assets/audio.
- Produces: test evidence that static and standalone artifacts carry all required resources; a concise README run/build note if missing.

- [ ] **Step 1: Write failing static artifact assertions**

```js
test('static export contains every selected-song audio resource', async () => {
  const outputDir = await mkdtemp(path.join(tmpdir(), 'joyful-keys-static-'));
  await exporter.buildStaticSite({ distDir: new URL('../dist/', import.meta.url), outputDir });
  for (const id of ['twinkle', 'ode-to-joy', 'canon']) {
    assert.ok((await stat(path.join(outputDir, 'audio', `${id}.mp3`))).size > 0);
    assert.ok((await stat(path.join(outputDir, 'audio', `${id}.ogg`))).size > 0);
  }
  assert.ok(
    (await stat(path.join(outputDir, 'assets', 'loading-key-companion.webp'))).size <= 150_000,
  );
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm run build && node --test tests/static-export.test.mjs`  
Expected: FAIL until the new audio and companion generation work is complete; the existing `cp(dist/client, outputDir)` is intentionally the single static-copy path.

- [ ] **Step 3: Verify the existing static-copy path rather than adding a duplicate resource list**

Keep `scripts/build-static.mjs` unchanged: it already recursively copies the built `dist/client` directory, which is the source of all browser-served public files. The new assertion proves that Vite/Vinext has included the six generated audio files and companion asset in that one output. Do not add a second manual resource list that can drift from the module build.

- [ ] **Step 4: Run all deterministic checks**

Run:

```powershell
npm test
npm run lint
npm run format:check
npm run build:pages
git diff --check
(Get-Item '交付文件/欢乐键旅-单文件版.html').Length
```

Expected: all commands exit `0`; coverage stays at or above the current package threshold (99% lines, 85% branches); single HTML is `<= 1048576` bytes.

- [ ] **Step 5: Perform browser acceptance on a fresh local/static URL**

Run a new browser tab rather than reusing a stale handle. At both 390×844 and 360×800, record screenshots for: boot at nonzero progress, lobby after 100%, all three library tabs, locked Canon preview, Canon after a seeded 3-star local profile, a short key, a long key, and results. Exercise:

```text
boot -> lobby -> 曲库 -> 小星星开始 -> 完成/结算 -> 刷新
boot -> 曲库 -> 卡农试听15秒 -> 返回
seed twinkle stars=3 -> 刷新 -> 曲库 -> 卡农开始 -> 失败/复活 -> 结算
```

Confirm no horizontal scroll, fixed bottom tabs are above the safe area, preview never enters score state, page does not call `audio.play()` until a preview/start click, and browser console has no errors. If audio cannot be verified in the available browser, report that limitation rather than marking the audio path passed.

- [ ] **Step 6: Commit documentation and final test edits**

```bash
git add tests/static-export.test.mjs tests/rendered-html.test.mjs README.md
git commit -m "test: verify three-song static delivery"
```

## Review checklist before executing the next task

- [ ] Every song uses exactly one note table for both audio onset and tile onset.
- [ ] Existing `ODE_TO_JOY_*`, `SONG_END_MS`, `beatToMs()` consumers still work before refactoring their callers.
- [ ] `canon` is unreachable by start button at 0–2 stars and reachable at 3 stars; no currency path exists.
- [ ] Preview always stops on tab switch/back/start/unmount and writes no resources or progress.
- [ ] Boot progress totals exactly 100, has both retry and silent-practice outcome, and never asks autoplay permission.
- [ ] Module static output and standalone output both contain the three same IDs, audio mappings, selected-song fallback, and loader copy.
- [ ] The implementation uses only original project visual assets and synthesized audio; the generated companion was visually inspected.
