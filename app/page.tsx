'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  classifyPreloadFailure,
  createAudioClock,
  getBootProgress,
  shouldEnterPlay,
} from '../lib/audio-clock.mjs';
import { createGameEngine, GAMEPLAY_TUNING, type HitResult } from '../lib/game-engine.mjs';
import { restoreResources } from '../lib/resource-state.mjs';
import {
  appendRunDiagnostic,
  createRunDiagnostic,
  type RunDiagnostic,
} from '../lib/run-diagnostics.mjs';
import { createPerformanceChart, SONG_LEAD_IN_MS, getSongDefinition } from '../lib/song-chart.mjs';
import {
  createSongProfile,
  getSongsForTab,
  isSongUnlocked,
  selectPlayableSong,
} from '../lib/song-catalog.mjs';

type Phase =
  | 'boot'
  | 'lobby'
  | 'tutorial'
  | 'loading'
  | 'countdown'
  | 'playing'
  | 'paused'
  | 'failed'
  | 'results';
type Resources = {
  hearts: number;
  coins: number;
  gems: number;
  best: number;
  heartUpdatedAt: number;
  progress?: number;
};
type AudioMode = 'file' | 'synth' | 'silent-practice';
type LobbyPanel = 'library' | 'settings' | 'skins' | null;
type Preferences = {
  sound: boolean;
  vibration: boolean;
  theme: 'energy' | 'midnight';
};
type HitEffect = {
  id: number;
  lane: number;
  kind: 'perfect' | 'great' | 'late' | 'hold-start' | 'hold-complete';
  points: number;
};
type SongDefinition = ReturnType<typeof getSongDefinition>;
type SongProfile = ReturnType<typeof createSongProfile>;

const LANES = [0, 1, 2, 3];
const KEY_LANES: Record<string, number> = { d: 0, f: 1, j: 2, k: 3 };
const FALL_MS = 3500;
const TARGET_Y = 83;
const SHORT_TILE_HEIGHT = 25;
const DEFAULT_RESOURCES: Resources = {
  hearts: 10,
  coins: 520,
  gems: 13,
  best: 0,
  heartUpdatedAt: 0,
  progress: 0,
};
const TUTORIAL_KEY = 'joyful-keys-tutorial-seen';
const PREFERENCES_KEY = 'joyful-keys-preferences';
const SONG_PROFILE_KEY = 'joyful-keys-song-profile';
const DEFAULT_PREFERENCES: Preferences = { sound: true, vibration: true, theme: 'energy' };

let sharedAudio: HTMLAudioElement | null = null;
let sharedAudioContext: AudioContext | null = null;
let scheduledSynthNodes: OscillatorNode[] = [];

function saveResources(resources: Resources) {
  localStorage.setItem('joyful-keys-resources', JSON.stringify(resources));
}

function getSharedAudio() {
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
    sharedAudio.playsInline = true;
  }
  return sharedAudio;
}

function getSharedAudioContext() {
  if (sharedAudioContext) return sharedAudioContext;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  sharedAudioContext = new AudioCtor();
  return sharedAudioContext;
}

async function unlockSharedAudio(song: SongDefinition) {
  const context = getSharedAudioContext();
  if (context?.state === 'suspended') await context.resume().catch(() => undefined);
  const audio = getSharedAudio();
  if (!audio.src) {
    audio.src = song.audio.mp3;
    audio.load();
  }
  audio.volume = 0.001;
  await audio
    .play()
    .then(() => {
      audio.pause();
      audio.currentTime = 0;
      audio.volume = 1;
    })
    .catch(() => undefined);
}

function waitForAudio(audio: HTMLAudioElement, source: string) {
  return new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      window.clearTimeout(timeout);
      audio.removeEventListener('canplay', ready);
      audio.removeEventListener('error', failed);
      if (error) reject(error);
      else resolve();
    };
    const ready = () => finish();
    const failed = () => finish(new Error(`无法加载 ${source}`));
    const timeout = window.setTimeout(() => finish(new Error(`加载超时 ${source}`)), 8000);
    audio.addEventListener('canplay', ready, { once: true });
    audio.addEventListener('error', failed, { once: true });
    audio.src = source;
    audio.load();
    if (audio.readyState >= 3) finish();
  });
}

function waitForImage(source: string) {
  return new Promise<void>((resolve) => {
    const image = new window.Image();
    const finish = () => resolve();
    image.addEventListener('load', finish, { once: true });
    image.addEventListener('error', finish, { once: true });
    image.src = source;
    if (image.complete) finish();
  });
}

async function prepareEncodedAudio(song: SongDefinition) {
  const audio = getSharedAudio();
  let lastError = new Error('没有可用音频');
  for (const source of [song.audio.mp3, song.audio.ogg]) {
    try {
      await waitForAudio(audio, source);
      return audio;
    } catch (error) {
      lastError = error instanceof Error ? error : lastError;
    }
  }
  throw lastError;
}

function stopSynth() {
  for (const oscillator of scheduledSynthNodes) {
    try {
      oscillator.stop();
    } catch {
      /* already stopped */
    }
  }
  scheduledSynthNodes = [];
}

function scheduleSynthSong(song: SongDefinition, songTimeMs: number, playbackRate: number) {
  const context = getSharedAudioContext();
  if (!context) return false;
  stopSynth();
  const stageStart = Math.floor(songTimeMs / song.endMs) * song.endMs;
  const withinStage = songTimeMs - stageStart;
  for (const note of song.notes) {
    const noteAt = song.leadInMs + note.beat * (60_000 / song.bpm);
    if (noteAt < withinStage) continue;
    const startsAt = context.currentTime + (noteAt - withinStage) / 1000 / playbackRate;
    const duration = Math.max(0.18, (note.durationBeats * 0.5) / playbackRate);
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(440 * 2 ** ((note.pitch - 69) / 12), startsAt);
    gain.gain.setValueAtTime(0.0001, startsAt);
    gain.gain.exponentialRampToValueAtTime(0.1 * note.velocity, startsAt + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startsAt + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(startsAt);
    oscillator.stop(startsAt + duration + 0.02);
    scheduledSynthNodes.push(oscillator);
  }
  return true;
}

function playTapFeedback() {
  const context = getSharedAudioContext();
  if (!context || context.state !== 'running') return;
  const now = context.currentTime;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(900, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.018, now + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.033);
}

function stopAudio() {
  sharedAudio?.pause();
  stopSynth();
}
function vibrate(pattern: number | number[]) {
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate?.(pattern);
}

function judgementStars(feedback: string) {
  if (feedback === 'Perfect' || feedback === '长键完成') return 3;
  if (feedback === 'Great') return 2;
  if (feedback === '稍晚') return 1;
  return 0;
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

export default function Home() {
  const [phase, setPhase] = useState<Phase>('boot');
  const [resources, setResources] = useState<Resources>(DEFAULT_RESOURCES);
  const [notice, setNotice] = useState('这里是世界频道，和世界好友畅聊吧');
  const [finalScore, setFinalScore] = useState(0);
  const [panel, setPanel] = useState<LobbyPanel>(null);
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [profile, setProfile] = useState<SongProfile>(() => createSongProfile(undefined, 0));
  const [profileReady, setProfileReady] = useState(false);
  const [bootCompleted, setBootCompleted] = useState<Set<string>>(() => new Set());
  const [bootStatus, setBootStatus] = useState('正在读取本地进度');
  const [bootFailure, setBootFailure] = useState<'timeout' | 'audio' | null>(null);
  const [bootAttempt, setBootAttempt] = useState(0);
  const [bootFading, setBootFading] = useState(false);

  useEffect(() => {
    const savedText = localStorage.getItem('joyful-keys-resources');
    if (!savedText) return;
    let restored: Resources;
    try {
      const saved = JSON.parse(savedText);
      restored = { ...restoreResources(saved, Date.now()), progress: saved.progress ?? 0 };
    } catch {
      return;
    }
    saveResources(restored);
    const frame = requestAnimationFrame(() => setResources(restored));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    let savedProfile: unknown;
    let legacyBest = DEFAULT_RESOURCES.best;
    try {
      const savedResources = JSON.parse(localStorage.getItem('joyful-keys-resources') ?? 'null');
      legacyBest = Number.isFinite(savedResources?.best) ? savedResources.best : legacyBest;
      savedProfile = JSON.parse(localStorage.getItem(SONG_PROFILE_KEY) ?? 'null');
    } catch {
      savedProfile = undefined;
    }
    const restored = createSongProfile(savedProfile, legacyBest);
    localStorage.setItem(SONG_PROFILE_KEY, JSON.stringify(restored));
    const frame = requestAnimationFrame(() => {
      setProfile(restored);
      setProfileReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    let restored: Preferences | null = null;
    try {
      const saved = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? 'null');
      if (saved)
        restored = {
          sound: saved.sound !== false,
          vibration: saved.vibration !== false,
          theme: saved.theme === 'midnight' ? 'midnight' : 'energy',
        };
    } catch {
      /* keep safe defaults */
    }
    if (!restored) return;
    const frame = requestAnimationFrame(() => setPreferences(restored));
    return () => cancelAnimationFrame(frame);
  }, []);

  const updatePreferences = (next: Preferences) => {
    setPreferences(next);
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(next));
  };

  const updateResources = useCallback((next: Resources | ((current: Resources) => Resources)) => {
    setResources((current) => {
      const resolved = typeof next === 'function' ? next(current) : next;
      saveResources(resolved);
      return resolved;
    });
  }, []);

  useEffect(() => {
    const timer = window.setInterval(
      () =>
        setResources((current) => {
          const restored = restoreResources(current, Date.now()) as Resources;
          if (restored.hearts === current.hearts) return current;
          const next = { ...restored, progress: current.progress ?? 0 };
          saveResources(next);
          return next;
        }),
      30_000,
    );
    return () => window.clearInterval(timer);
  }, []);

  const selectedSong = getSongDefinition(profile.selectedSongId);
  const updateSongProfile = (next: SongProfile | ((current: SongProfile) => SongProfile)) => {
    setProfile((current) => {
      const resolved = typeof next === 'function' ? next(current) : next;
      localStorage.setItem(SONG_PROFILE_KEY, JSON.stringify(resolved));
      return resolved;
    });
  };
  const onRunComplete = (songId: string, score: number, stars: number) => {
    updateSongProfile((current) => ({
      ...current,
      songs: {
        ...current.songs,
        [songId]: {
          best: Math.max(current.songs[songId].best, score),
          stars: Math.max(current.songs[songId].stars, stars),
        },
      },
    }));
  };
  useEffect(() => {
    if (phase !== 'boot' || !profileReady) return;
    let cancelled = false;
    const startedAt = performance.now();
    const mark = (stage: string) => {
      if (!cancelled) setBootCompleted((current) => new Set([...current, stage]));
    };
    const finish = async () => {
      try {
        setBootStatus('正在读取本地进度');
        mark('storage');
        setBootStatus('正在准备大厅画面');
        await Promise.all([
          waitForImage('/assets/melody-mascot-final.webp'),
          waitForImage('/assets/loading-key-companion.webp'),
        ]);
        if (cancelled) return;
        mark('ui');
        const playableSongId = selectPlayableSong(profile, profile.selectedSongId);
        const song = getSongDefinition(playableSongId);
        if (playableSongId !== profile.selectedSongId) {
          setProfile((current) => {
            const next = { ...current, selectedSongId: playableSongId };
            localStorage.setItem(SONG_PROFILE_KEY, JSON.stringify(next));
            return next;
          });
        }
        setBootStatus('正在整理曲目与谱面');
        mark('catalog');
        setBootStatus(
          `正在加载《${song.id === 'twinkle' ? '小星星' : song.id === 'canon' ? '卡农' : '欢乐颂'}》音乐`,
        );
        await prepareEncodedAudio(song);
        if (cancelled) return;
        mark('audio');
        mark('ready');
        setBootStatus('准备完成');
        await new Promise((resolve) =>
          window.setTimeout(resolve, Math.max(0, 700 - (performance.now() - startedAt))),
        );
        if (cancelled) return;
        setBootFading(true);
        await new Promise((resolve) => window.setTimeout(resolve, 300));
        if (!cancelled) setPhase('lobby');
      } catch (error) {
        if (!cancelled) {
          setBootFailure(classifyPreloadFailure(error).kind);
          setBootStatus('音乐资源暂时不可用');
        }
      }
    };
    void finish();
    return () => {
      cancelled = true;
    };
  }, [bootAttempt, phase, profile, profileReady]);

  const retryBoot = () => {
    setBootCompleted(new Set());
    setBootFailure(null);
    setBootFading(false);
    setBootAttempt((attempt) => attempt + 1);
  };
  const enterSilentPractice = () => {
    setNotice('当前音乐资源不可用，已进入无声练习');
    setPhase('lobby');
  };
  const startSong = (songId: string) => {
    if (!isSongUnlocked(profile, songId)) return;
    const song = getSongDefinition(songId);
    updateSongProfile((current) => ({ ...current, selectedSongId: songId }));
    getSharedAudio().muted = !preferences.sound;
    void unlockSharedAudio(song);
    setPhase(localStorage.getItem(TUTORIAL_KEY) === '1' ? 'loading' : 'tutorial');
  };
  const startRun = () => startSong(profile.selectedSongId);

  if (phase === 'boot')
    return (
      <BootScreen
        fading={bootFading}
        failure={bootFailure}
        onRetry={retryBoot}
        onSilentPractice={enterSilentPractice}
        progress={getBootProgress(bootCompleted)}
        status={bootStatus}
      />
    );

  if (phase !== 'lobby')
    return (
      <PlayScreen
        songId={profile.selectedSongId}
        song={selectedSong}
        onRunComplete={onRunComplete}
        phase={phase}
        setPhase={setPhase}
        resources={resources}
        updateResources={updateResources}
        finalScore={finalScore}
        setFinalScore={setFinalScore}
        preferences={preferences}
      />
    );

  if (panel === 'library')
    return (
      <LibraryScreen
        resources={resources}
        profile={profile}
        onBack={() => setPanel(null)}
        onStart={startSong}
        onToggleFavorite={(songId) =>
          updateSongProfile((current) => ({
            ...current,
            favorites: current.favorites.includes(songId)
              ? current.favorites.filter((id) => id !== songId)
              : [...current.favorites, songId],
          }))
        }
      />
    );

  return (
    <main className={`game-shell theme-${preferences.theme}`}>
      <section className="lobby" aria-label="钢琴节奏游戏大厅">
        <ResourceBar resources={resources} onNotice={setNotice} />
        <div className="title-lockup">
          <p className="eyebrow">MUSIC JOURNEY</p>
          <h1>欢乐键旅</h1>
          <p>
            距下个称号 <strong>6 / 7</strong>
          </p>
        </div>
        <aside className="side-actions left-actions" aria-label="快捷入口">
          <button onClick={() => setNotice(`历史最高分 ${resources.best}`)}>排行</button>
          <button onClick={() => setNotice('今日礼物等待领取')}>
            礼物
            <i />
          </button>
          <button onClick={() => setNotice('你有一封新邮件')}>
            邮件
            <i />
          </button>
        </aside>
        <aside className="side-actions right-actions">
          <button onClick={() => setPanel('settings')}>设置</button>
          <button onClick={() => setNotice('手速测试：保持节奏，连续命中')}>
            手速
            <i />
          </button>
        </aside>
        <div className="mascot-stage">
          <div className="stage-rings" />
          <Image
            src="/assets/melody-mascot-final.webp"
            alt="粉色音乐吉祥物"
            width={700}
            height={933}
            priority
            unoptimized
            className="mascot"
          />
        </div>
        <section className="song-panel" aria-label="当前曲目">
          <div className="song-stars" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="song-row">
            <button aria-label="上一首" onClick={() => setPanel('library')}>
              ‹
            </button>
            <h2>
              {profile.selectedSongId === 'twinkle'
                ? 1
                : profile.selectedSongId === 'ode-to-joy'
                  ? 2
                  : 3}
              . {selectedSong.title}
            </h2>
            <button aria-label="下一首" onClick={() => setPanel('library')}>
              ›
            </button>
          </div>
          <div className="primary-row">
            <button className="orb" onClick={() => setNotice('天赋：完美判定得分提高')}>
              天赋
            </button>
            <button className="start-button" onClick={startRun}>
              开始演奏
            </button>
            <button className="orb" onClick={() => setPanel('library')}>
              曲库
            </button>
          </div>
        </section>
        <div className="world-channel" role="status">
          {notice}
        </div>
        <nav className="bottom-nav" aria-label="主要导航">
          <button className="active">钢琴之旅</button>
          <button onClick={() => setNotice('竞技排位将在后续开放')}>竞技排位</button>
          <button onClick={() => setNotice('家族频道暂无新消息')}>
            家族
            <i />
          </button>
          <button onClick={() => setPanel('skins')}>
            皮肤
            <i />
          </button>
        </nav>
        {panel && panel !== 'library' && (
          <div className="lobby-modal" role="dialog" aria-modal="true">
            <section>
              <button className="modal-close" aria-label="关闭" onClick={() => setPanel(null)}>
                ×
              </button>
              {panel === 'settings' && (
                <>
                  <h2>设置</h2>
                  <button
                    className="setting-row"
                    role="switch"
                    aria-checked={preferences.sound}
                    onClick={() => updatePreferences({ ...preferences, sound: !preferences.sound })}
                  >
                    <span>声音</span>
                    <b>{preferences.sound ? '开' : '关'}</b>
                  </button>
                  <button
                    className="setting-row"
                    role="switch"
                    aria-checked={preferences.vibration}
                    onClick={() =>
                      updatePreferences({ ...preferences, vibration: !preferences.vibration })
                    }
                  >
                    <span>震动</span>
                    <b>{preferences.vibration ? '开' : '关'}</b>
                  </button>
                </>
              )}
              {panel === 'skins' && (
                <>
                  <h2>皮肤</h2>
                  <div className="skin-grid">
                    <button
                      className={preferences.theme === 'energy' ? 'selected' : ''}
                      onClick={() => updatePreferences({ ...preferences, theme: 'energy' })}
                    >
                      <i className="skin-energy" />
                      元气粉
                    </button>
                    <button
                      className={preferences.theme === 'midnight' ? 'selected' : ''}
                      onClick={() => updatePreferences({ ...preferences, theme: 'midnight' })}
                    >
                      <i className="skin-midnight" />
                      夜空蓝
                    </button>
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </section>
    </main>
  );
}

function BootScreen({
  progress,
  status,
  failure,
  fading,
  onRetry,
  onSilentPractice,
}: {
  progress: number;
  status: string;
  failure: 'timeout' | 'audio' | null;
  fading: boolean;
  onRetry: () => void;
  onSilentPractice: () => void;
}) {
  return (
    <main className={`boot-screen ${fading ? 'boot-fading' : ''}`} aria-label="欢乐键旅加载中">
      <p className="boot-version">v0.4.0</p>
      <section className="boot-stage">
        <div className="boot-wordmark">
          <small>原创节奏演奏</small>
          <h1>欢乐键旅</h1>
          <p>轻触每一颗到站的琴键</p>
        </div>
        <div className="boot-characters" aria-hidden="true">
          <Image
            alt=""
            className="boot-pink-mascot"
            height={933}
            priority
            src="/assets/melody-mascot-final.webp"
            unoptimized
            width={700}
          />
          <Image
            alt=""
            className="boot-key-companion"
            height={768}
            priority
            src="/assets/loading-key-companion.webp"
            unoptimized
            width={512}
          />
        </div>
      </section>
      <section className="boot-progress" aria-live="polite">
        <p>
          正在加载：{status} {progress}%
        </p>
        <div
          aria-label={`加载进度 ${progress}%`}
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={progress}
          role="progressbar"
        >
          <i style={{ width: `${progress}%` }} />
        </div>
        {failure ? (
          <div className="boot-error">
            <b>{failure === 'timeout' ? '音乐加载超时' : '音乐加载失败'}</b>
            <div>
              <button onClick={onRetry}>重新尝试</button>
              <button onClick={onSilentPractice}>无声练习</button>
            </div>
          </div>
        ) : (
          <small>请合理安排游戏时间</small>
        )}
      </section>
    </main>
  );
}

function LibraryScreen({
  resources,
  profile,
  onBack,
  onStart,
  onToggleFavorite,
}: {
  resources: Resources;
  profile: SongProfile;
  onBack: () => void;
  onStart: (songId: string) => void;
  onToggleFavorite: (songId: string) => void;
}) {
  const [tab, setTab] = useState<'library' | 'hot' | 'favorites'>('library');
  const [previewSongId, setPreviewSongId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const previewStopRef = useRef<(() => void) | null>(null);
  const songs = getSongsForTab(profile, tab);

  const stopPreview = useCallback(() => {
    previewStopRef.current?.();
    previewStopRef.current = null;
    setPreviewSongId(null);
  }, []);

  useEffect(() => stopPreview, [stopPreview]);

  const selectTab = (next: typeof tab) => {
    stopPreview();
    setNotice('');
    setTab(next);
  };

  const startPreview = async (song: SongDefinition, previewMs: number) => {
    if (previewSongId === song.id) {
      stopPreview();
      return;
    }
    stopPreview();
    setNotice('正在准备试听…');
    try {
      const audio = await prepareEncodedAudio(song);
      audio.currentTime = 0;
      audio.muted = false;
      await audio.play();
      const timer = window.setTimeout(stopPreview, Math.min(previewMs, 15_000));
      previewStopRef.current = () => {
        window.clearTimeout(timer);
        audio.pause();
        audio.currentTime = 0;
      };
      setPreviewSongId(song.id);
      setNotice(`正在试听《${song.title}》，最多 15 秒`);
    } catch {
      setNotice('试听加载失败，请检查网络后重试');
    }
  };

  const leave = () => {
    stopPreview();
    onBack();
  };

  return (
    <main className="song-library-screen" aria-label="曲库">
      <ResourceBar resources={resources} />
      <header className="library-summary">
        <span>
          已解锁{' '}
          {
            Object.values(profile.songs).filter((_, index) =>
              isSongUnlocked(profile, ['twinkle', 'ode-to-joy', 'canon'][index]),
            ).length
          }{' '}
          / 3
        </span>
        <b>历史星数 {Object.values(profile.songs).reduce((sum, song) => sum + song.stars, 0)}</b>
      </header>
      <section className="song-list" aria-live="polite">
        {tab === 'hot' && <p className="local-recommendation">本地推荐 · 不代表联网热度</p>}
        {songs.length === 0 ? (
          <div className="empty-favorites">
            <strong>还没有收藏歌曲</strong>
            <button onClick={() => selectTab('library')}>返回曲库</button>
          </div>
        ) : (
          songs.map((entry) => {
            const song = getSongDefinition(entry.id);
            const unlocked = isSongUnlocked(profile, entry.id);
            const progress = profile.songs[entry.id];
            const favorite = profile.favorites.includes(entry.id);
            return (
              <article className={`library-song-card ${unlocked ? '' : 'locked'}`} key={entry.id}>
                <div className="song-number">
                  <b>{entry.order}</b>
                  <i aria-hidden="true" />
                </div>
                <div className="song-card-body">
                  <div className="song-card-heading">
                    <span>{entry.difficulty}</span>
                    <h2>{entry.title}</h2>
                  </div>
                  <p>{entry.source}</p>
                  <div className="card-stars" aria-label={`历史获得 ${progress.stars} 星`}>
                    {[0, 1, 2].map((star) => (
                      <i className={star < progress.stars ? 'earned' : ''} key={star} />
                    ))}
                  </div>
                  <div className="song-card-actions">
                    <button onClick={() => void startPreview(song, entry.previewMs)}>
                      {previewSongId === entry.id ? '停止试听' : '试听'}
                    </button>
                    <button onClick={() => onToggleFavorite(entry.id)}>
                      {favorite ? '取消收藏' : '收藏'}
                    </button>
                    {unlocked ? (
                      <button
                        className="song-primary"
                        onClick={() => {
                          stopPreview();
                          onStart(entry.id);
                        }}
                      >
                        开始
                      </button>
                    ) : (
                      <button className="song-primary locked-action" disabled>
                        累计获得 3 星后解锁
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
        {notice && <p className="library-notice">{notice}</p>}
      </section>
      <nav className="song-library-tabs" aria-label="曲库导航">
        <button onClick={leave}>返回</button>
        <button aria-pressed={tab === 'library'} onClick={() => selectTab('library')}>
          曲库
        </button>
        <button aria-pressed={tab === 'hot'} onClick={() => selectTab('hot')}>
          热曲
        </button>
        <button aria-pressed={tab === 'favorites'} onClick={() => selectTab('favorites')}>
          收藏
        </button>
      </nav>
    </main>
  );
}

function ResourceBar({
  resources,
  onNotice,
}: {
  resources: Resources;
  onNotice?: (text: string) => void;
}) {
  return (
    <header className="resource-bar">
      <button className="resource heart" onClick={() => onNotice?.('无限体力，随时开始演奏')}>
        体力 <b>∞</b>
        <span>＋</span>
      </button>
      <button className="resource coin" onClick={() => onNotice?.('音符币来自演奏奖励')}>
        音符币 <b>{resources.coins}</b>
        <span>＋</span>
      </button>
      <button className="resource gem" onClick={() => onNotice?.('钻石可用于复活')}>
        钻石 <b>{resources.gems}</b>
        <span>＋</span>
      </button>
    </header>
  );
}

function PlayScreen({
  songId,
  song,
  onRunComplete,
  phase,
  setPhase,
  resources,
  updateResources,
  finalScore,
  setFinalScore,
  preferences,
}: {
  songId: string;
  song: SongDefinition;
  onRunComplete: (songId: string, score: number, stars: number) => void;
  phase: Phase;
  setPhase: (phase: Phase) => void;
  resources: Resources;
  updateResources: (next: Resources | ((current: Resources) => Resources)) => void;
  finalScore: number;
  setFinalScore: (score: number) => void;
  preferences: Preferences;
}) {
  const runChart = useMemo(() => createPerformanceChart(songId), [songId]);
  const runEndMs = song.endMs * 4;
  const firstRewardAt = runChart.find((note) => note.reward)?.hitAt ?? Number.POSITIVE_INFINITY;
  const game = useMemo(
    () => createGameEngine({ notes: runChart, tuning: GAMEPLAY_TUNING }),
    [runChart],
  );
  const clock = useRef(createAudioClock());
  const [audioMode, setAudioMode] = useState<AudioMode>('file');
  const audioModeRef = useRef<AudioMode>('file');
  const [elapsed, setElapsed] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [feedback, setFeedback] = useState('准备');
  const [hitEffects, setHitEffects] = useState<HitEffect[]>([]);
  const [failedLane, setFailedLane] = useState<number | null>(null);
  const [soundPrompt, setSoundPrompt] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [diagnostic, setDiagnostic] = useState<RunDiagnostic | null>(null);
  const [bonus, setBonus] = useState({ coins: 0, gems: 0 });
  const activePointers = useRef(new Map<number, number>());
  const collectedRewards = useRef(new Set<string>());
  const countdownTarget = useRef(SONG_LEAD_IN_MS);
  const stageRef = useRef(0);
  const failedSongTime = useRef(0);
  const resultCommitted = useRef(false);
  const inputOffsets = useRef<number[]>([]);
  const frameWork = useRef<number[]>([]);
  const lastCalibration = useRef(0);

  const stageRate = useCallback(
    (stage: number) => (stage === 0 ? 1 : game.getStageRate(stage - 1)),
    [game],
  );
  const playFrom = useCallback(
    async (songTimeMs: number) => {
      const stage = Math.min(3, Math.max(0, Math.floor(songTimeMs / song.endMs)));
      const rate = stageRate(stage);
      stageRef.current = stage;
      if (audioModeRef.current === 'file') {
        const audio = getSharedAudio();
        audio.muted = !preferences.sound;
        audio.currentTime = Math.max(0, songTimeMs - stage * song.endMs) / 1000;
        audio.playbackRate = rate;
        await audio.play();
      } else if (audioModeRef.current === 'synth') {
        const context = getSharedAudioContext();
        if (!context) throw new Error('当前浏览器不支持 WebAudio');
        if (context.state === 'suspended') await context.resume();
        if (preferences.sound) scheduleSynthSong(song, songTimeMs, rate);
      }
      clock.current.start(songTimeMs, rate);
    },
    [preferences.sound, song, stageRate],
  );

  const beginCountdown = useCallback(
    async (targetSongTime: number) => {
      const stageStart = Math.floor(targetSongTime / song.endMs) * song.endMs;
      const startAt = Math.max(stageStart, targetSongTime - 3000);
      try {
        await playFrom(startAt);
        countdownTarget.current = targetSongTime;
        setCountdown(Math.max(1, Math.ceil((targetSongTime - startAt) / 1000)));
        setSoundPrompt(false);
        setPhase('countdown');
      } catch (error) {
        clock.current.pause();
        setLoadError(error instanceof Error ? error.message : '声音没有启动');
        setSoundPrompt(true);
        setPhase('loading');
      }
    },
    [playFrom, setPhase, song.endMs],
  );

  useEffect(() => {
    if (phase !== 'loading' || soundPrompt) return;
    let cancelled = false;
    void prepareEncodedAudio(song)
      .then(() => {
        if (cancelled) return;
        audioModeRef.current = 'file';
        setAudioMode('file');
        return beginCountdown(SONG_LEAD_IN_MS);
      })
      .catch((error) => {
        if (cancelled) return;
        const mode: AudioMode = getSharedAudioContext() ? 'synth' : 'silent-practice';
        audioModeRef.current = mode;
        setAudioMode(mode);
        setLoadError(
          error instanceof Error
            ? `${error.message}，已切换${mode === 'synth' ? '合成音' : '无声练习'}`
            : '已切换音频降级',
        );
        return beginCountdown(SONG_LEAD_IN_MS);
      });
    return () => {
      cancelled = true;
    };
  }, [beginCountdown, phase, song, soundPrompt]);

  const failRun = useCallback(
    (lane: number | null, label: string) => {
      failedSongTime.current = clock.current.pause();
      stopAudio();
      setFailedLane(lane);
      setFeedback(label);
      if (preferences.vibration) vibrate([...GAMEPLAY_TUNING.missVibrationPattern]);
      setPhase('failed');
    },
    [preferences.vibration, setPhase],
  );
  const showHitEffect = useCallback((lane: number, kind: HitEffect['kind'], points: number) => {
    const id = performance.now() + lane;
    setHitEffects((current) => [
      ...current.filter((effect) => effect.lane !== lane),
      { id, lane, kind, points },
    ]);
    window.setTimeout(
      () => setHitEffects((current) => current.filter((effect) => effect.id !== id)),
      300,
    );
  }, []);
  const recordResult = useCallback(
    (result: HitResult, lane: number, timeMs: number) => {
      const note = result.noteId
        ? game.getState().notes.find((candidate) => candidate.id === result.noteId)
        : undefined;
      if (note) inputOffsets.current.push(Math.round(timeMs - note.hitAt));
      if (
        note?.reward &&
        (result.kind === 'perfect' || result.kind === 'great' || result.kind === 'late') &&
        !collectedRewards.current.has(note.id)
      ) {
        collectedRewards.current.add(note.id);
        const amount = note.reward.amount;
        setBonus((current) => ({
          coins: current.coins + (note.reward?.kind === 'coin' ? amount : 0),
          gems: current.gems + (note.reward?.kind === 'gem' ? amount : 0),
        }));
        updateResources((current) => ({
          ...current,
          coins: current.coins + (note.reward?.kind === 'coin' ? amount : 0),
          gems: current.gems + (note.reward?.kind === 'gem' ? amount : 0),
        }));
      }
      if (result.kind === 'perfect' || result.kind === 'great') {
        const kind = result.kind;
        setFeedback(kind === 'perfect' ? 'Perfect' : 'Great');
        const lanes = result.chordId
          ? game
              .getState()
              .notes.filter((candidate) => candidate.chordId === result.chordId)
              .map((candidate) => candidate.lane)
          : [lane];
        for (const effectLane of lanes)
          showHitEffect(effectLane, kind, Math.max(1, (result.points ?? 3) / lanes.length));
        if (preferences.vibration)
          vibrate(
            kind === 'perfect'
              ? GAMEPLAY_TUNING.perfectVibrationMs
              : GAMEPLAY_TUNING.greatVibrationMs,
          );
        if (preferences.sound) playTapFeedback();
      } else if (result.kind === 'late') {
        setFeedback('稍晚');
        showHitEffect(lane, 'late', result.points ?? 1);
        if (preferences.sound) playTapFeedback();
      } else if (result.kind === 'chord-pending') {
        setFeedback('双键');
        if (preferences.sound) playTapFeedback();
      } else if (result.kind === 'hold-start') {
        setFeedback('保持');
        showHitEffect(lane, 'hold-start', 0);
        if (preferences.sound) playTapFeedback();
      } else if (result.kind === 'hold-complete') {
        setFeedback('长键完成');
        showHitEffect(lane, 'hold-complete', result.points ?? 5);
      } else if (result.kind === 'miss')
        failRun(lane, game.getState().failureType === 'hold-released-early' ? '松开太早' : 'Miss');
    },
    [failRun, game, preferences.sound, preferences.vibration, showHitEffect, updateResources],
  );

  const commitResults = useCallback(() => {
    const score = game.getState().score;
    setFinalScore(score);
    if (!resultCommitted.current) {
      resultCommitted.current = true;
      const missedNotes = game.getState().notes.filter((note) => note.status === 'missed').length;
      onRunComplete(songId, score, missedNotes === 0 ? 3 : missedNotes === 1 ? 2 : 1);
      if (audioModeRef.current !== 'silent-practice')
        updateResources((current) => ({
          ...current,
          coins: current.coins + score * 2,
          best: Math.max(current.best, score),
          progress: Math.max(current.progress ?? 0, 4),
        }));
      const nextDiagnostic = createRunDiagnostic({
        viewport: { width: window.innerWidth, height: window.innerHeight },
        userAgent: navigator.userAgent,
        inputOffsets: inputOffsets.current,
        frameWorkMs: frameWork.current,
        audioDriftMs:
          audioModeRef.current === 'file'
            ? clock.current.songTime() -
              (stageRef.current * song.endMs + getSharedAudio().currentTime * 1000)
            : 0,
        failureType: game.getState().failureType,
        tuning: { ...GAMEPLAY_TUNING },
        feel: {},
      });
      let history: RunDiagnostic[] = [];
      try {
        history = JSON.parse(localStorage.getItem('rhythm-run-diagnostics') ?? '[]');
      } catch {
        history = [];
      }
      localStorage.setItem(
        'rhythm-run-diagnostics',
        JSON.stringify(appendRunDiagnostic(history, nextDiagnostic)),
      );
      window.dispatchEvent(new CustomEvent('rhythm:run-complete', { detail: nextDiagnostic }));
      setDiagnostic(nextDiagnostic);
    }
    stopAudio();
    setPhase('results');
  }, [game, onRunComplete, setFinalScore, setPhase, song.endMs, songId, updateResources]);

  useEffect(() => {
    if (phase !== 'playing' && phase !== 'countdown') return;
    let frame = 0;
    let interactive = phase === 'playing';
    const draw = () => {
      const workStarted = performance.now();
      let time = clock.current.songTime();
      const stage = Math.min(3, Math.floor(time / song.endMs));
      if (stage !== stageRef.current)
        void playFrom(time).catch(() => {
          audioModeRef.current = getSharedAudioContext() ? 'synth' : 'silent-practice';
          setAudioMode(audioModeRef.current);
          void playFrom(time);
        });
      if (audioModeRef.current === 'file' && time - lastCalibration.current >= 1000) {
        lastCalibration.current = time;
        const mediaTime = stageRef.current * song.endMs + getSharedAudio().currentTime * 1000;
        const correction = clock.current.calibrate(mediaTime);
        if (correction.kind !== 'stable') time = mediaTime;
      }
      setElapsed(time);
      if (!interactive) {
        const remaining = countdownTarget.current - time;
        setCountdown(Math.max(1, Math.ceil(remaining / 1000)));
        if (shouldEnterPlay(remaining, GAMEPLAY_TUNING.missMs)) {
          interactive = true;
          setPhase('playing');
        }
      }
      if (interactive) {
        const result = game.advance(time);
        if (result.kind === 'miss') {
          const missed = game.getState().notes.find((note) => note.id === result.noteId);
          failRun(missed?.lane ?? null, '漏键');
          return;
        }
        if (result.kind === 'hold-complete') {
          const completed = game.getState().notes.find((note) => note.id === result.noteId);
          recordResult(result, completed?.lane ?? 0, time);
        }
        if (
          time >= runEndMs &&
          game.getState().notes.every((note) => note.status === 'hit' || note.status === 'missed')
        ) {
          commitResults();
          return;
        }
      }
      if (frameWork.current.length < 1200) frameWork.current.push(performance.now() - workStarted);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [commitResults, failRun, game, phase, playFrom, recordResult, runEndMs, setPhase, song.endMs]);

  const pressLane = useCallback(
    (lane: number) => {
      if (phase !== 'playing') return;
      const time = clock.current.songTime();
      recordResult(game.pressLane(lane, time), lane, time);
    },
    [game, phase, recordResult],
  );
  const releaseLane = useCallback(
    (lane: number, cancelled = false) => {
      if (phase !== 'playing') return;
      const time = clock.current.songTime();
      const result = cancelled ? game.cancelLane(lane, time) : game.releaseLane(lane, time);
      if (result.kind !== 'empty') recordResult(result, lane, time);
    },
    [game, phase, recordResult],
  );

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const lane = KEY_LANES[event.key.toLowerCase()];
      if (lane !== undefined && !event.repeat) pressLane(lane);
    };
    const up = (event: KeyboardEvent) => {
      const lane = KEY_LANES[event.key.toLowerCase()];
      if (lane !== undefined) releaseLane(lane);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [pressLane, releaseLane]);

  const pauseRun = useCallback(() => {
    if (phase !== 'playing') return;
    for (const lane of activePointers.current.values()) releaseLane(lane, true);
    activePointers.current.clear();
    if (game.getState().status === 'failed') return;
    game.pause();
    failedSongTime.current = clock.current.pause();
    stopAudio();
    setPhase('paused');
  }, [game, phase, releaseLane, setPhase]);

  useEffect(() => {
    const visibility = () => {
      if (document.hidden) pauseRun();
    };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', pauseRun);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', pauseRun);
    };
  }, [pauseRun]);

  const revive = () => {
    if (resources.gems < 5) return;
    updateResources((current) => ({ ...current, gems: current.gems - 5 }));
    game.revive();
    const next = game
      .getState()
      .notes.find((note) => note.status === 'pending' || note.status === 'chord-pending');
    setFailedLane(null);
    setFeedback('继续');
    void beginCountdown(next?.hitAt ?? Math.min(runEndMs, failedSongTime.current + 3000));
  };
  const restart = () => {
    game.reset();
    resultCommitted.current = false;
    inputOffsets.current = [];
    frameWork.current = [];
    setElapsed(0);
    setFeedback('准备');
    setFailedLane(null);
    setDiagnostic(null);
    setBonus({ coins: 0, gems: 0 });
    collectedRewards.current.clear();
    setSoundPrompt(false);
    setPhase('loading');
  };
  const leaveRun = () => {
    stopAudio();
    setPhase('lobby');
  };
  const state = game.getState();
  const currentStage = Math.min(3, Math.floor(elapsed / song.endMs));
  const showBonus =
    phase === 'playing' && elapsed >= firstRewardAt - FALL_MS && elapsed < song.endMs;
  const showPerfectRun =
    phase === 'playing' && elapsed >= song.endMs && elapsed < song.endMs + 1600;

  if (phase === 'results')
    return (
      <Results
        score={finalScore}
        songTitle={song.title}
        resources={resources}
        diagnostic={diagnostic}
        onRestart={restart}
        onLobby={leaveRun}
      />
    );

  return (
    <main className={`game-shell theme-${preferences.theme}`}>
      <section className={`playfield stage-${currentStage}`} aria-label="四轨钢琴块谱面">
        <div className="play-topbar">
          <button onClick={leaveRun} aria-label="返回大厅">
            ‹
          </button>
          <div>
            <span>{song.title}</span>
            <small>
              {audioMode === 'silent-practice' ? '无声练习 · 不计奖励' : `最高 ${resources.best}`}
            </small>
          </div>
          <b>{state.score}</b>
        </div>
        <div className="combo">
          <strong>{state.combo}</strong>
          <span>{feedback}</span>
          {currentStage === 0
            ? [1, 2, 3].map((star) => (
                <i key={star} className={judgementStars(feedback) >= star ? 'lit' : ''} />
              ))
            : [1, 2, 3].map((crown) => (
                <i key={crown} className={`crown ${currentStage >= crown ? 'lit' : ''}`} />
              ))}
        </div>
        {showBonus && (
          <div className="bonus-hud" aria-label="奖励块收集进度">
            <span className="bonus-coin">{bonus.coins}</span>
            <span className="bonus-gem">{bonus.gems}</span>
          </div>
        )}
        <div className="lanes">
          {LANES.map((lane) => (
            <button
              key={lane}
              className={`lane lane-${lane} ${failedLane === lane ? 'missed' : ''}`}
              aria-label={`第 ${lane + 1} 轨`}
              onContextMenu={(event) => event.preventDefault()}
              onPointerDown={(event) => {
                event.preventDefault();
                activePointers.current.set(event.pointerId, lane);
                pressLane(lane);
                try {
                  event.currentTarget.setPointerCapture(event.pointerId);
                } catch {
                  /* judgement already happened */
                }
              }}
              onPointerUp={(event) => {
                releaseLane(lane);
                activePointers.current.delete(event.pointerId);
              }}
              onPointerCancel={(event) => {
                activePointers.current.delete(event.pointerId);
              }}
            >
              {state.notes
                .filter(
                  (note) =>
                    note.lane === lane &&
                    (note.status === 'pending' ||
                      note.status === 'holding' ||
                      note.status === 'chord-pending'),
                )
                .map((note) => {
                  const top = TARGET_Y - ((note.hitAt - elapsed) / FALL_MS) * 105;
                  if (top < -40 || top > 125) return null;
                  const height = note.duration
                    ? SHORT_TILE_HEIGHT + (note.duration / FALL_MS) * 100
                    : SHORT_TILE_HEIGHT;
                  return (
                    <span
                      key={note.id}
                      className={`tile ${note.duration ? 'long' : ''} ${note.chordId ? 'double' : ''} ${note.reward ? `reward-${note.reward.kind}` : ''} ${note.status === 'holding' ? 'holding' : ''}`}
                      style={
                        {
                          '--tile-top': `${top}%`,
                          '--tile-height': `${height}%`,
                        } as React.CSSProperties
                      }
                    >
                      {note.reward && <span className="reward-icon" aria-hidden="true" />}
                      {(note.holdTicksMs ?? []).map((tickMs) => {
                        const tickBottom = ((tickMs / FALL_MS) * 100 * 100) / height;
                        return (
                          <i
                            key={tickMs}
                            className="hold-tick"
                            style={{ bottom: `${tickBottom}%` }}
                            aria-hidden="true"
                          />
                        );
                      })}
                      {note.status === 'holding' && <em />}
                    </span>
                  );
                })}
              <span className="hit-pad">{['D', 'F', 'J', 'K'][lane]}</span>
            </button>
          ))}
          <div className="hit-line" />
        </div>
        {hitEffects.map((effect) => (
          <span
            key={effect.id}
            className={`hit-effect lane-${effect.lane} ${effect.kind}`}
            aria-hidden="true"
          >
            <span className="hit-effect-score">
              {effect.kind === 'hold-start' ? '按住' : `+${effect.points}`}
            </span>
            <i />
            <i />
            <i />
            <i />
          </span>
        ))}
        {showPerfectRun && <div className="perfect-run">完美演奏!!</div>}
        {phase === 'tutorial' && (
          <div className="modal-shade tutorial-shade">
            <section className="tutorial-card" aria-label="新手教学">
              <h2>按住下落的长黑块</h2>
              <div className="tutorial-lanes" aria-hidden="true">
                <i />
                <i className="short-tile" />
                <i />
                <i className="long-tile" />
              </div>
              <p>短块点一下</p>
              <button
                onClick={() => {
                  localStorage.setItem(TUTORIAL_KEY, '1');
                  setPhase('loading');
                }}
              >
                我知道了
              </button>
            </section>
          </div>
        )}
        {phase === 'countdown' && (
          <div className="countdown" aria-live="assertive">
            {countdown}
          </div>
        )}
        {phase === 'loading' && (
          <div className="modal-shade">
            <div className="loading-card">
              <h2>{soundPrompt ? '点击开启声音' : '正在准备音乐'}</h2>
              <p>{loadError || '音乐与谱面正在校准'}</p>
              {soundPrompt && (
                <button
                  onClick={() => {
                    void unlockSharedAudio(song).then(() =>
                      beginCountdown(countdownTarget.current),
                    );
                  }}
                >
                  开启并继续
                </button>
              )}
            </div>
          </div>
        )}
        {phase === 'paused' && (
          <div className="modal-shade">
            <div className="revive-card">
              <h2>演奏已暂停</h2>
              <button
                className="revive-button"
                onClick={() => {
                  game.resume();
                  void beginCountdown(failedSongTime.current);
                }}
              >
                3 秒后继续
              </button>
              <button className="skip-button" onClick={leaveRun}>
                返回大厅
              </button>
            </div>
          </div>
        )}
        {phase === 'failed' && (
          <div className="modal-shade">
            <div className="revive-card">
              <p>
                本局得分 <strong>{state.score}</strong>
              </p>
              <h2>演奏中断</h2>
              <button className="revive-button" onClick={revive} disabled={resources.gems < 5}>
                钻石复活 <span>5</span>
              </button>
              <button className="skip-button" onClick={commitResults}>
                跳过并结算
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

function Results({
  score,
  songTitle,
  resources,
  diagnostic,
  onRestart,
  onLobby,
}: {
  score: number;
  songTitle: string;
  resources: Resources;
  diagnostic: RunDiagnostic | null;
  onRestart: () => void;
  onLobby: () => void;
}) {
  const [feel, setFeel] = useState({ timing: '合适', strictness: '合适' });
  const [copied, setCopied] = useState(false);
  const progress = Math.min(100, Math.round(((resources.progress ?? 0) / 4) * 100));
  const copyDiagnostic = async () => {
    if (!diagnostic) return;
    const text = JSON.stringify({ ...diagnostic, feel }, null, 2);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    setCopied(true);
  };
  return (
    <main className="game-shell">
      <section className="results-screen">
        <ResourceBar resources={resources} />
        <div className="result-title">
          <span>{songTitle}</span>
          <p>得分</p>
          <strong>{score}</strong>
          <small>历史最高 {resources.best}</small>
        </div>
        <div className="rank-row">
          <article>
            <b>柚子</b>
            <span>710 分</span>
          </article>
          <article className="you">
            <b>你</b>
            <span>{score} 分</span>
          </article>
          <article>
            <b>秋水</b>
            <span>540 分</span>
          </article>
        </div>
        <div className="reward-card">
          <div>
            <Image
              src="/assets/melody-mascot-final.webp"
              alt="音乐伙伴"
              width={700}
              height={933}
              unoptimized
            />
            <span>伙伴默契</span>
          </div>
          <div className="progress">
            <i style={{ width: `${progress}%` }} />
            <b>{progress}%</b>
          </div>
          <p>音符币 +{score * 2}</p>
        </div>
        <section className="feel-panel" aria-label="自愿手感反馈">
          <div>
            {['偏早', '合适', '偏晚'].map((value) => (
              <button
                key={value}
                className={feel.timing === value ? 'selected' : ''}
                onClick={() => setFeel({ ...feel, timing: value })}
              >
                {value}
              </button>
            ))}
          </div>
          <div>
            {['太严', '合适', '太松'].map((value) => (
              <button
                key={value}
                className={feel.strictness === value ? 'selected' : ''}
                onClick={() => setFeel({ ...feel, strictness: value })}
              >
                {value}
              </button>
            ))}
          </div>
          <button className="copy-diagnostic" onClick={copyDiagnostic}>
            {copied ? '诊断已复制' : '一键复制诊断 JSON'}
          </button>
        </section>
        <div className="result-actions">
          <button onClick={onLobby}>返回大厅</button>
          <button className="restart" onClick={onRestart}>
            重新挑战
          </button>
        </div>
      </section>
    </main>
  );
}
