import { readFile, writeFile } from 'node:fs/promises';
import { createPerformanceChart } from '../lib/song-chart.mjs';

const htmlUrl = new URL('../交付文件/欢乐键旅-单文件版.html', import.meta.url);
const audioUrl = new URL('../public/audio/ode-to-joy.mp3', import.meta.url);
let html = await readFile(htmlUrl, 'utf8');
const audio = `data:audio/mpeg;base64,${(await readFile(audioUrl)).toString('base64')}`;
const chart = JSON.stringify(createPerformanceChart());
const runtime = `var chart=${chart},notes=[],phase="lobby",score=0,combo=0,feedback="准备",startedAt=0,failedAt=0,raf=0;\n    var keyMap={d:0,f:1,j:2,k:3},pressedKeys={},songAudio=null,audioClockActive=false,stageIndex=0,anchorSong=0,anchorReal=0,playbackRate=1;\n    var toneContext=null,bonusCoins=0,bonusGems=0,firstRewardAt=Infinity;\n    function load()`;

html = html
  .replace(/var SONG_AUDIO="[^"]*";/, `var SONG_AUDIO="${audio}";`)
  .replace(/var chart=[\s\S]*?function load\(\)/, runtime);
await writeFile(htmlUrl, html, 'utf8');
