import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Diamond,
  Grid2x2,
  KeyRound,
  Lightbulb,
  Lock,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameCanvas } from './components/GameCanvas';
import { StageSelect } from './components/StageSelect';
import { TitleScreen } from './components/TitleScreen';
import { VictoryOverlay } from './components/VictoryOverlay';
import { SoundEngine } from './game/audio';
import { applyScramble, getTotalRelics, LEVELS } from './game/levels';
import { solveSlidingHint } from './game/solver';
import { loadSaveData, recordStageClear, writeSaveData } from './game/storage';
import type { GamePhase, SaveData } from './game/types';

function makeInitialBoard(levelIdx: number): (string | null)[] {
  const lvl = LEVELS[levelIdx];
  return applyScramble(lvl.solved, lvl.cols, lvl.rows, lvl.scrambleFromSolved);
}

export default function App() {
  const [saveData, setSaveData] = useState<SaveData>(() => loadSaveData());
  const [levelIdx, setLevelIdx] = useState<number>(() => {
    const initial = loadSaveData();
    const firstIncomplete = LEVELS.findIndex((l) => !initial.stages[l.id]?.completed);
    return firstIncomplete >= 0 ? firstIncomplete : 0;
  });

  const level = LEVELS[levelIdx];
  const totalRelicsInStage = useMemo(() => getTotalRelics(level), [level]);

  const [phase, setPhase] = useState<GamePhase>('TITLE');
  const [board, setBoard] = useState<(string | null)[]>(() => makeInitialBoard(levelIdx));
  const [history, setHistory] = useState<(string | null)[][]>([]);
  const [slides, setSlides] = useState(0);
  const [hintIdx, setHintIdx] = useState<number | null>(null);
  const [showStages, setShowStages] = useState(false);

  const [relicsEarned, setRelicsEarned] = useState(0);
  const [hasKey, setHasKey] = useState(false);
  const [playTime, setPlayTime] = useState(0);
  const [victoryStats, setVictoryStats] = useState({ timeSec: 0, relics: 0 });
  const [lockedToast, setLockedToast] = useState(false);
  const lockedToastTimer = useRef<number | null>(null);

  // Sound engine instance
  const soundRef = useRef<SoundEngine | null>(null);
  if (!soundRef.current) {
    soundRef.current = new SoundEngine(saveData.muted);
  }

  // Mutable ref for mobile touch controls
  const touchInputRef = useRef({
    left: false,
    right: false,
    up: false,
    down: false,
    jumpHeld: false,
    jumpJustPressed: false,
  });

  // Compute exact optimal par distance once per level load
  const parSlides = useMemo(() => {
    const startBoard = applyScramble(level.solved, level.cols, level.rows, level.scrambleFromSolved);
    if (level.cols * level.rows <= 9) {
      const res = solveSlidingHint(startBoard, level.solved, level.cols, level.rows);
      return res.distance ?? level.parFallback;
    }
    return level.parFallback;
  }, [level]);

  // Global stats for Title screen
  const overallStats = useMemo(() => {
    let completedCount = 0;
    let totalRelics = 0;
    let maxRelics = 0;
    for (const lvl of LEVELS) {
      maxRelics += getTotalRelics(lvl);
      const rec = saveData.stages[lvl.id];
      if (rec?.completed) completedCount++;
      totalRelics += rec?.bestRelics ?? 0;
    }
    return { completedCount, totalRelics, maxRelics };
  }, [saveData]);

  const loadLevel = useCallback((nextIdx: number, nextPhase: GamePhase = 'PLANNING') => {
    setLevelIdx(nextIdx);
    setBoard(makeInitialBoard(nextIdx));
    setHistory([]);
    setSlides(0);
    setHintIdx(null);
    setRelicsEarned(0);
    setHasKey(false);
    setPlayTime(0);
    setPhase(nextPhase);
    setShowStages(false);
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !saveData.muted;
    soundRef.current?.setMuted(nextMuted);
    if (!nextMuted) soundRef.current?.unlock();
    const next: SaveData = { ...saveData, muted: nextMuted };
    setSaveData(next);
    writeSaveData(next);
  }, [saveData]);

  const handleSlideChunk = useCallback(
    (idx: number) => {
      if (phase !== 'PLANNING') return;
      setBoard((prev) => {
        const emptyIdx = prev.indexOf(null);
        if (emptyIdx < 0 || idx === emptyIdx || prev[idx] === null) return prev;
        const r = Math.floor(idx / level.cols);
        const c = idx % level.cols;
        const er = Math.floor(emptyIdx / level.cols);
        const ec = emptyIdx % level.cols;
        if (Math.abs(r - er) + Math.abs(c - ec) !== 1) return prev;

        setHistory((h) => [...h, prev]);
        const next = [...prev];
        next[emptyIdx] = next[idx];
        next[idx] = null;
        return next;
      });
      setSlides((s) => s + 1);
      setHintIdx(null);
      soundRef.current?.playSlide();
    },
    [level.cols, phase]
  );

  const handleUndo = useCallback(() => {
    if (phase !== 'PLANNING' || history.length === 0) return;
    soundRef.current?.unlock();
    const prevBoard = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setBoard(prevBoard);
    setSlides((s) => Math.max(0, s - 1));
    setHintIdx(null);
    soundRef.current?.playSlide();
  }, [history, phase]);

  const handleResetLayout = useCallback(() => {
    if (phase !== 'PLANNING') return;
    soundRef.current?.unlock();
    setBoard(makeInitialBoard(levelIdx));
    setHistory([]);
    setSlides(0);
    setHintIdx(null);
    soundRef.current?.playUnlock();
  }, [levelIdx, phase]);

  const handleHint = useCallback(() => {
    if (phase !== 'PLANNING') return;
    soundRef.current?.unlock();
    const res = solveSlidingHint(board, level.solved, level.cols, level.rows);
    if (res.hintChunkIdx !== null) {
      setHintIdx(res.hintChunkIdx);
    } else {
      setHintIdx(null);
    }
  }, [board, level.cols, level.rows, level.solved, phase]);

  const handleLockAndPlay = useCallback(() => {
    soundRef.current?.unlock();
    soundRef.current?.playLock();
    setHintIdx(null);
    setRelicsEarned(0);
    setHasKey(false);
    setPlayTime(0);
    setPhase('PLAYING');
  }, []);

  const handleEditLayout = useCallback(() => {
    soundRef.current?.unlock();
    soundRef.current?.playUnlock();
    setRelicsEarned(0);
    setHasKey(false);
    setPlayTime(0);
    setLockedToast(false);
    setPhase('PLANNING');
  }, []);

  const handleRestartRun = useCallback(() => {
    soundRef.current?.unlock();
    soundRef.current?.playLock();
    setRelicsEarned(0);
    setHasKey(false);
    setPlayTime(0);
    // Toggle through brief re-entry cleanly
    setPhase('PLANNING');
    window.requestAnimationFrame(() => {
      setPhase('PLAYING');
    });
  }, []);

  const handleLockedClickFeedback = useCallback(() => {
    setLockedToast(true);
    if (lockedToastTimer.current !== null) {
      window.clearTimeout(lockedToastTimer.current);
    }
    lockedToastTimer.current = window.setTimeout(() => {
      setLockedToast(false);
    }, 1800);
  }, []);

  const handleVictory = useCallback(
    (elapsedSec: number, relics: number) => {
      setVictoryStats({ timeSec: elapsedSec, relics });
      setPhase('VICTORY');
      setSaveData((prev) => recordStageClear(prev, level.id, slides, elapsedSec, relics));
    },
    [level.id, slides]
  );

  // Global keyboard shortcuts for phase switching, undo, hint
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showStages) {
        if (e.code === 'Escape') setShowStages(false);
        return;
      }

      if (phase === 'PLANNING') {
        if (e.code === 'Enter') {
          e.preventDefault();
          handleLockAndPlay();
        } else if (e.code === 'KeyH') {
          e.preventDefault();
          handleHint();
        } else if (e.code === 'KeyZ' || e.code === 'Backspace') {
          e.preventDefault();
          handleUndo();
        } else if (e.code === 'KeyR') {
          e.preventDefault();
          handleResetLayout();
        }
      } else if (phase === 'PLAYING') {
        if (e.code === 'KeyE' || e.code === 'Escape' || e.code === 'Tab') {
          e.preventDefault();
          handleEditLayout();
        } else if (e.code === 'KeyR') {
          e.preventDefault();
          handleRestartRun();
        }
      } else if (phase === 'VICTORY') {
        if (e.code === 'Enter' && levelIdx < LEVELS.length - 1) {
          e.preventDefault();
          loadLevel(levelIdx + 1, 'PLANNING');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleEditLayout,
    handleHint,
    handleLockAndPlay,
    handleResetLayout,
    handleRestartRun,
    handleUndo,
    levelIdx,
    loadLevel,
    phase,
    showStages,
  ]);

  // Clear timer on unmount
  useEffect(() => {
    return () => {
      if (lockedToastTimer.current !== null) {
        window.clearTimeout(lockedToastTimer.current);
      }
    };
  }, []);

  const isBoardSolved = useMemo(
    () => board.every((val, i) => val === level.solved[i]),
    [board, level.solved]
  );

  const formatTimer = (sec: number) =>
    sec >= 60
      ? `${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, '0')}`
      : `${sec.toFixed(1)}s`;

  const bindTouch = (key: 'left' | 'right' | 'up' | 'down' | 'jump') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      soundRef.current?.unlock();
      if (key === 'jump') {
        touchInputRef.current.jumpHeld = true;
        touchInputRef.current.jumpJustPressed = true;
      } else {
        touchInputRef.current[key] = true;
      }
    },
    onPointerUp: () => {
      if (key === 'jump') touchInputRef.current.jumpHeld = false;
      else touchInputRef.current[key] = false;
    },
    onPointerLeave: () => {
      if (key === 'jump') touchInputRef.current.jumpHeld = false;
      else touchInputRef.current[key] = false;
    },
    onPointerCancel: () => {
      if (key === 'jump') touchInputRef.current.jumpHeld = false;
      else touchInputRef.current[key] = false;
    },
  });

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#171f28]">
      {/* Full-viewport interactive game canvas */}
      <GameCanvas
        level={level}
        board={board}
        phase={phase}
        hintIdx={hintIdx}
        sound={soundRef.current}
        touchInput={touchInputRef}
        onSlideChunk={handleSlideChunk}
        onLockedClickFeedback={handleLockedClickFeedback}
        onRelicChange={setRelicsEarned}
        onKeyChange={setHasKey}
        onVictory={handleVictory}
        onPlayTimeTick={setPlayTime}
      />

      {/* Top HUD Bar (shown during PLANNING, PLAYING, VICTORY) */}
      {phase !== 'TITLE' && (
        <header className="absolute top-0 left-0 right-0 z-10 h-14 px-4 sm:px-6 flex items-center justify-between gap-4 bg-gradient-to-b from-[#121820]/95 via-[#121820]/75 to-transparent pointer-events-none">
          {/* Left: Brand + Stage Title */}
          <div className="flex items-center gap-3 min-w-0 pointer-events-auto">
            <button
              type="button"
              onClick={() => setPhase('TITLE')}
              className="font-display text-lg font-bold tracking-tight text-[#f6f1e6] hover:text-[#ebd088] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Wayframe
            </button>
            <span aria-hidden="true" className="text-white/25 hidden sm:inline">
              ·
            </span>
            <div className="hidden sm:flex items-center gap-2 text-xs text-[#cfd8e0] truncate">
              <span className="font-mono-num text-[#c9ab6b]">{level.id}</span>
              <span className="font-medium text-[#eef1f4] truncate">{level.name}</span>
            </div>
          </div>

          {/* Center: Quiet Unboxed Phase & Counters */}
          <div className="hidden md:flex items-center gap-3 text-xs text-[#b9c6d3] font-mono-num pointer-events-none">
            <span className="inline-flex items-center gap-1.5 font-sans font-medium text-[#f0e8d4]">
              {phase === 'PLANNING' ? (
                <>
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#52cfc2]" />
                  <span>Planning</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-[#e2b65a]" />
                  <span>Locked</span>
                </>
              )}
            </span>
            <span aria-hidden="true" className="text-white/20">
              ·
            </span>
            <span>
              Slides {slides}/{parSlides}
            </span>
            <span aria-hidden="true" className="text-white/20">
              ·
            </span>
            <span className="inline-flex items-center gap-1">
              <Diamond className={`w-3.5 h-3.5 ${relicsEarned > 0 ? 'text-[#52cfc2] fill-[#52cfc2]' : 'text-[#738496]'}`} />
              <span>
                {relicsEarned}/{totalRelicsInStage}
              </span>
            </span>
            {hasKey && (
              <>
                <span aria-hidden="true" className="text-white/20">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-[#f2cb6e]">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Key</span>
                </span>
              </>
            )}
            {phase === 'PLAYING' && (
              <>
                <span aria-hidden="true" className="text-white/20">
                  ·
                </span>
                <span className="text-[#eef2f5] min-w-[44px]">{formatTimer(playTime)}</span>
              </>
            )}
          </div>

          {/* Right: Primary Phase Switch + Utility Buttons */}
          <div className="flex items-center gap-2 shrink-0 pointer-events-auto">
            {phase === 'PLANNING' ? (
              <button
                type="button"
                onClick={handleLockAndPlay}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#d49e42] hover:bg-[#e1ae52] active:scale-[0.98] text-[#171d24] text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Lock & Play</span>
              </button>
            ) : phase === 'PLAYING' ? (
              <button
                type="button"
                onClick={handleEditLayout}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#24303e] hover:bg-[#2f3e50] text-[#f2efe9] text-xs font-medium border border-[#d49e42]/45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#e2b65a]" />
                <span>Edit Layout</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setShowStages(true)}
              className="p-2 rounded-lg text-[#c2cfd9] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              aria-label="Open stage select"
              title="Stages"
            >
              <Grid2x2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              className="p-2 rounded-lg text-[#c2cfd9] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              aria-label={saveData.muted ? 'Unmute sound' : 'Mute sound'}
              title={saveData.muted ? 'Unmute' : 'Mute'}
            >
              {saveData.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </header>
      )}

      {/* Brief non-blocking notice when player clicks a chunk during PLAYING */}
      {lockedToast && phase === 'PLAYING' && (
        <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-md bg-[#18212b]/92 border border-[#d49e42]/45 text-xs text-[#f0e4c6] shadow-lg animate-panel-in whitespace-nowrap">
          Locked while running — click Edit Layout to rearrange
        </div>
      )}

      {/* Bottom Toolbar / Controls (compact, <= 12% viewport height) */}
      {phase === 'PLANNING' && (
        <footer className="absolute bottom-0 left-0 right-0 z-10 h-14 px-4 sm:px-6 flex items-center justify-between gap-4 bg-gradient-to-t from-[#121820]/95 via-[#121820]/75 to-transparent pointer-events-none">
          <p className="text-xs text-[#b7c5d2] truncate pointer-events-none hidden sm:block">
            {isBoardSolved
              ? 'One valid route is aligned — lock to run it, or keep sliding for a different path.'
              : level.tip}
          </p>

          <div className="flex items-center gap-2 ml-auto pointer-events-auto">
            <button
              type="button"
              onClick={handleHint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#202a36]/90 hover:bg-[#2a3747] text-[#e8d29c] text-xs font-medium border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Highlight next move (H)"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>Hint</span>
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#202a36]/90 hover:bg-[#2a3747] disabled:opacity-40 disabled:cursor-not-allowed text-[#d5dee6] text-xs font-medium border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Undo slide (Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>

            <button
              type="button"
              onClick={handleResetLayout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#202a36]/90 hover:bg-[#2a3747] text-[#d5dee6] text-xs font-medium border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Reset layout (R)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </footer>
      )}

      {phase === 'PLAYING' && (
        <footer className="absolute bottom-0 left-0 right-0 z-10 px-4 sm:px-6 pb-3 pt-2 flex items-end justify-between gap-4 bg-gradient-to-t from-[#121820]/90 to-transparent pointer-events-none">
          {/* Desktop quiet keybind hint */}
          <div className="hidden md:flex items-center gap-2.5 text-xs text-[#a5b4c2] pointer-events-none pb-1.5">
            <span>WASD / Arrows Move & Climb</span>
            <span aria-hidden="true" className="text-white/20">
              ·
            </span>
            <span>Space Jump</span>
            <span aria-hidden="true" className="text-white/20">
              ·
            </span>
            <span>R Restart Run</span>
            <span aria-hidden="true" className="text-white/20">
              ·
            </span>
            <span>E Edit Layout</span>
          </div>

          <button
            type="button"
            onClick={handleRestartRun}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#202a36]/90 hover:bg-[#2a3747] text-[#d5dee6] text-xs font-medium border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer pointer-events-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart Run</span>
          </button>

          {/* Touch controls strictly on mobile / compact screens */}
          <div className="flex md:hidden items-center justify-between w-full pointer-events-auto pb-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Move Left"
                {...bindTouch('left')}
                className="w-11 h-11 rounded-lg bg-[#222d3a]/88 active:bg-[#334457] border border-white/15 flex items-center justify-center text-[#eef2f5]"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Climb Up"
                {...bindTouch('up')}
                className="w-11 h-11 rounded-lg bg-[#222d3a]/88 active:bg-[#334457] border border-white/15 flex items-center justify-center text-[#eef2f5]"
              >
                <ArrowUp className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Climb Down"
                {...bindTouch('down')}
                className="w-11 h-11 rounded-lg bg-[#222d3a]/88 active:bg-[#334457] border border-white/15 flex items-center justify-center text-[#eef2f5]"
              >
                <ArrowDown className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Move Right"
                {...bindTouch('right')}
                className="w-11 h-11 rounded-lg bg-[#222d3a]/88 active:bg-[#334457] border border-white/15 flex items-center justify-center text-[#eef2f5]"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              {...bindTouch('jump')}
              className="px-5 h-11 rounded-lg bg-[#d49e42] active:bg-[#e1ae52] text-[#171d24] text-sm font-bold shadow-md"
            >
              Jump
            </button>
          </div>
        </footer>
      )}

      {/* Title Screen */}
      {phase === 'TITLE' && (
        <TitleScreen
          completedCount={overallStats.completedCount}
          totalStages={LEVELS.length}
          totalRelics={overallStats.totalRelics}
          maxRelics={overallStats.maxRelics}
          onStart={() => loadLevel(levelIdx, 'PLANNING')}
          onOpenStages={() => setShowStages(true)}
        />
      )}

      {/* Victory Overlay */}
      {phase === 'VICTORY' && (
        <VictoryOverlay
          stageName={level.name}
          stageNumber={level.id}
          slides={slides}
          par={parSlides}
          timeSec={victoryStats.timeSec}
          relics={victoryStats.relics}
          totalRelics={totalRelicsInStage}
          hasNext={levelIdx < LEVELS.length - 1}
          onNext={() => loadLevel(levelIdx + 1, 'PLANNING')}
          onReplay={handleRestartRun}
          onEditLayout={handleEditLayout}
        />
      )}

      {/* Stage Selector Modal */}
      {showStages && (
        <StageSelect
          currentLevelId={level.id}
          records={saveData.stages}
          onSelect={(id) => {
            const idx = LEVELS.findIndex((l) => l.id === id);
            if (idx >= 0) loadLevel(idx, 'PLANNING');
          }}
          onClose={() => setShowStages(false)}
        />
      )}
    </div>
  );
}
