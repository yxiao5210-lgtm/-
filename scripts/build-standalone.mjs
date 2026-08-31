import { readFile, writeFile } from 'node:fs/promises';
import { SONG_CATALOG, SONG_IDS } from '../lib/song-catalog.mjs';
import { createPerformanceChart, getSongDefinition } from '../lib/song-chart.mjs';

const htmlUrl = new URL('../交付文件/欢乐键旅-单文件版.html', import.meta.url);
const companionUrl = new URL('../public/assets/loading-key-companion.webp', import.meta.url);
const toDataUrl = async (url, mime) =>
  `data:${mime};base64,${(await readFile(url)).toString('base64')}`;

const songs = Object.fromEntries(
  await Promise.all(
    SONG_IDS.map(async (id) => {
      const catalog = SONG_CATALOG.find((song) => song.id === id);
      const definition = getSongDefinition(id);
      return [
        id,
        {
          ...catalog,
          chart: createPerformanceChart(id),
          endMs: definition.endMs,
          audio: await toDataUrl(
            new URL(`../public/audio/standalone/${id}.mp3`, import.meta.url),
            'audio/mpeg',
          ),
        },
      ];
    }),
  ),
);
const companion = await toDataUrl(companionUrl, 'image/webp');
const runtime = `var SONGS=${JSON.stringify(songs)},LOADING_COMPANION="${companion}",songProfile=loadSongProfile(),selectedSongId=songProfile.selectedSongId,chart=chartForSong(selectedSongId),notes=[],phase="lobby",score=0,combo=0,feedback="准备",startedAt=0,failedAt=0,raf=0;
    var keyMap={d:0,f:1,j:2,k:3},pressedKeys={},songAudio=null,audioClockActive=false,stageIndex=0,anchorSong=0,anchorReal=0,playbackRate=1;
    var toneContext=null,bonusCoins=0,bonusGems=0,firstRewardAt=Infinity,previewTimer=0;
    function loadSongProfile(){try{var raw=JSON.parse(localStorage.getItem("joyful-keys-song-profile")||"null")||{},legacy=JSON.parse(localStorage.getItem(STORAGE)||"null")||{},savedSongs={},ids=["twinkle","ode-to-joy","canon"];for(var i=0;i<ids.length;i++){var id=ids[i],saved=raw.songs&&raw.songs[id]||{};if(id==="ode-to-joy"&&!raw.songs)saved.best=legacy.best||0;savedSongs[id]={best:Math.max(0,+saved.best||0),stars:Math.max(0,Math.min(3,+saved.stars||0))}}var selected=SONGS[raw.selectedSongId]?raw.selectedSongId:"twinkle";return{selectedSongId:selected,favorites:Array.isArray(raw.favorites)?raw.favorites.filter(function(id){return!!SONGS[id]}):[],songs:savedSongs}}catch(e){return{selectedSongId:"twinkle",favorites:[],songs:{twinkle:{best:0,stars:0},"ode-to-joy":{best:0,stars:0},canon:{best:0,stars:0}}}}}
    function chartForSong(id){return(SONGS[id]||SONGS.twinkle).chart}
    function currentSong(){return SONGS[selectedSongId]||SONGS.twinkle}
    function totalStars(){return songProfile.songs.twinkle.stars+songProfile.songs["ode-to-joy"].stars+songProfile.songs.canon.stars}
    function isSongUnlocked(id){return id!=="canon"||totalStars()>=3}
    function saveSongProfile(){try{localStorage.setItem("joyful-keys-song-profile",JSON.stringify(songProfile))}catch(e){}}
    function stopPreview(){clearTimeout(previewTimer);previewTimer=0;if(songAudio){songAudio.pause();songAudio.currentTime=0}}
    function startPreview(id){stopPreview();songAudio=new Audio(SONGS[id].audio);songAudio.muted=!prefs.sound;songAudio.play().catch(function(){});previewTimer=setTimeout(stopPreview,15000)}
    function load()`;

const addon = `
<!-- STANDALONE_SYNC_START -->
<style id="standalone-sync-style">
.boot{display:grid;place-items:center;padding:8vh 9% 6%;text-align:center;background:linear-gradient(160deg,#2334a1,#1698db 48%,#4f2aaf)}.boot h1{margin:4px 0;color:#fff;font-size:clamp(40px,13vw,62px);text-shadow:0 4px #f35ba5,0 8px #4845bc}.boot img{display:block;width:min(72vw,300px);margin:2vh auto;-webkit-mask-image:radial-gradient(ellipse 48% 48% at 50% 52%,#000 70%,transparent 100%);mask-image:radial-gradient(ellipse 48% 48% at 50% 52%,#000 70%,transparent 100%)}.boot .bar{height:12px;overflow:hidden;border:2px solid #fff;border-radius:12px;background:#163a9f}.boot .bar i{display:block;width:100%;height:100%;background:linear-gradient(90deg,#ff7cbb,#82f8ff);transition:width .2s}.library-screen{overflow:auto;padding:80px 12px 96px;background:linear-gradient(#1589df,#1d39a4)}.library-card{display:grid;grid-template-columns:58px 1fr;gap:10px;margin:9px 0;padding:10px;border-radius:17px;background:#faffff;color:#234166;text-align:left}.library-card>strong{display:grid;place-items:center;border-radius:11px;background:#35c8ef;color:#fff;font-size:25px}.library-card.locked>strong{background:#ff7c4b}.library-card h2,.library-card p{margin:0}.library-card p{margin:3px 0 8px;color:#728faa;font-size:12px}.library-actions{display:flex;gap:6px}.library-actions button{padding:7px 9px;border-radius:17px;background:#2088ef;color:#fff;font-weight:800}.library-tabs{position:fixed;z-index:30;right:0;bottom:0;left:0;display:grid;grid-template-columns:repeat(4,1fr);gap:2px;padding:6px 5px max(7px,env(safe-area-inset-bottom));background:#1628a5}.library-tabs button{min-height:46px;background:#2055bc;font-weight:900}.library-tabs button.active{background:#23dce8;color:#064187}
</style>
<script>
function chooseSong(id){if(!isSongUnlocked(id))return;stopPreview();selectedSongId=id;songProfile.selectedSongId=id;chart=currentSong().chart;saveSongProfile();startRun()}
function renderLibrary(tab){stopPreview();phase="library";app.className="shell theme-"+prefs.theme;var ids=tab==="hot"?["canon","ode-to-joy","twinkle"]:tab==="favorites"?songProfile.favorites:["twinkle","ode-to-joy","canon"],body="";for(var i=0;i<ids.length;i++){var id=ids[i],song=SONGS[id],unlocked=isSongUnlocked(id),stars=songProfile.songs[id].stars;body+='<article class="library-card '+(unlocked?'':'locked')+'"><strong>'+song.order+'</strong><div><h2>'+song.title+'</h2><p>'+song.difficulty+' · '+song.source+' · 历史 '+stars+' 星</p><div class="library-actions"><button data-preview="'+id+'">试听</button><button data-favorite="'+id+'">'+(songProfile.favorites.indexOf(id)>=0?'取消收藏':'收藏')+'</button><button data-start="'+id+'" '+(unlocked?'':'disabled')+'>'+ (unlocked?'开始':'累计获得 3 星后解锁')+'</button></div></div></article>'}if(!body)body='<p>还没有收藏歌曲</p>';app.innerHTML='<section class="screen library-screen">'+resourcesHtml()+(tab==="hot"?'<p>本地推荐 · 不代表联网热度</p>':'')+body+'</section><nav class="library-tabs"><button id="library-back">返回</button><button data-tab="library" class="'+(tab==="library"?'active':'')+'">曲库</button><button data-tab="hot" class="'+(tab==="hot"?'active':'')+'">热曲</button><button data-tab="favorites" class="'+(tab==="favorites"?'active':'')+'">收藏</button></nav>';document.getElementById("library-back").onclick=function(){renderLobby()};var buttons=app.querySelectorAll("[data-preview],[data-favorite],[data-start],[data-tab]");for(var j=0;j<buttons.length;j++)buttons[j].onclick=function(){var id=this.getAttribute("data-preview")||this.getAttribute("data-favorite")||this.getAttribute("data-start"),tabName=this.getAttribute("data-tab");if(tabName)return renderLibrary(tabName);if(this.hasAttribute("data-preview"))return startPreview(id);if(this.hasAttribute("data-favorite")){var at=songProfile.favorites.indexOf(id);if(at<0)songProfile.favorites.push(id);else songProfile.favorites.splice(at,1);saveSongProfile();return renderLibrary(tab)}chooseSong(id)}}
function renderLobby(message){phase="lobby";cancelAnimationFrame(raf);app.className="shell theme-"+prefs.theme;var song=currentSong();app.innerHTML='<section class="screen lobby">'+resourcesHtml()+'<div class="title"><small>HAPPY KEY JOURNEY</small><h1>欢乐键旅</h1><p>下一阶段 · <strong>'+song.title+'</strong></p></div><aside class="quick left"><button data-msg="历史最高分 '+resources.best+'">排行</button><button data-msg="今日礼物等待领取">礼物</button></aside><aside class="quick right"><button id="settings">设置</button></aside><div class="mascot-stage"><div class="rings"></div><img class="mascot" src="'+MASCOT+'" alt="粉色音乐吉祥物"></div><section class="song"><div class="stars"><i></i><i></i><i></i></div><div class="songline"><button id="open-library">‹</button><h2>'+song.order+'. '+song.title+'</h2><button id="open-library-next">›</button></div><div class="main-actions"><button class="orb" data-msg="天赋：完美判定得分提高">天赋</button><button class="start" id="start">开始演奏</button><button class="orb" id="library">曲库</button></div></section><div class="notice" id="notice">'+(message||"这里是世界频道，和世界好友畅聊吧")+'</div><nav class="nav"><button class="active">钢琴之旅</button><button data-msg="竞技排位将在后续开放">竞技排位</button><button data-msg="家族频道暂无新消息">家族</button><button id="skins">皮肤</button></nav></section>';document.getElementById("start").onclick=startRun;document.getElementById("library").onclick=function(){renderLibrary("library")};document.getElementById("open-library").onclick=function(){renderLibrary("library")};document.getElementById("open-library-next").onclick=function(){renderLibrary("library")};document.getElementById("settings").onclick=function(){renderPanel("settings")};document.getElementById("skins").onclick=function(){renderPanel("skins")};var msgButtons=document.querySelectorAll("[data-msg]");for(var j=0;j<msgButtons.length;j++)msgButtons[j].onclick=function(){document.getElementById("notice").textContent=this.getAttribute("data-msg")}}
function resetRun(){chart=currentSong().chart;notes=chart.map(function(n){return{id:n.id,lane:n.lane,pitch:n.pitch,hitAt:n.hitAt,duration:n.duration,holdTicksMs:n.holdTicksMs||[],chordId:n.chordId,reward:n.reward?{kind:n.reward.kind,amount:n.reward.amount}:null,status:"pending",el:null}});score=0;combo=0;feedback="准备";startedAt=performance.now();failedAt=0;stageIndex=0;anchorSong=0;anchorReal=performance.now();playbackRate=1;bonusCoins=0;bonusGems=0;firstRewardAt=Infinity;for(var r=0;r<notes.length;r++)if(notes[r].reward){firstRewardAt=notes[r].hitAt;break}}
function startRun(){stopPreview();resetRun();try{if(localStorage.getItem(TUTORIAL)!=="1"){renderTutorial();return}}catch(e){}beginRun()}
function beginRun(){songAudio=new Audio(currentSong().audio);songAudio.muted=!prefs.sound;songAudio.currentTime=0;songAudio.playbackRate=1;audioClockActive=true;songAudio.play().catch(function(){audioClockActive=false;anchorReal=performance.now()});renderPlay()}
function finish(){if(phase==="results")return;phase="results";cancelAnimationFrame(raf);if(songAudio)songAudio.pause();resources.coins+=score*2;resources.best=Math.max(resources.best,score);var progress=songProfile.songs[selectedSongId],stars=score>0?(feedback.indexOf("失败")>=0?1:3):0;progress.best=Math.max(progress.best,score);progress.stars=Math.max(progress.stars,stars);saveSongProfile();save();renderResults()}
var legacyRenderPlay=renderPlay,legacyRenderResults=renderResults;
renderPlay=function(){legacyRenderPlay();var title=app.querySelector(".playtop span");if(title)title.textContent=currentSong().title};
renderResults=function(){legacyRenderResults();var title=app.querySelector(".result-title span");if(title)title.textContent=currentSong().title};
function renderBoot(){app.className="shell";app.innerHTML='<section class="screen boot"><small>v0.4.0</small><h1>欢乐键旅</h1><img src="'+LOADING_COMPANION+'" alt="粉白琴键伙伴"><p>正在加载：本地曲库 100%</p><div class="bar"><i></i></div><small>请合理安排游戏时间</small></section>';setTimeout(function(){load();renderLobby()},700)}
renderBoot();
</script>
<!-- STANDALONE_SYNC_END -->`;

const addonStyle = addon.match(/<style[\s\S]*?<\/style>/)?.[0];
const addonScript = addon.match(/<script>\n([\s\S]*?)\n<\/script>/)?.[1];
const scopedAddon = `\n    /* STANDALONE_SYNC_START */\n${addonScript}\n    /* STANDALONE_SYNC_END */`;

if (!addonStyle || !addonScript) throw new Error('Standalone enhancement extraction failed');

let html = await readFile(htmlUrl, 'utf8');
html = html
  .replace(/var SONG_AUDIO="[^"]*";\s*/, '')
  .replace(/var (?:chart|SONGS)=[\s\S]*?function load\(\)/, runtime)
  .replace('Math.floor(t/36000)', 'Math.floor(t/currentSong().endMs)')
  .replace('t<36000', 't<currentSong().endMs')
  .replace('stageIndex*36000', 'stageIndex*currentSong().endMs')
  .replace('load();renderLobby();', '')
  .replace(/\n?<style id="standalone-sync-style">[\s\S]*?<\/style>/g, '')
  .replace(/\n\s*\/\* STANDALONE_SYNC_START \*\/[\s\S]*?\/\* STANDALONE_SYNC_END \*\//g, '')
  .replace(/\n<!-- STANDALONE_SYNC_START -->[\s\S]*?<!-- STANDALONE_SYNC_END -->/, '')
  .replace('</head>', `${addonStyle}\n</head>`)
  .replace(/\r?\n {2}\}\)\(\);\r?\n {2}<\/script>/, `${scopedAddon}\n  })();\n  </script>`);
await writeFile(htmlUrl, html.replace(/[ \t]+(?=\r?\n)/g, ''), 'utf8');
