"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createGameEngine, scheduleRhythmNotes, type RhythmNote } from "../lib/game-engine.mjs";
import { restoreResources, spendHeart } from "../lib/resource-state.mjs";

type Phase = "lobby" | "playing" | "failed" | "results";
type Resources = { hearts: number; coins: number; gems: number; best: number; heartUpdatedAt: number };

const LANES = [0, 1, 2, 3];
const KEY_LANES: Record<string, number> = { d: 0, f: 1, j: 2, k: 3 };
const FALL_MS = 3500;
const TARGET_Y = 83;
const DEFAULT_RESOURCES: Resources = { hearts: 10, coins: 520, gems: 13, best: 0, heartUpdatedAt: 0 };
const LANE_PATTERN = [0, 1, 2, 3, 2, 1, 0, 2, 3, 1, 0, 3, 2, 0, 1, 3, 1, 2, 0, 3, 2, 1, 3, 0, 2, 3, 1, 0];
const HOLD_NOTES = new Set([6, 14, 21]);

const CHART: RhythmNote[] = scheduleRhythmNotes(
  LANE_PATTERN.map((lane, index) => ({
    id: `note-${index}`,
    lane,
    duration: HOLD_NOTES.has(index) ? 820 : 0,
  })),
  { firstHitAt: 1500, stepMs: 610, holdRecoveryMs: 300 },
);

function saveResources(resources: Resources) {
  localStorage.setItem("joyful-keys-resources", JSON.stringify(resources));
}

function playPianoTone(lane: number, long = false) {
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  const context = new AudioCtor();
  const now = context.currentTime;
  const gain = context.createGain();
  const oscillator = context.createOscillator();
  const frequencies = [261.63, 329.63, 392, 523.25];
  oscillator.type = "triangle";
  oscillator.frequency.setValueAtTime(frequencies[lane], now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.18, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + (long ? 0.7 : 0.32));
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + (long ? 0.74 : 0.36));
  oscillator.addEventListener("ended", () => context.close());
}

declare global {
  interface Window { webkitAudioContext?: typeof AudioContext }
}

export default function Home() {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [resources, setResources] = useState<Resources>(DEFAULT_RESOURCES);
  const [notice, setNotice] = useState("这里是世界频道，和世界好友畅聊吧");
  const [finalScore, setFinalScore] = useState(0);

  useEffect(() => {
    const saved = localStorage.getItem("joyful-keys-resources");
    if (!saved) return;
    let restored: Resources;
    try { restored = restoreResources(JSON.parse(saved), Date.now()); } catch { return; }
    saveResources(restored);
    const frame = requestAnimationFrame(() => setResources(restored));
    return () => cancelAnimationFrame(frame);
  }, []);

  const updateResources = useCallback((next: Resources | ((current: Resources) => Resources)) => {
    setResources((current) => {
      const resolved = typeof next === "function" ? next(current) : next;
      saveResources(resolved);
      return resolved;
    });
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setResources((current) => {
        const restored = restoreResources(current, Date.now());
        if (restored.hearts === current.hearts) return current;
        saveResources(restored);
        return restored;
      });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const startRun = () => {
    const now = Date.now();
    const available = restoreResources(resources, now);
    if (available.hearts < 1) {
      setNotice("体力不足，稍后会自动恢复");
      return;
    }
    updateResources(spendHeart(available, now));
    setPhase("playing");
  };

  if (phase !== "lobby") {
    return (
      <PlayScreen
        phase={phase}
        setPhase={setPhase}
        resources={resources}
        updateResources={updateResources}
        finalScore={finalScore}
        setFinalScore={setFinalScore}
      />
    );
  }

  return (
    <main className="game-shell">
      <section className="lobby" aria-label="钢琴节奏游戏大厅">
        <ResourceBar resources={resources} onNotice={setNotice} />
        <div className="title-lockup"><p className="eyebrow">MUSIC JOURNEY</p><h1>欢乐键旅</h1><p>距下个称号 <strong>6 / 7</strong></p></div>
        <aside className="side-actions left-actions" aria-label="快捷入口">
          <button onClick={() => setNotice(`历史最高分 ${resources.best}`)}>排行</button>
          <button onClick={() => setNotice("今日礼物等待领取")}>礼物<i /></button>
          <button onClick={() => setNotice("你有一封新邮件")}>邮件<i /></button>
        </aside>
        <aside className="side-actions right-actions"><button onClick={() => setNotice("手速测试：保持节奏，连续命中")}>手速<i /></button></aside>
        <div className="mascot-stage">
          <div className="stage-rings" />
          <Image src="/assets/melody-mascot-final.png" alt="粉色音乐吉祥物" width={1086} height={1448} priority unoptimized className="mascot" />
        </div>
        <section className="song-panel" aria-label="当前曲目">
          <div className="song-stars" aria-hidden="true"><span /><span /><span /></div>
          <div className="song-row"><button aria-label="上一首" onClick={() => setNotice("当前试玩曲目：欢乐颂")}>‹</button><h2>4. 欢乐颂</h2><button aria-label="下一首" onClick={() => setNotice("完成欢乐颂后解锁下一首")}>›</button></div>
          <div className="primary-row">
            <button className="orb" onClick={() => setNotice("天赋：完美判定得分提高")}>天赋</button>
            <button className="start-button" onClick={startRun}>开始演奏</button>
            <button className="orb" onClick={() => setNotice("曲库：欢乐颂已选中")}>曲库</button>
          </div>
        </section>
        <div className="world-channel" role="status">{notice}</div>
        <nav className="bottom-nav" aria-label="主要导航"><button className="active">钢琴之旅</button><button onClick={() => setNotice("竞技排位将在后续开放")}>竞技排位</button><button onClick={() => setNotice("家族频道暂无新消息")}>家族<i /></button><button onClick={() => setNotice("已装备元气粉套装")}>皮肤<i /></button></nav>
      </section>
    </main>
  );
}

function ResourceBar({ resources, onNotice }: { resources: Resources; onNotice?: (text: string) => void }) {
  return (
    <header className="resource-bar">
      <button className="resource heart" onClick={() => onNotice?.("体力每局消耗 1 点")}>体力 <b>{resources.hearts}</b><span>＋</span></button>
      <button className="resource coin" onClick={() => onNotice?.("音符币来自演奏奖励")}>音符币 <b>{resources.coins}</b><span>＋</span></button>
      <button className="resource gem" onClick={() => onNotice?.("钻石可用于复活")}>钻石 <b>{resources.gems}</b><span>＋</span></button>
    </header>
  );
}

function PlayScreen({ phase, setPhase, resources, updateResources, finalScore, setFinalScore }: {
  phase: Phase;
  setPhase: (phase: Phase) => void;
  resources: Resources;
  updateResources: (next: Resources | ((current: Resources) => Resources)) => void;
  finalScore: number;
  setFinalScore: (score: number) => void;
}) {
  const game = useMemo(() => createGameEngine({ notes: CHART, hitWindowMs: 210 }), []);
  const [elapsed, setElapsed] = useState(0);
  const [feedback, setFeedback] = useState("准备");
  const [renderVersion, setRenderVersion] = useState(0);
  const startedAt = useRef(0);
  const failedAt = useRef(0);
  const resultCommitted = useRef(false);

  const commitResults = useCallback(() => {
    const score = game.getState().score;
    setFinalScore(score);
    if (!resultCommitted.current) {
      resultCommitted.current = true;
      updateResources((current) => ({ ...current, coins: current.coins + score * 2, best: Math.max(current.best, score) }));
    }
    setPhase("results");
  }, [game, setFinalScore, setPhase, updateResources]);

  useEffect(() => {
    if (phase !== "playing") return;
    if (!startedAt.current) startedAt.current = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const time = now - startedAt.current;
      setElapsed(time);
      const state = game.getState();
      const event = game.advance(time);
      if (event.kind === "miss") {
        failedAt.current = now;
        setFeedback("漏键");
        setRenderVersion((value) => value + 1);
        setPhase("failed");
        return;
      }
      const allResolved = state.notes.every((note) => note.status === "hit" || note.status === "missed");
      if (allResolved && time > CHART.at(-1)!.hitAt + 900) { commitResults(); return; }
      setRenderVersion((value) => value + 1);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [commitResults, game, phase, setPhase]);

  const actOnResult = useCallback((result: { kind: string; points?: number }, lane: number) => {
    if (result.kind === "perfect" || result.kind === "great") {
      setFeedback(result.kind === "perfect" ? "完美" : "很棒");
      playPianoTone(lane);
    } else if (result.kind === "hold-start") {
      setFeedback("保持");
      playPianoTone(lane, true);
    } else if (result.kind === "hold-complete") {
      setFeedback("长键完成");
    } else if (result.kind === "empty") {
      setFeedback("等待节拍");
    } else if (result.kind === "miss") {
      failedAt.current = performance.now();
      setFeedback("松开太早");
      setPhase("failed");
    }
    setRenderVersion((value) => value + 1);
  }, [setPhase]);

  const pressLane = useCallback((lane: number) => {
    if (phase !== "playing") return;
    actOnResult(game.pressLane(lane, performance.now() - startedAt.current), lane);
  }, [actOnResult, game, phase]);
  const releaseLane = useCallback((lane: number) => {
    if (phase !== "playing") return;
    const result = game.releaseLane(lane, performance.now() - startedAt.current);
    if (result.kind !== "empty") actOnResult(result, lane);
  }, [actOnResult, game, phase]);

  useEffect(() => {
    const down = (event: KeyboardEvent) => { const lane = KEY_LANES[event.key.toLowerCase()]; if (lane !== undefined && !event.repeat) pressLane(lane); };
    const up = (event: KeyboardEvent) => { const lane = KEY_LANES[event.key.toLowerCase()]; if (lane !== undefined) releaseLane(lane); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [pressLane, releaseLane]);

  const state = game.getState();
  void renderVersion;

  const revive = () => {
    if (resources.gems < 5) return;
    updateResources((current) => ({ ...current, gems: current.gems - 5 }));
    game.revive();
    startedAt.current += performance.now() - failedAt.current;
    setFeedback("继续");
    setPhase("playing");
  };

  const restart = () => {
    const now = Date.now();
    const available = restoreResources(resources, now);
    if (available.hearts < 1) { setPhase("lobby"); return; }
    updateResources(spendHeart(available, now));
    game.reset();
    startedAt.current = performance.now();
    resultCommitted.current = false;
    setElapsed(0);
    setFeedback("准备");
    setPhase("playing");
  };

  if (phase === "results") {
    return <Results score={finalScore} resources={resources} onRestart={restart} onLobby={() => setPhase("lobby")} />;
  }

  return (
    <main className="game-shell">
      <section className="playfield" aria-label="四轨钢琴块谱面">
        <div className="play-topbar"><button onClick={() => setPhase("lobby")} aria-label="返回大厅">‹</button><div><span>欢乐颂</span><small>最高 {resources.best}</small></div><b>{state.score}</b></div>
        <div className="combo"><strong>{state.combo}</strong><span>{feedback}</span><i className={state.combo >= 12 ? "lit" : ""} /><i className={state.combo >= 24 ? "lit" : ""} /><i className={state.combo >= 36 ? "lit" : ""} /></div>
        <div className="lanes">
          {LANES.map((lane) => (
            <button key={lane} className="lane" aria-label={`第 ${lane + 1} 轨`} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); pressLane(lane); }} onPointerUp={() => releaseLane(lane)} onPointerCancel={() => releaseLane(lane)}>
              {state.notes.filter((note) => note.lane === lane && (note.status === "pending" || note.status === "holding")).map((note) => {
                const top = TARGET_Y - ((note.hitAt - elapsed) / FALL_MS) * 105;
                const height = note.duration ? 15 + (note.duration / FALL_MS) * 105 : 13.5;
                return <span key={note.id} className={`tile ${note.duration ? "long" : ""} ${note.status === "holding" ? "holding" : ""}`} style={{ "--tile-top": `${top}%`, "--tile-height": `${height}%` } as React.CSSProperties}>{note.status === "holding" && <em />}</span>;
              })}
              <span className="hit-pad">{["D", "F", "J", "K"][lane]}</span>
            </button>
          ))}
          <div className="hit-line" />
        </div>
        {elapsed < 950 && phase === "playing" && <div className="start-banner">开始</div>}
        {phase === "failed" && <div className="modal-shade"><div className="revive-card"><p>还差 <strong>{Math.max(0, resources.best - state.score)}</strong> 分就能超越</p><h2>演奏中断</h2><button className="revive-button" onClick={revive} disabled={resources.gems < 5}>钻石复活 <span>5</span></button><button className="skip-button" onClick={commitResults}>跳过并结算</button></div></div>}
      </section>
    </main>
  );
}

function Results({ score, resources, onRestart, onLobby }: { score: number; resources: Resources; onRestart: () => void; onLobby: () => void }) {
  const progress = Math.min(100, Math.round((score / Math.max(1, CHART.length * 3)) * 100));
  return (
    <main className="game-shell"><section className="results-screen">
      <ResourceBar resources={resources} />
      <div className="result-title"><span>欢乐颂</span><p>得分</p><strong>{score}</strong><small>历史最高 {resources.best}</small></div>
      <div className="rank-row"><article><b>柚子</b><span>71 分</span></article><article className="you"><b>你</b><span>{score} 分</span></article><article><b>秋水</b><span>54 分</span></article></div>
      <div className="reward-card"><div><Image src="/assets/melody-mascot-final.png" alt="音乐伙伴" width={1086} height={1448} unoptimized /><span>伙伴默契</span></div><div className="progress"><i style={{ width: `${progress}%` }} /><b>{progress}%</b></div><p>音符币 +{score * 2}</p></div>
      <div className="result-actions"><button onClick={onLobby}>返回大厅</button><button className="restart" onClick={onRestart}>重新挑战</button></div>
    </section></main>
  );
}
