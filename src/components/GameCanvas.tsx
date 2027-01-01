import React, { useEffect, useRef } from 'react';
import type { SoundEngine } from '../game/audio';
import {
  createInitialPlayer,
  createTurrets,
  PLAYER_HEIGHT,
  stepPlayer,
  stepTurretsAndProjectiles,
} from '../game/physics';
import { computeBoardLayout, renderFrame, type BoardLayout, type RenderState } from '../game/renderer';
import type {
  GamePhase,
  InputState,
  LevelDef,
  Particle,
  PlayerState,
  Projectile,
  ScarfNode,
  TurretState,
} from '../game/types';

interface GameCanvasProps {
  level: LevelDef;
  board: (string | null)[];
  phase: GamePhase;
  hintIdx: number | null;
  sound: SoundEngine;
  touchInput: React.MutableRefObject<{
    left: boolean;
    right: boolean;
    up: boolean;
    down: boolean;
    jumpHeld: boolean;
    jumpJustPressed: boolean;
  }>;
  onSlideChunk: (idx: number) => void;
  onLockedClickFeedback: () => void;
  onRelicChange: (count: number) => void;
  onKeyChange: (hasKey: boolean) => void;
  onVictory: (elapsedSec: number, relics: number) => void;
  onPlayTimeTick: (elapsedSec: number) => void;
}

const SCARF_NODES = 6;

function initScarf(x: number, y: number): ScarfNode[] {
  return Array.from({ length: SCARF_NODES }, (_, i) => ({ x: x - i * 0.14, y }));
}

function updateScarf(scarf: ScarfNode[], player: PlayerState, time: number, dt: number) {
  if (scarf.length === 0) return;
  const anchorX = player.x - player.facing * 0.12;
  const anchorY = player.y - PLAYER_HEIGHT * 0.56;
  scarf[0].x = anchorX;
  scarf[0].y = anchorY;

  const segLen = 0.135;
  const windX = -player.facing * 0.65 + Math.sin(time * 4.2) * 0.45 - player.vx * 0.16;
  const gravityY = 1.6 + Math.cos(time * 3.1) * 0.35;

  for (let i = 1; i < scarf.length; i++) {
    const prev = scarf[i - 1];
    const curr = scarf[i];
    curr.x += windX * dt * 2.2;
    curr.y += gravityY * dt * 1.4;

    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    if (dist > segLen) {
      curr.x = prev.x + (dx / dist) * segLen;
      curr.y = prev.y + (dy / dist) * segLen;
    }
  }
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  level,
  board,
  phase,
  hintIdx,
  sound,
  touchInput,
  onSlideChunk,
  onLockedClickFeedback,
  onRelicChange,
  onKeyChange,
  onVictory,
  onPlayTimeTick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layoutRef = useRef<BoardLayout | null>(null);

  // Refs synced to latest props without tearing down RAF loop
  const levelRef = useRef(level);
  const boardRef = useRef(board);
  const phaseRef = useRef(phase);
  const hintRef = useRef(hintIdx);
  const soundRef = useRef(sound);
  const callbacksRef = useRef({
    onSlideChunk,
    onLockedClickFeedback,
    onRelicChange,
    onKeyChange,
    onVictory,
    onPlayTimeTick,
  });

  useEffect(() => {
    levelRef.current = level;
  }, [level]);
  useEffect(() => {
    boardRef.current = board;
  }, [board]);
  useEffect(() => {
    hintRef.current = hintIdx;
  }, [hintIdx]);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);
  useEffect(() => {
    callbacksRef.current = {
      onSlideChunk,
      onLockedClickFeedback,
      onRelicChange,
      onKeyChange,
      onVictory,
      onPlayTimeTick,
    };
  });

  // Mutable simulation state inside ref
  const simRef = useRef<{
    chunkAnimPos: Record<string, { x: number; y: number }>;
    player: PlayerState;
    scarf: ScarfNode[];
    particles: Particle[];
    turrets: TurretState[];
    projectiles: Projectile[];
    hoverIdx: number | null;
    drag: {
      idx: number;
      pointerId: number;
      startX: number;
      startY: number;
      dx: number;
      dy: number;
      dir: 'L' | 'R' | 'U' | 'D';
      moved: boolean;
    } | null;
    lockAnim: number;
    rattle: { idx: number; amount: number } | null;
    screenShake: number;
    runTime: number;
    lastTickSent: number;
    keys: { left: boolean; right: boolean; up: boolean; down: boolean; jumpHeld: boolean; jumpJustPressed: boolean };
    reducedMotion: boolean;
  }>({
    chunkAnimPos: {},
    player: createInitialPlayer(board, level),
    scarf: [],
    particles: [],
    turrets: [],
    projectiles: [],
    hoverIdx: null,
    drag: null,
    lockAnim: 0,
    rattle: null,
    screenShake: 0,
    runTime: 0,
    lastTickSent: 0,
    keys: { left: false, right: false, up: false, down: false, jumpHeld: false, jumpJustPressed: false },
    reducedMotion:
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  });

  // Reset player & animated positions when level changes
  useEffect(() => {
    const sim = simRef.current;
    const anim: Record<string, { x: number; y: number }> = {};
    for (let i = 0; i < board.length; i++) {
      const id = board[i];
      if (!id) continue;
      anim[id] = { x: i % level.cols, y: Math.floor(i / level.cols) };
    }
    sim.chunkAnimPos = anim;
    sim.player = createInitialPlayer(board, level);
    sim.scarf = initScarf(sim.player.x, sim.player.y - PLAYER_HEIGHT * 0.56);
    sim.particles = [];
    sim.turrets = createTurrets(board, level);
    sim.projectiles = [];
    sim.runTime = 0;
    sim.lastTickSent = 0;
    sim.drag = null;
    sim.rattle = null;
    callbacksRef.current.onRelicChange(0);
    callbacksRef.current.onKeyChange(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id]);

  // Reset player cleanly when transitioning into PLAYING or back to PLANNING
  useEffect(() => {
    const sim = simRef.current;
    const prevPhase = phaseRef.current;
    phaseRef.current = phase;

    if (phase === 'PLAYING' && prevPhase !== 'PLAYING') {
      sim.player = createInitialPlayer(boardRef.current, levelRef.current);
      sim.scarf = initScarf(sim.player.x, sim.player.y - PLAYER_HEIGHT * 0.56);
      sim.turrets = createTurrets(boardRef.current, levelRef.current);
      sim.projectiles = [];
      sim.runTime = 0;
      sim.lastTickSent = 0;
      sim.drag = null;
      sim.screenShake = 3.6;
      callbacksRef.current.onRelicChange(0);
      callbacksRef.current.onKeyChange(false);
      // Snap all chunk animation positions tightly on lock
      const curBoard = boardRef.current;
      const curLevel = levelRef.current;
      for (let i = 0; i < curBoard.length; i++) {
        const id = curBoard[i];
        if (!id) continue;
        sim.chunkAnimPos[id] = { x: i % curLevel.cols, y: Math.floor(i / curLevel.cols) };
      }
      // Subtle lock spark puffs on frame edges
      spawnBurst(
        sim.particles,
        sim.player.x,
        sim.player.y - 0.4,
        10,
        '#f2cb6e',
        3.2,
        0.4,
        'diamond'
      );
    } else if (phase === 'PLANNING') {
      sim.player = createInitialPlayer(boardRef.current, levelRef.current);
      sim.scarf = initScarf(sim.player.x, sim.player.y - PLAYER_HEIGHT * 0.56);
      sim.turrets = createTurrets(boardRef.current, levelRef.current);
      sim.projectiles = [];
      sim.keys.left = false;
      sim.keys.right = false;
      sim.keys.up = false;
      sim.keys.down = false;
      sim.keys.jumpHeld = false;
      sim.keys.jumpJustPressed = false;
      callbacksRef.current.onRelicChange(0);
      callbacksRef.current.onKeyChange(false);
    }
  }, [phase]);

  // Spawn helper
  function spawnBurst(
    list: Particle[],
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    maxLife: number,
    shape: Particle['shape'] = 'circle',
    gravity = 10
  ) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random() * 0.75);
      list.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - speed * 0.25,
        life: maxLife * (0.7 + Math.random() * 0.5),
        maxLife: maxLife * 1.15,
        size: 0.14 + Math.random() * 0.18,
        color,
        gravity,
        shape,
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 9,
      });
    }
  }

  // Keyboard controls for platforming
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'PLAYING') return;
      const sim = simRef.current;
      const code = e.code;

      if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        sim.keys.left = true;
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        sim.keys.right = true;
      } else if (code === 'ArrowUp' || code === 'KeyW') {
        e.preventDefault();
        sim.keys.up = true;
        if (!e.repeat) {
          sim.keys.jumpJustPressed = true;
          sim.keys.jumpHeld = true;
        }
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        e.preventDefault();
        sim.keys.down = true;
      } else if (code === 'Space') {
        e.preventDefault();
        if (!e.repeat) {
          sim.keys.jumpJustPressed = true;
        }
        sim.keys.jumpHeld = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const sim = simRef.current;
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') sim.keys.left = false;
      else if (code === 'ArrowRight' || code === 'KeyD') sim.keys.right = false;
      else if (code === 'ArrowUp' || code === 'KeyW') {
        sim.keys.up = false;
        sim.keys.jumpHeld = false;
      } else if (code === 'ArrowDown' || code === 'KeyS') sim.keys.down = false;
      else if (code === 'Space') sim.keys.jumpHeld = false;
    };

    const onBlur = () => {
      const sim = simRef.current;
      sim.keys.left = false;
      sim.keys.right = false;
      sim.keys.up = false;
      sim.keys.down = false;
      sim.keys.jumpHeld = false;
      sim.keys.jumpJustPressed = false;
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Main animation & physics loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    const fixedDt = 1 / 120;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0, rawDt));
      const timeSec = now / 1000;

      const sim = simRef.current;
      const curLevel = levelRef.current;
      const curBoard = boardRef.current;
      const curPhase = phaseRef.current;

      // Smooth chunk slide interpolation
      const slideLerp = 1 - Math.exp(-dt * 20);
      for (let i = 0; i < curBoard.length; i++) {
        const id = curBoard[i];
        if (!id) continue;
        const tx = i % curLevel.cols;
        const ty = Math.floor(i / curLevel.cols);
        const anim = sim.chunkAnimPos[id];
        if (!anim) {
          sim.chunkAnimPos[id] = { x: tx, y: ty };
        } else {
          anim.x += (tx - anim.x) * slideLerp;
          anim.y += (ty - anim.y) * slideLerp;
          if (Math.abs(tx - anim.x) < 0.002) anim.x = tx;
          if (Math.abs(ty - anim.y) < 0.002) anim.y = ty;
        }
      }

      // Smooth lock clamp animation
      const lockTarget = curPhase === 'PLAYING' || curPhase === 'VICTORY' ? 1 : 0;
      sim.lockAnim += (lockTarget - sim.lockAnim) * (1 - Math.exp(-dt * 14));
      if (Math.abs(lockTarget - sim.lockAnim) < 0.004) sim.lockAnim = lockTarget;

      // Decay rattle & shake
      if (sim.rattle) {
        sim.rattle.amount = Math.max(0, sim.rattle.amount - dt * 5.2);
        if (sim.rattle.amount <= 0) sim.rattle = null;
      }
      if (sim.screenShake > 0) {
        sim.screenShake = Math.max(0, sim.screenShake - dt * 16);
      }

      // Step platformer physics while PLAYING
      if (curPhase === 'PLAYING') {
        sim.runTime += dt;
        if (sim.runTime - sim.lastTickSent >= 0.06) {
          sim.lastTickSent = sim.runTime;
          callbacksRef.current.onPlayTimeTick(sim.runTime);
        }

        const mergedInput: InputState = {
          left: sim.keys.left || touchInput.current.left,
          right: sim.keys.right || touchInput.current.right,
          up: sim.keys.up || touchInput.current.up,
          down: sim.keys.down || touchInput.current.down,
          jumpHeld: sim.keys.jumpHeld || touchInput.current.jumpHeld,
          jumpJustPressed: sim.keys.jumpJustPressed || touchInput.current.jumpJustPressed,
        };
        sim.keys.jumpJustPressed = false;
        touchInput.current.jumpJustPressed = false;

        accumulator += dt;
        let stepCount = 0;
        while (accumulator >= fixedDt && stepCount < 8) {
          stepCount++;
          accumulator -= fixedDt;
          const callbacks = {
            onJump: () => {
              soundRef.current.playJump();
              spawnBurst(sim.particles, sim.player.x, sim.player.y, 5, '#e8e0cf', 2.4, 0.28, 'circle', 3);
            },
            onLand: (impact: number) => {
              soundRef.current.playLand(impact);
              spawnBurst(sim.particles, sim.player.x, sim.player.y, 6, '#d9cfc0', 2.1, 0.26, 'circle', 2);
              if (impact > 15) sim.screenShake = Math.min(4.5, (impact - 13) * 0.4);
            },
            onStep: () => soundRef.current.playStep(),
            onSpring: () => {
              soundRef.current.playSpring();
              sim.screenShake = 2.6;
              spawnBurst(sim.particles, sim.player.x, sim.player.y, 12, '#f0be5b', 4.8, 0.42, 'diamond', 8);
            },
            onCollectRelic: (wx: number, wy: number) => {
              soundRef.current.playCollectRelic();
              callbacksRef.current.onRelicChange(sim.player.collectedRelics.size);
              spawnBurst(sim.particles, wx, wy, 14, '#56d8cb', 4.5, 0.55, 'diamond', 4);
            },
            onCollectKey: (wx: number, wy: number) => {
              soundRef.current.playCollectKey();
              callbacksRef.current.onKeyChange(true);
              spawnBurst(sim.particles, wx, wy, 18, '#f5cc66', 5.2, 0.65, 'diamond', 5);
            },
            onGateOpen: () => {
              soundRef.current.playGateOpen();
              sim.screenShake = 3.0;
            },
            onDeath: (wx: number, wy: number) => {
              soundRef.current.playDeath();
              sim.screenShake = 6.5;
              sim.projectiles = [];
              spawnBurst(sim.particles, wx, wy, 20, '#df6537', 6.0, 0.55, 'square', 14);
              spawnBurst(sim.particles, wx, wy, 10, '#2a3340', 4.5, 0.5, 'square', 16);
            },
            onRespawn: () => {
              soundRef.current.playRespawn();
              sim.projectiles = [];
              sim.scarf = initScarf(sim.player.x, sim.player.y - PLAYER_HEIGHT * 0.56);
              spawnBurst(sim.particles, sim.player.x, sim.player.y - 0.4, 10, '#f2e8cf', 3.0, 0.35, 'circle', 2);
            },
            onShoot: (wx: number, wy: number) => {
              soundRef.current.playShoot();
              sim.screenShake = Math.max(sim.screenShake, 1.4);
              spawnBurst(sim.particles, wx, wy, 6, '#f6b352', 3.6, 0.25, 'circle', 3);
            },
            onBoltHit: (wx: number, wy: number) => {
              soundRef.current.playBoltHit();
              spawnBurst(sim.particles, wx, wy, 6, '#ee723a', 3.2, 0.22, 'diamond', 6);
            },
            onWrap: (fromX: number, fromY: number, toX: number, toY: number, dx: number, dy: number) => {
              soundRef.current.playWrap();
              for (const n of sim.scarf) {
                n.x += dx;
                n.y += dy;
              }
              spawnBurst(sim.particles, fromX, fromY, 9, '#56d8cb', 3.8, 0.34, 'diamond', 2);
              spawnBurst(sim.particles, toX, toY, 9, '#56d8cb', 3.8, 0.34, 'diamond', 2);
            },
            onVictory: (wx: number, wy: number) => {
              soundRef.current.playVictory();
              sim.screenShake = 4.2;
              sim.projectiles = [];
              const palette = ['#f5cb62', '#52cfc2', '#e06d3e', '#faf2de'];
              for (let k = 0; k < 48; k++) {
                const a = Math.random() * Math.PI * 2;
                const sp = 3 + Math.random() * 8;
                sim.particles.push({
                  x: wx,
                  y: wy,
                  vx: Math.cos(a) * sp,
                  vy: Math.sin(a) * sp - 4.5,
                  life: 0.9 + Math.random() * 0.85,
                  maxLife: 1.75,
                  size: 0.16 + Math.random() * 0.22,
                  color: palette[k % palette.length],
                  gravity: 11,
                  shape: k % 2 === 0 ? 'diamond' : 'square',
                  rot: Math.random() * Math.PI,
                  vRot: (Math.random() - 0.5) * 11,
                });
              }
              callbacksRef.current.onVictory(sim.runTime, sim.player.collectedRelics.size);
            },
          };
          const won = stepPlayer(sim.player, curBoard, curLevel, mergedInput, fixedDt, callbacks);
          if (!won) {
            stepTurretsAndProjectiles(
              sim.turrets,
              sim.projectiles,
              sim.player,
              curBoard,
              curLevel,
              fixedDt,
              callbacks
            );
          }
          // Only pass jumpJustPressed on the very first sub-step
          mergedInput.jumpJustPressed = false;
          if (won) break;
        }
        updateScarf(sim.scarf, sim.player, timeSec, dt);
      }

      // Update particles
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const p = sim.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          sim.particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - dt * 1.4;
        p.rot += p.vRot * dt;
      }

      // Render frame
      const rect = canvas.getBoundingClientRect();
      const renderState: RenderState = {
        level: curLevel,
        board: curBoard,
        phase: curPhase,
        time: timeSec,
        chunkAnimPos: sim.chunkAnimPos,
        hoverIdx: sim.hoverIdx,
        dragInfo: sim.drag
          ? { idx: sim.drag.idx, dx: sim.drag.dx, dy: sim.drag.dy, dir: sim.drag.dir }
          : null,
        lockAnim: sim.lockAnim,
        rattle: sim.rattle,
        hintIdx: hintRef.current,
        screenShake: sim.screenShake,
        player: sim.player,
        scarf: sim.scarf,
        particles: sim.particles,
        turrets: sim.turrets,
        projectiles: sim.projectiles,
        reducedMotion: sim.reducedMotion,
      };
      layoutRef.current = renderFrame(ctx, rect.width, rect.height, renderState);

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [touchInput]);

  // Pointer hit-testing helpers
  function hitTestCell(clientX: number, clientY: number): number | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    const layout = layoutRef.current ?? computeBoardLayout(rect.width, rect.height, levelRef.current, phaseRef.current);
    const c = Math.floor((lx - layout.originX) / layout.chunkPx);
    const r = Math.floor((ly - layout.originY) / layout.chunkPx);
    if (c < 0 || c >= levelRef.current.cols || r < 0 || r >= levelRef.current.rows) return null;
    return r * levelRef.current.cols + c;
  }

  function getAdjacentEmptyDir(idx: number): 'L' | 'R' | 'U' | 'D' | null {
    const curBoard = boardRef.current;
    const cols = levelRef.current.cols;
    const emptyIdx = curBoard.indexOf(null);
    if (emptyIdx < 0 || idx === emptyIdx || curBoard[idx] === null) return null;
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const er = Math.floor(emptyIdx / cols);
    const ec = emptyIdx % cols;
    if (Math.abs(r - er) + Math.abs(c - ec) !== 1) return null;
    if (ec < c) return 'L';
    if (ec > c) return 'R';
    if (er < r) return 'U';
    return 'D';
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    soundRef.current.unlock();
    const idx = hitTestCell(e.clientX, e.clientY);
    if (idx === null) return;

    const curPhase = phaseRef.current;
    if (curPhase === 'PLAYING') {
      // Tactile lock feedback: rattle the clicked chunk!
      if (boardRef.current[idx] !== null) {
        simRef.current.rattle = { idx, amount: 1 };
        soundRef.current.playLockedRattle();
        callbacksRef.current.onLockedClickFeedback();
      }
      return;
    }

    if (curPhase !== 'PLANNING') return;
    const dir = getAdjacentEmptyDir(idx);
    if (!dir) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    simRef.current.drag = {
      idx,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      dy: 0,
      dir,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sim = simRef.current;
    const drag = sim.drag;

    if (drag && drag.pointerId === e.pointerId) {
      const layout = layoutRef.current;
      const maxDist = layout ? layout.chunkPx : 140;
      const rawDx = e.clientX - drag.startX;
      const rawDy = e.clientY - drag.startY;
      let dx = 0;
      let dy = 0;
      if (drag.dir === 'L') dx = Math.max(-maxDist, Math.min(0, rawDx));
      else if (drag.dir === 'R') dx = Math.min(maxDist, Math.max(0, rawDx));
      else if (drag.dir === 'U') dy = Math.max(-maxDist, Math.min(0, rawDy));
      else if (drag.dir === 'D') dy = Math.min(maxDist, Math.max(0, rawDy));

      drag.dx = dx;
      drag.dy = dy;
      if (Math.hypot(dx, dy) > 8) drag.moved = true;
      return;
    }

    if (phaseRef.current === 'PLANNING') {
      sim.hoverIdx = hitTestCell(e.clientX, e.clientY);
    } else {
      sim.hoverIdx = null;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sim = simRef.current;
    const drag = sim.drag;
    if (!drag || drag.pointerId !== e.pointerId) return;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }

    const layout = layoutRef.current;
    const chunkPx = layout ? layout.chunkPx : 140;
    const dist = Math.hypot(drag.dx, drag.dy);

    // Click (minimal drag) OR dragged > 22% toward empty slot triggers smooth slide!
    const shouldSlide = !drag.moved || dist > chunkPx * 0.22;
    const slideIdx = drag.idx;
    const chunkId = boardRef.current[slideIdx];
    const startDragDx = drag.dx / chunkPx;
    const startDragDy = drag.dy / chunkPx;
    sim.drag = null;

    if (shouldSlide && chunkId) {
      // Seed animation pos from exact drag release point for seamless snap!
      const cols = levelRef.current.cols;
      sim.chunkAnimPos[chunkId] = {
        x: (slideIdx % cols) + startDragDx,
        y: Math.floor(slideIdx / cols) + startDragDy,
      };
      callbacksRef.current.onSlideChunk(slideIdx);
    }
  };

  const cursorClass =
    phase === 'PLANNING'
      ? 'cursor-grab active:cursor-grabbing'
      : phase === 'PLAYING'
        ? 'cursor-default'
        : 'cursor-default';

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={() => {
        if (!simRef.current.drag) simRef.current.hoverIdx = null;
      }}
      className={`block w-full h-full touch-none ${cursorClass}`}
      aria-label="Wayframe puzzle platformer canvas"
    />
  );
};
