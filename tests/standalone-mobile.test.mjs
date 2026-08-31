import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';
import vm from 'node:vm';

const gameFile = new URL('../交付文件/欢乐键旅-单文件版.html', import.meta.url);
const run = promisify(execFile);

test('standalone build is idempotent', async () => {
  const script = new URL('../scripts/build-standalone.mjs', import.meta.url);
  await run(process.execPath, [fileURLToPath(script)]);
  await run(process.execPath, [fileURLToPath(script)]);
  const html = await readFile(gameFile, 'utf8');

  assert.equal((html.match(/\/\* STANDALONE_SYNC_START \*\//g) ?? []).length, 1);
  assert.equal((html.match(/id="standalone-sync-style"/g) ?? []).length, 1);
});

function chartForSong(html, songId = 'ode-to-joy') {
  const block = html.match(/var SONGS=\{[\s\S]*?(?=\s*function load\(\))/)?.[0];
  assert.ok(block, 'song setup must be present');
  const context = {};
  vm.runInNewContext(`${block}; output = SONGS[${JSON.stringify(songId)}].chart`, context);
  return context.output;
}

test('standalone embeds all catalog rules and audio within the size budget', async () => {
  const html = await readFile(gameFile, 'utf8');

  assert.match(html, /var SONGS=\{/);
  assert.match(html, /"twinkle"/);
  assert.match(html, /"ode-to-joy"/);
  assert.match(html, /"canon"/);
  assert.equal((html.match(/data:audio\/mpeg;base64,/g) ?? []).length, 3);
  assert.match(html, /function chartForSong\(id\)/);
  assert.match(html, /function isSongUnlocked\(id\)\{return id!=="canon"\|\|totalStars\(\)>=3\}/);
  assert.match(html, /setTimeout\(stopPreview,15000\)/);
  assert.doesNotMatch(html, /^\s{4}load\(\);renderLobby\(\);$/m);
  assert.ok(
    html.indexOf('STANDALONE_SYNC_START') < html.lastIndexOf('})();'),
    'standalone enhancements must stay inside the legacy runtime scope',
  );
  assert.match(html, /累计获得 3 星后解锁/);
  assert.match(html, /正在加载：/);
  assert.ok((await stat(gameFile)).size <= 1_000_000);
});

test('standalone chart needs one press per short note and no lead tap for a hold', async () => {
  const html = await readFile(gameFile, 'utf8');
  const chart = chartForSong(html);

  assert.equal(
    chart.some((note) => note.chordId),
    false,
  );
  const groupedHold = chart.find((note) => note.id === 'tile-13-stage-0');
  assert.deepEqual([...groupedHold.holdTicksMs], [500]);
  assert.equal(
    chart.some((note) => note.id === 'tile-14-stage-0'),
    false,
  );
  assert.match(html, /class="hold-tick"/);
  for (const [index, note] of chart.entries()) {
    if (note.duration <= 0) continue;
    const previous = chart[index - 1];
    assert.ok(!previous || previous.lane !== note.lane || note.hitAt - previous.hitAt > 500);
  }
});

test('standalone build leaves recovery time after long notes', async () => {
  const html = await readFile(gameFile, 'utf8');
  const chart = chartForSong(html);

  const holdIndex = chart.findIndex((note) => note.duration > 0);
  const hold = chart[holdIndex];
  const next = chart.slice(holdIndex + 1).find((note) => note.hitAt > hold.hitAt);
  assert.ok(hold);
  assert.ok(next.hitAt - (hold.hitAt + hold.duration) >= 120);
});

test('standalone build keeps mobile layout and touch input working on older browsers', async () => {
  const html = await readFile(gameFile, 'utf8');
  assert.match(html, /\.shell\{min-height:100vh;min-height:100svh;/);
  assert.match(html, /\.screen\{[^}]*height:100vh;height:100svh;/);

  const handler = html.match(/lane\.onpointerdown=function\(e\)\{[^}]+\}/)?.[0];
  assert.ok(handler, 'pointer-down handler must be present');
  assert.ok(handler.indexOf('pressLane') < handler.indexOf('setPointerCapture'));
});

test('standalone pointer cancellation does not release a held note early', async () => {
  const html = await readFile(gameFile, 'utf8');
  const releaseLane = html.match(
    /function releaseLane\(lane(?:,cancelled)?\)\{[\s\S]*?\n {4}\}/,
  )?.[0];
  assert.ok(releaseLane, 'hold release handler must be present');

  const context = {};
  vm.runInNewContext(
    `
    var phase="playing", failure="", now=1_100;
    var notes=[{lane:1,status:"holding",hitAt:1_000,duration:800}];
    var GAMEPLAY_TUNING={holdReleaseMs:120};
    function currentTime(){return now}
    function fail(reason){failure=reason}
    function completeHold(note){note.status="hit"}
    ${releaseLane}
    releaseLane(1,true);
    output={status:notes[0].status,failure:failure};`,
    context,
  );

  assert.deepEqual({ ...context.output }, { status: 'holding', failure: '' });
});

test('standalone build renders infinite stamina', async () => {
  const html = await readFile(gameFile, 'utf8');
  const resources = html.match(/var resources=\{[^;]+\};/)?.[0];
  const resourcesHtml = html.match(/function resourcesHtml\(\)\{[^}]+\}/)?.[0];
  assert.ok(resources && resourcesHtml, 'resource renderer must be present');

  const context = {};
  vm.runInNewContext(`${resources}${resourcesHtml};output=resourcesHtml()`, context);
  assert.match(context.output, /体力 <b>∞<\/b>/);
});

test('standalone build gives late double notes the low-score judgement', async () => {
  const html = await readFile(gameFile, 'utf8');
  const tuning = html.match(/var GAMEPLAY_TUNING=\{[^;]+\};/)?.[0];
  const inputRuntime = html.match(/function inWindow[\s\S]*?(?=\s*function releaseLane)/)?.[0];
  assert.ok(tuning && inputRuntime, 'standalone input runtime must be present');

  const context = {};
  vm.runInNewContext(
    `${tuning}
    var now=1200,phase="playing",combo=0,score=0,feedback="",failed="";
    var notes=[
      {id:"left",lane:0,hitAt:1000,duration:0,chordId:"c1",status:"pending"},
      {id:"right",lane:3,hitAt:1000,duration:0,chordId:"c1",status:"pending"}
    ];
    function currentTime(){return now}
    function fail(reason){failed=reason}
    function setFeedback(value){feedback=value}
    function showHitEffect(){}
    function tone(){}
    function updateHud(){}
    ${inputRuntime}
    pressLane(0);now=1300;pressLane(3);
    output={score:score,feedback:feedback,failed:failed};`,
    context,
  );

  assert.deepEqual({ ...context.output }, { score: 2, feedback: '稍晚', failed: '' });
});

test('standalone playfield follows the playing media clock', async () => {
  const html = await readFile(gameFile, 'utf8');
  const currentTime = html.match(/function currentTime\(\)\{[^}]+\}/)?.[0];
  assert.ok(currentTime, 'media clock function must be present');

  const context = {
    songAudio: { currentTime: 2.5 },
    audioClockActive: true,
    anchorSong: 36_000,
    anchorReal: 1_000,
    playbackRate: 1.5,
    performance: { now: () => 99_000 },
  };
  vm.runInNewContext(`${currentTime};output=currentTime()`, context);

  assert.equal(context.output, 38_500);
});

test('standalone hit feedback is a short neutral click instead of a second melody note', async () => {
  const html = await readFile(gameFile, 'utf8');
  const tone = html.match(/function tone\(pitch,longTone\)\{[\s\S]*?\n {4}\}/)?.[0];
  assert.ok(tone, 'tap feedback function must be present');

  const events = {};
  function AudioContext() {
    this.currentTime = 10;
    this.destination = {};
    this.createOscillator = () => {
      const oscillator = {
        type: '',
        frequency: { value: 0 },
        connect: (node) => node,
        start: (at) => {
          events.start = at;
        },
        stop: (at) => {
          events.stop = at;
          events.frequency = oscillator.frequency.value;
          events.type = oscillator.type;
        },
      };
      return oscillator;
    };
    this.createGain = () => ({
      gain: {
        setValueAtTime() {},
        exponentialRampToValueAtTime: (value) => {
          events.peakGain = Math.max(events.peakGain ?? 0, value);
        },
      },
      connect() {},
    });
  }

  const context = {
    window: { AudioContext },
    toneContext: null,
    prefs: { sound: true },
    events,
  };
  vm.runInNewContext(`${tone};tone(64,true);output=events`, context);

  assert.equal(context.output.frequency, 900);
  assert.equal(context.output.type, 'triangle');
  assert.ok(context.output.stop - context.output.start <= 0.04);
  assert.ok(context.output.peakGain <= 0.02);
});

test('standalone build includes the v3.1.1 chart, tuning, audio, and diagnostic hook within budget', async () => {
  const html = await readFile(gameFile, 'utf8');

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

test('standalone build includes the first-run tutorial and main-round bonus run', async () => {
  const html = await readFile(gameFile, 'utf8');
  const rewards = chartForSong(html).filter((note) => note.reward);

  assert.equal(rewards.length, 7);
  assert.equal(
    rewards
      .filter((note) => note.reward.kind === 'coin')
      .reduce((sum, note) => sum + note.reward.amount, 0),
    300,
  );
  assert.equal(
    rewards
      .filter((note) => note.reward.kind === 'gem')
      .reduce((sum, note) => sum + note.reward.amount, 0),
    5,
  );
  assert.match(html, /joyful-keys-tutorial-seen/);
  assert.match(html, /短块点一下/);
  assert.match(html, /按住下落的长黑块/);
  assert.match(html, /完美演奏!!/);
});

test('standalone build keeps local settings and skins functional without a backend', async () => {
  const html = await readFile(gameFile, 'utf8');

  assert.match(html, /joyful-keys-preferences/);
  assert.match(html, /id="library"/);
  assert.match(html, /id="settings"/);
  assert.match(html, /id="skins"/);
  assert.match(html, /role="switch"/);
  assert.match(html, /元气粉/);
  assert.match(html, /夜空蓝/);
  assert.match(html, /theme-midnight/);
});

test('standalone build reproduces the recorded short, long, and pressed-key feedback', async () => {
  const html = await readFile(gameFile, 'utf8');

  assert.match(html, /var SHORT_TILE_HEIGHT=25/);
  assert.match(html, /function tileHeight\(duration\)/);
  assert.match(html, /function showHitEffect\(lane,kind,points\)/);
  assert.match(html, /className="hit-effect /);
  assert.match(html, /\.tile\{[^}]*left:0;right:0;[^}]*background:#000/);
  assert.match(html, /\.tile\.long\{[^}]*linear-gradient\(180deg/);
  assert.match(html, /\.hit-effect\.hold-complete/);
  assert.doesNotMatch(html, />Perfect<|>Great</);
});
