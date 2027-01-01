import { findAlignedSeamPairs, findWrappedEdgePairs, THEME_PALETTES } from './levels';
import { PLAYER_HEIGHT } from './physics';
import {
  CHUNK_SIZE,
  type GamePhase,
  type LevelDef,
  type Particle,
  type PlayerState,
  type Projectile,
  type ScarfNode,
  type ThemePalette,
  type TurretState,
} from './types';

export interface BoardLayout {
  originX: number;
  originY: number;
  chunkPx: number;
  tilePx: number;
  boardW: number;
  boardH: number;
  gapPx: number;
}

export interface RenderState {
  level: LevelDef;
  board: (string | null)[];
  phase: GamePhase;
  time: number;
  /** Animated visual position (in grid coords col/row) per chunkId */
  chunkAnimPos: Record<string, { x: number; y: number }>;
  /** Currently hovered chunk index (in board array) during PLANNING */
  hoverIdx: number | null;
  /** Active drag offset in pixels */
  dragInfo: {
    idx: number;
    dx: number;
    dy: number;
    dir: 'L' | 'R' | 'U' | 'D';
  } | null;
  /** 0 = unlocked (PLANNING), 1 = locked down (PLAYING / VICTORY) */
  lockAnim: number;
  /** Subtle rattle pulse when player clicks a locked chunk during PLAYING */
  rattle: { idx: number; amount: number } | null;
  /** Optional hint chunk index */
  hintIdx: number | null;
  /** Shake magnitude in pixels */
  screenShake: number;
  player: PlayerState;
  scarf: ScarfNode[];
  particles: Particle[];
  turrets: TurretState[];
  projectiles: Projectile[];
  /** Optional reduced motion preference */
  reducedMotion: boolean;
}

export function computeBoardLayout(
  canvasW: number,
  canvasH: number,
  level: LevelDef,
  phase: GamePhase
): BoardLayout {
  const isLarge = level.rows >= 5 || level.cols >= 5;
  const topReserve = phase === 'TITLE' ? 40 : isLarge ? 64 : 88;
  const bottomReserve = phase === 'TITLE' ? 40 : isLarge ? 58 : 76;
  const sideReserve = phase === 'TITLE' ? 48 : isLarge ? 24 : 40;

  const availW = Math.max(240, canvasW - sideReserve * 2);
  const availH = Math.max(200, canvasH - topReserve - bottomReserve);

  // Subtle gap between chunks opens slightly in PLANNING so sliding reads vividly,
  // and pulls snugly together when LOCKED in PLAYING.
  const maxChunkW = availW / level.cols;
  const maxChunkH = availH / level.rows;
  const chunkPx = Math.floor(Math.min(maxChunkW, maxChunkH, 240));
  const tilePx = chunkPx / CHUNK_SIZE;
  const boardW = chunkPx * level.cols;
  const boardH = chunkPx * level.rows;
  const originX = Math.floor((canvasW - boardW) / 2);
  const originY = Math.floor(topReserve + (availH - boardH) / 2);

  return {
    originX,
    originY,
    chunkPx,
    tilePx,
    boardW,
    boardH,
    gapPx: Math.max(2, Math.floor(chunkPx * 0.025)),
  };
}

function hash2(a: number, b: number): number {
  let n = Math.imul(a, 374761393) + Math.imul(b, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState
): BoardLayout {
  const { level, board, phase, time, lockAnim } = state;
  const pal = THEME_PALETTES[level.theme];
  const layout = computeBoardLayout(width, height, level, phase);

  // Subtle screen shake transform
  let shakeX = 0;
  let shakeY = 0;
  if (state.screenShake > 0.05 && !state.reducedMotion) {
    shakeX = (Math.random() * 2 - 1) * state.screenShake;
    shakeY = (Math.random() * 2 - 1) * state.screenShake;
  }

  // 1. Outer drafting-table backdrop
  ctx.save();
  ctx.fillStyle = pal.outerBg;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural radial lighting centered on the puzzle box
  const bgGlow = ctx.createRadialGradient(
    layout.originX + layout.boardW / 2,
    layout.originY + layout.boardH / 2,
    Math.min(layout.boardW, layout.boardH) * 0.1,
    layout.originX + layout.boardW / 2,
    layout.originY + layout.boardH / 2,
    Math.max(width, height) * 0.72
  );
  bgGlow.addColorStop(0, 'rgba(255, 244, 220, 0.06)');
  bgGlow.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  ctx.fillStyle = bgGlow;
  ctx.fillRect(0, 0, width, height);

  // Drafted gridlines on outer mat
  const gridStep = 40;
  ctx.strokeStyle = pal.outerGrid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = (layout.originX % gridStep); gx < width; gx += gridStep) {
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, height);
  }
  for (let gy = (layout.originY % gridStep); gy < height; gy += gridStep) {
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(width, gy + 0.5);
  }
  ctx.stroke();

  // Gentle floating dust motes in outer space
  if (!state.reducedMotion) {
    for (let i = 0; i < 20; i++) {
      const mx = ((hash2(i, 1) * width + time * (6 + (i % 5) * 2)) % (width + 40)) - 20;
      const my = ((hash2(i, 2) * height - time * (4 + (i % 4) * 1.5)) % (height + 40) + height + 40) % (height + 40) - 20;
      const alpha = 0.08 + 0.07 * Math.sin(time * 1.1 + i * 2.1);
      ctx.fillStyle = `rgba(240, 226, 192, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(mx, my, 1.2 + (i % 2) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.translate(shakeX, shakeY);

  // 2. Machined puzzle-box outer frame & recessed sliding bed
  const framePad = Math.max(12, Math.round(layout.chunkPx * 0.09));
  const fx = layout.originX - framePad;
  const fy = layout.originY - framePad;
  const fw = layout.boardW + framePad * 2;
  const fh = layout.boardH + framePad * 2;

  // Ground shadow under the entire puzzle box
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  roundRect(ctx, fx + 4, fy + 10, fw, fh, 14);
  ctx.fill();

  // Frame shell
  ctx.fillStyle = pal.frameOuter;
  roundRect(ctx, fx, fy, fw, fh, 12);
  ctx.fill();

  // Brass rim trim
  ctx.strokeStyle = pal.brass;
  ctx.lineWidth = 2;
  roundRect(ctx, fx + 1, fy + 1, fw - 2, fh - 2, 11);
  ctx.stroke();

  // Inner rail lip
  ctx.fillStyle = pal.frameInner;
  roundRect(ctx, layout.originX - 4, layout.originY - 4, layout.boardW + 8, layout.boardH + 8, 6);
  ctx.fill();

  // Subtle brass sliding tracks in every cell bed (visible in empty slot!)
  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      const cx = layout.originX + c * layout.chunkPx;
      const cy = layout.originY + r * layout.chunkPx;
      drawEmptyBay(ctx, cx, cy, layout.chunkPx, pal, lockAnim, board[r * level.cols + c] === null, time);
    }
  }

  // Gap inset eases smoothly from planning gap -> tight locked fit
  const activeInset = (1 - lockAnim) * layout.gapPx + lockAnim * 1.0;

  // 3. Render every level chunk
  const emptyIdx = board.indexOf(null);
  const er = Math.floor(emptyIdx / level.cols);
  const ec = emptyIdx % level.cols;

  for (let i = 0; i < board.length; i++) {
    const chunkId = board[i];
    if (!chunkId) continue;

    const r = Math.floor(i / level.cols);
    const c = i % level.cols;
    const anim = state.chunkAnimPos[chunkId] ?? { x: c, y: r };

    let px = layout.originX + anim.x * layout.chunkPx;
    let py = layout.originY + anim.y * layout.chunkPx;

    if (state.dragInfo && state.dragInfo.idx === i) {
      px += state.dragInfo.dx;
      py += state.dragInfo.dy;
    }

    if (state.rattle && state.rattle.idx === i && state.rattle.amount > 0) {
      px += Math.sin(time * 75) * state.rattle.amount * 5;
    }

    const isAdjacent = Math.abs(r - er) + Math.abs(c - ec) === 1;
    const isHovered = phase === 'PLANNING' && state.hoverIdx === i && isAdjacent;
    const isHint = phase === 'PLANNING' && state.hintIdx === i;

  const turretById = new Map<string, TurretState>();
  for (const tu of state.turrets) turretById.set(tu.id, tu);

    drawChunk(
      ctx,
      level,
      chunkId,
      px + activeInset,
      py + activeInset,
      layout.chunkPx - activeInset * 2,
      pal,
      time,
      state.player,
      phase,
      isHovered,
      isAdjacent && phase === 'PLANNING',
      isHint,
      r - er,
      c - ec,
      turretById
    );
  }

  // 4. Seam continuity indicators in PLANNING mode
  if (phase === 'PLANNING' && lockAnim < 0.5) {
    const seams = findAlignedSeamPairs(board, level.cols, level.rows, level.chunks);
    const alphaScale = 1 - lockAnim * 2;
    ctx.save();
    for (const seam of seams) {
      const pulse = 0.55 + 0.35 * Math.sin(time * 3.5);
      ctx.strokeStyle = pal.seamGlow;
      ctx.globalAlpha = pulse * alphaScale;
      ctx.lineWidth = Math.max(2.5, layout.tilePx * 0.14);
      ctx.lineCap = 'round';
      ctx.setLineDash([layout.tilePx * 0.25, layout.tilePx * 0.2]);

      if (seam.dir === 'H') {
        const sx = layout.originX + seam.c2 * layout.chunkPx;
        const minSlot = Math.min(...seam.slots);
        const maxSlot = Math.max(...seam.slots);
        const sy1 = layout.originY + seam.r1 * layout.chunkPx + minSlot * layout.tilePx + 2;
        const sy2 = layout.originY + seam.r1 * layout.chunkPx + (maxSlot + 1) * layout.tilePx - 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy1);
        ctx.lineTo(sx, sy2);
        ctx.stroke();
      } else {
        const sy = layout.originY + seam.r2 * layout.chunkPx;
        const minSlot = Math.min(...seam.slots);
        const maxSlot = Math.max(...seam.slots);
        const sx1 = layout.originX + seam.c1 * layout.chunkPx + minSlot * layout.tilePx + 2;
        const sx2 = layout.originX + seam.c1 * layout.chunkPx + (maxSlot + 1) * layout.tilePx - 2;
        ctx.beginPath();
        ctx.moveTo(sx1, sy);
        ctx.lineTo(sx2, sy);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 5. Seal exposed doorways facing frame/empty bay & bolt corner clamps shut
  if (lockAnim > 0.02) {
    drawSealedDoorways(ctx, layout, level, board, pal, lockAnim);
    drawLockClamps(ctx, layout, level, board, pal, lockAnim);
  }

  // 5b. Active Pac-Man wrap-around portal indicators on matching outer borders
  drawWrappedPortals(ctx, layout, level, board, time, phase === 'PLAYING');

  // 6. Frame corner bolts (always anchored)
  drawFrameBolts(ctx, fx, fy, fw, fh, pal);

  // 6b. Sentinel telegraph sightlines while charging during PLAYING
  if (phase === 'PLAYING' && state.player.alive) {
    drawTurretSightlines(ctx, layout, state.turrets, state.player, time);
  }

  // 7. Player character & trailing scarf (drawn in world coordinates when playing/title/planning idle)
  if (state.player.alive) {
    // In PLANNING mode, draw player anchored at Spawn inside its chunk (moves with the chunk as you slide it!)
    if (phase === 'PLANNING' || phase === 'TITLE') {
      const spawnInfo = findAnimatedSpawn(level, board, state.chunkAnimPos, state.dragInfo, layout, activeInset);
      if (spawnInfo) {
        drawExplorer(
          ctx,
          spawnInfo.x,
          spawnInfo.y,
          spawnInfo.tilePx,
          pal,
          1,
          0,
          0,
          false,
          true,
          1,
          1,
          false,
          [],
          time,
          true
        );
      }
    } else {
      const px = layout.originX + state.player.x * layout.tilePx;
      const py = layout.originY + state.player.y * layout.tilePx;
      const screenScarf = state.scarf.map((n) => ({
        x: layout.originX + n.x * layout.tilePx,
        y: layout.originY + n.y * layout.tilePx,
      }));
      drawExplorer(
        ctx,
        px,
        py,
        layout.tilePx,
        pal,
        state.player.facing,
        state.player.vx,
        state.player.vy,
        state.player.onLadder,
        state.player.onGround,
        state.player.squashX,
        state.player.squashY,
        state.player.hasKey,
        screenScarf,
        time,
        false,
        state.player.runCycle
      );
    }
  }

  // 7b. Active enemy projectiles (ember-brass orbs with trails)
  if (state.projectiles.length > 0) {
    drawProjectiles(ctx, layout, state.projectiles, time);
  }

  // 8. Particles (sparks, landing dust, relic shimmer, confetti)
  for (const p of state.particles) {
    const t = 1 - p.life / p.maxLife;
    const alpha = Math.max(0, 1 - t * t);
    const sx = layout.originX + p.x * layout.tilePx;
    const sy = layout.originY + p.y * layout.tilePx;
    const sz = Math.max(1.5, p.size * layout.tilePx);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(sx, sy);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, sz * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(0, -sz * 0.65);
      ctx.lineTo(sz * 0.5, 0);
      ctx.lineTo(0, sz * 0.65);
      ctx.lineTo(-sz * 0.5, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
    }
    ctx.restore();
  }

  ctx.restore();
  return layout;
}

function findAnimatedSpawn(
  level: LevelDef,
  board: (string | null)[],
  chunkAnimPos: Record<string, { x: number; y: number }>,
  dragInfo: RenderState['dragInfo'],
  layout: BoardLayout,
  inset: number
): { x: number; y: number; tilePx: number } | null {
  for (let i = 0; i < board.length; i++) {
    const id = board[i];
    if (!id) continue;
    const ch = level.chunks[id];
    for (let r = 0; r < CHUNK_SIZE; r++) {
      for (let c = 0; c < CHUNK_SIZE; c++) {
        if (ch.rows[r][c] === 'S') {
          const gr = Math.floor(i / level.cols);
          const gc = i % level.cols;
          const anim = chunkAnimPos[id] ?? { x: gc, y: gr };
          let px = layout.originX + anim.x * layout.chunkPx + inset;
          let py = layout.originY + anim.y * layout.chunkPx + inset;
          if (dragInfo && dragInfo.idx === i) {
            px += dragInfo.dx;
            py += dragInfo.dy;
          }
          const innerChunk = layout.chunkPx - inset * 2;
          const tilePx = innerChunk / CHUNK_SIZE;
          return {
            x: px + (c + 0.5) * tilePx,
            y: py + (r + 1.0) * tilePx,
            tilePx,
          };
        }
      }
    }
  }
  return null;
}

function drawEmptyBay(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  pal: ThemePalette,
  lockAnim: number,
  isEmpty: boolean,
  time: number
) {
  ctx.save();
  ctx.fillStyle = isEmpty ? 'rgba(8, 12, 17, 0.72)' : 'rgba(12, 17, 24, 0.45)';
  ctx.fillRect(x + 1, y + 1, size - 2, size - 2);

  // Machined sliding rail grooves inside the empty bay
  ctx.strokeStyle = isEmpty
    ? `rgba(200, 160, 82, ${(0.16 + 0.05 * Math.sin(time * 2)).toFixed(3)})`
    : 'rgba(160, 175, 195, 0.06)';
  ctx.lineWidth = 2;
  const g1 = size * 0.25;
  const g2 = size * 0.75;
  ctx.beginPath();
  ctx.moveTo(x + g1, y + 6);
  ctx.lineTo(x + g1, y + size - 6);
  ctx.moveTo(x + g2, y + 6);
  ctx.lineTo(x + g2, y + size - 6);
  ctx.moveTo(x + 6, y + g1);
  ctx.lineTo(x + size - 6, y + g1);
  ctx.moveTo(x + 6, y + g2);
  ctx.lineTo(x + size - 6, y + g2);
  ctx.stroke();

  if (isEmpty) {
    // Subtle recessed inner bevel shadow
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);

    // Subtle brass crosshair medallion in empty bay when locked or planning
    ctx.strokeStyle = lockAnim > 0.5 ? 'rgba(180, 148, 86, 0.14)' : 'rgba(220, 180, 96, 0.28)';
    ctx.lineWidth = 1.5;
    const cx = x + size / 2;
    const cy = y + size / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.09, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawChunk(
  ctx: CanvasRenderingContext2D,
  level: LevelDef,
  chunkId: string,
  x: number,
  y: number,
  size: number,
  pal: ThemePalette,
  time: number,
  player: PlayerState,
  phase: GamePhase,
  isHovered: boolean,
  isMovable: boolean,
  isHint: boolean,
  drEmpty: number,
  dcEmpty: number,
  turretById: Map<string, TurretState>
) {
  const def = level.chunks[chunkId];
  const t = size / CHUNK_SIZE;

  ctx.save();

  // Chunk drop shadow during planning
  if (phase === 'PLANNING') {
    ctx.fillStyle = isHovered ? 'rgba(0,0,0,0.48)' : 'rgba(0,0,0,0.3)';
    roundRect(ctx, x + 2, y + (isHovered ? 5 : 3), size, size, 3);
    ctx.fill();
  }

  // Slight lift scale/offset on hover
  if (isHovered) {
    ctx.translate(0, -1.5);
  }

  // Clip inside chunk square
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.clip();

  // Chamber backdrop gradient (sunlit interior!)
  const skyGrad = ctx.createLinearGradient(x, y, x, y + size);
  skyGrad.addColorStop(0, pal.chamberTop);
  skyGrad.addColorStop(1, pal.chamberBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(x, y, size, size);

  // Decorative background architecture unique to chunk variant
  drawChamberBgDetail(ctx, x, y, size, def.variant ?? 0, level.theme, pal, time);

  // Render tiles
  const { rows } = def;
  for (let r = 0; r < CHUNK_SIZE; r++) {
    for (let c = 0; c < CHUNK_SIZE; c++) {
      const ch = rows[r][c];
      const tx = x + c * t;
      const ty = y + r * t;

      if (ch === '#') {
        const exposeTop = r === 0 || rows[r - 1][c] !== '#';
        const exposeBottom = r === CHUNK_SIZE - 1 || rows[r + 1][c] !== '#';
        drawStoneTile(ctx, tx, ty, t, r, c, exposeTop, exposeBottom, pal);
      } else if (ch === 'L') {
        drawLadderTile(ctx, tx, ty, t, pal);
      } else if (ch === '=') {
        drawPlatformTile(ctx, tx, ty, t, pal);
      } else if (ch === '^') {
        drawSpikeTile(ctx, tx, ty, t, pal);
      } else if (ch === 'B') {
        const bounce = player.springBounceTimers[`${chunkId}:${r}:${c}`] ?? 0;
        drawSpringTile(ctx, tx, ty, t, pal, bounce);
      } else if (ch === 'S') {
        drawStartBanner(ctx, tx, ty, t, pal, time);
      } else if (ch === 'E') {
        drawExitBeacon(ctx, tx, ty, t, pal, time);
      } else if (ch === 'C') {
        const key = `${chunkId}:${r}:${c}`;
        if (!player.collectedRelics.has(key)) {
          drawRelic(ctx, tx, ty, t, pal, time, r + c);
        }
      } else if (ch === 'K') {
        if (!player.hasKey) {
          drawKey(ctx, tx, ty, t, pal, time);
        }
      } else if (ch === 'D') {
        drawLockedGate(ctx, tx, ty, t, pal, player.gateOpenAnim);
      } else if (ch === 'T') {
        const tState = turretById.get(`${chunkId}:${r}:${c}`);
        drawTurretTile(ctx, tx, ty, t, pal, time, tState, phase);
      }
    }
  }

  // Carved stone frame around each chunk
  ctx.strokeStyle = isHint
    ? '#f0c154'
    : isHovered
      ? pal.brassLight
      : 'rgba(20, 26, 34, 0.52)';
  ctx.lineWidth = isHint ? 3 : isHovered ? 2.5 : 1.5;
  ctx.strokeRect(x + 0.75, y + 0.75, size - 1.5, size - 1.5);

  // Inner brass edge hairline for movable chunks during PLANNING
  if (isMovable) {
    ctx.strokeStyle = isHovered ? 'rgba(245, 214, 130, 0.65)' : 'rgba(208, 166, 82, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 3, y + 3, size - 6, size - 6);
  }

  // Hint breathing overlay
  if (isHint) {
    const pulse = 0.14 + 0.1 * Math.sin(time * 5.2);
    ctx.fillStyle = `rgba(240, 193, 84, ${pulse.toFixed(3)})`;
    ctx.fillRect(x, y, size, size);
  }

  ctx.restore();

  // Draw directional slide arrow on edge facing empty bay during PLANNING
  if (isMovable && (isHovered || isHint)) {
    const dirX = -dcEmpty; // chunk moves TOWARD empty bay
    const dirY = -drEmpty;
    const bounce = Math.sin(time * 6) * 2.5;
    const ax = x + size / 2 + dirX * (size * 0.36 + bounce);
    const ay = y + size / 2 + dirY * (size * 0.36 + bounce);

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(Math.atan2(dirY, dirX));
    ctx.fillStyle = isHint ? '#f5cb62' : pal.brassLight;
    ctx.strokeStyle = 'rgba(18, 22, 28, 0.85)';
    ctx.lineWidth = 2;
    const s = Math.max(8, size * 0.085);
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(-s * 0.6, -s * 0.75);
    ctx.lineTo(-s * 0.2, 0);
    ctx.lineTo(-s * 0.6, s * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawChamberBgDetail(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  variant: number,
  theme: LevelDef['theme'],
  pal: ThemePalette,
  time: number
) {
  ctx.save();
  ctx.fillStyle = pal.chamberBgDetail;
  ctx.strokeStyle = pal.chamberBgDetail;
  ctx.lineWidth = Math.max(1, size * 0.012);

  // Subtle background masonry block lines
  const step = size / 4;
  ctx.globalAlpha = 0.4;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x, y + i * step);
    ctx.lineTo(x + size, y + i * step);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  if (theme === 'limestone') {
    // Soft tall arched alcove in center
    ctx.beginPath();
    ctx.arc(x + size * 0.5, y + size * 0.44, size * 0.26, Math.PI, 0);
    ctx.lineTo(x + size * 0.76, y + size * 0.82);
    ctx.lineTo(x + size * 0.24, y + size * 0.82);
    ctx.closePath();
    ctx.fill();
  } else if (theme === 'botanical') {
    // Hanging glasshouse mullion ribs + gentle botanical leaf silhouettes
    ctx.beginPath();
    ctx.moveTo(x + size * 0.33, y);
    ctx.lineTo(x + size * 0.33, y + size);
    ctx.moveTo(x + size * 0.67, y);
    ctx.lineTo(x + size * 0.67, y + size);
    ctx.stroke();

    ctx.fillStyle = 'rgba(72, 128, 96, 0.14)';
    const sway = Math.sin(time * 0.9 + variant) * size * 0.012;
    ctx.beginPath();
    ctx.ellipse(x + size * 0.25 + sway, y + size * 0.3, size * 0.1, size * 0.035, 0.45, 0, Math.PI * 2);
    ctx.ellipse(x + size * 0.75 - sway, y + size * 0.38, size * 0.11, size * 0.035, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Slow-turning clockwork background ring
    const cx = x + size * 0.5;
    const cy = y + size * 0.48;
    const rad = size * 0.27;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((variant % 2 === 0 ? 1 : -1) * time * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.7, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rad * 0.7, Math.sin(a) * rad * 0.7);
      ctx.lineTo(Math.cos(a) * rad * 1.12, Math.sin(a) * rad * 1.12);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawStoneTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  r: number,
  c: number,
  exposeTop: boolean,
  exposeBottom: boolean,
  pal: ThemePalette
) {
  // Base carved stone block
  const v = hash2(r * 7 + c, c * 13 + r);
  ctx.fillStyle = v > 0.55 ? pal.stone : pal.stoneDark;
  ctx.fillRect(x, y, Math.ceil(t), Math.ceil(t));

  // Subtle recessed inner brick sheen
  ctx.fillStyle = pal.stone;
  ctx.fillRect(x + 1, y + 1, Math.max(1, t - 2), Math.max(1, t - 2));

  // Hairline masonry seam
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, t - 1, t - 1);

  // Subtle stone chip texture dot
  if (v > 0.7) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(x + t * 0.2, y + t * 0.35, t * 0.35, t * 0.14);
  } else if (v < 0.25) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(x + t * 0.45, y + t * 0.55, t * 0.3, t * 0.15);
  }

  // Exposed walkable top cap (moss / stone trim / brass trim)
  if (exposeTop) {
    const capH = Math.max(3, t * 0.24);
    ctx.fillStyle = pal.stoneCap;
    ctx.fillRect(x, y, Math.ceil(t), capH);
    ctx.fillStyle = pal.stoneCapHighlight;
    ctx.fillRect(x, y, Math.ceil(t), Math.max(1.5, capH * 0.42));
  }

  // Subtle underside shadow bevel on ceiling blocks
  if (exposeBottom) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(x, y + t - Math.max(2, t * 0.14), Math.ceil(t), Math.max(2, t * 0.14));
  }
}

function drawLadderTile(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, pal: ThemePalette) {
  const railW = Math.max(2, t * 0.14);
  const lx = x + t * 0.18;
  const rx = x + t * 0.82 - railW;

  // Back shadow
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(lx + 1, y, railW, t);
  ctx.fillRect(rx + 1, y, railW, t);

  // Wooden/brass side rails
  ctx.fillStyle = pal.ladderDark;
  ctx.fillRect(lx, y, railW, Math.ceil(t));
  ctx.fillRect(rx, y, railW, Math.ceil(t));

  // Inner highlight on rails
  ctx.fillStyle = pal.ladder;
  ctx.fillRect(lx + 1, y, Math.max(1, railW * 0.55), Math.ceil(t));
  ctx.fillRect(rx + 1, y, Math.max(1, railW * 0.55), Math.ceil(t));

  // Rungs
  const rungH = Math.max(2, t * 0.13);
  for (const ry of [0.22, 0.72]) {
    ctx.fillStyle = pal.ladderDark;
    ctx.fillRect(lx, y + t * ry + 1, rx - lx + railW, rungH);
    ctx.fillStyle = pal.ladder;
    ctx.fillRect(lx, y + t * ry, rx - lx + railW, rungH);
  }
}

function drawPlatformTile(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, pal: ThemePalette) {
  const h = Math.max(4, t * 0.28);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(x, y + h, Math.ceil(t), 2);
  ctx.fillStyle = pal.platform;
  ctx.fillRect(x, y, Math.ceil(t), h);
  ctx.fillStyle = pal.platformEdge;
  ctx.fillRect(x, y, Math.ceil(t), Math.max(1.5, h * 0.35));

  // Small brass rivets
  ctx.fillStyle = pal.brassDark;
  const ry = y + h * 0.65;
  ctx.beginPath();
  ctx.arc(x + t * 0.22, ry, Math.max(1, t * 0.055), 0, Math.PI * 2);
  ctx.arc(x + t * 0.78, ry, Math.max(1, t * 0.055), 0, Math.PI * 2);
  ctx.fill();
}

function drawSpikeTile(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, pal: ThemePalette) {
  const count = 2;
  const sw = t / count;
  const sh = t * 0.58;
  const baseY = y + t;

  // Iron base strip
  ctx.fillStyle = pal.stoneDark;
  ctx.fillRect(x, baseY - Math.max(2, t * 0.14), t, Math.max(2, t * 0.14));

  for (let i = 0; i < count; i++) {
    const sx = x + i * sw;
    const tipX = sx + sw * 0.5;
    const tipY = baseY - sh;

    // Dark side
    ctx.fillStyle = pal.spike;
    ctx.beginPath();
    ctx.moveTo(sx + sw * 0.08, baseY - t * 0.08);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(sx + sw * 0.92, baseY - t * 0.08);
    ctx.closePath();
    ctx.fill();

    // Metallic bevel highlight on left face
    ctx.fillStyle = pal.spikeHighlight;
    ctx.beginPath();
    ctx.moveTo(sx + sw * 0.1, baseY - t * 0.1);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(tipX, baseY - t * 0.1);
    ctx.closePath();
    ctx.fill();
  }
}

function drawSpringTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  pal: ThemePalette,
  bounce: number
) {
  const baseY = y + t;
  const ext = bounce > 0 ? Math.sin(bounce * Math.PI) * t * 0.34 : 0;
  const padY = baseY - t * 0.44 - ext;

  // Coil zigzag
  ctx.strokeStyle = pal.brassDark;
  ctx.lineWidth = Math.max(1.8, t * 0.1);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x + t * 0.28, baseY - t * 0.1);
  ctx.lineTo(x + t * 0.72, padY + (baseY - padY) * 0.65);
  ctx.lineTo(x + t * 0.28, padY + (baseY - padY) * 0.35);
  ctx.lineTo(x + t * 0.72, padY + t * 0.12);
  ctx.stroke();

  // Base plate
  ctx.fillStyle = pal.stoneDark;
  ctx.fillRect(x + t * 0.12, baseY - t * 0.12, t * 0.76, t * 0.12);

  // Brass bounce cap with warm accent stripe
  roundRect(ctx, x + t * 0.08, padY, t * 0.84, t * 0.2, 2);
  ctx.fillStyle = pal.brass;
  ctx.fill();
  ctx.fillStyle = pal.accent;
  ctx.fillRect(x + t * 0.16, padY + 1, t * 0.68, Math.max(2, t * 0.08));
}

function drawStartBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  pal: ThemePalette,
  time: number
) {
  const px = x + t * 0.5;
  const baseY = y + t;
  // Subtle pedestal pole
  ctx.fillStyle = pal.stoneDark;
  ctx.fillRect(px - t * 0.05, baseY - t * 0.92, t * 0.1, t * 0.92);
  // Waving pennant
  const wave = Math.sin(time * 3.4) * t * 0.06;
  ctx.fillStyle = '#4c8577';
  ctx.beginPath();
  ctx.moveTo(px + t * 0.05, baseY - t * 0.88);
  ctx.lineTo(px + t * 0.52, baseY - t * 0.73 + wave);
  ctx.lineTo(px + t * 0.05, baseY - t * 0.58);
  ctx.closePath();
  ctx.fill();
  // Brass finial
  ctx.fillStyle = pal.brassLight;
  ctx.beginPath();
  ctx.arc(px, baseY - t * 0.94, t * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

function drawExitBeacon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  pal: ThemePalette,
  time: number
) {
  const cx = x + t * 0.5;
  const baseY = y + t;
  const archW = t * 0.76;
  const archH = t * 0.96;

  // Radiant halo glow behind the portal
  const pulse = 0.88 + 0.12 * Math.sin(time * 3.2);
  const glow = ctx.createRadialGradient(cx, baseY - archH * 0.45, t * 0.08, cx, baseY - archH * 0.45, t * 0.95 * pulse);
  glow.addColorStop(0, 'rgba(248, 210, 114, 0.75)');
  glow.addColorStop(0.55, 'rgba(232, 162, 74, 0.25)');
  glow.addColorStop(1, 'rgba(232, 162, 74, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, baseY - archH * 0.45, t * 0.95 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Arched brass doorframe
  ctx.fillStyle = pal.brassDark;
  ctx.beginPath();
  ctx.arc(cx, baseY - archH + archW / 2, archW / 2 + 2, Math.PI, 0);
  ctx.lineTo(cx + archW / 2 + 2, baseY);
  ctx.lineTo(cx - archW / 2 - 2, baseY);
  ctx.closePath();
  ctx.fill();

  // Inner sunlit doorway gradient
  const doorGrad = ctx.createLinearGradient(cx, baseY - archH, cx, baseY);
  doorGrad.addColorStop(0, '#fff7dc');
  doorGrad.addColorStop(0.55, '#f2c361');
  doorGrad.addColorStop(1, '#cf7d36');
  ctx.fillStyle = doorGrad;
  ctx.beginPath();
  ctx.arc(cx, baseY - archH + archW / 2, archW / 2 - 1, Math.PI, 0);
  ctx.lineTo(cx + archW / 2 - 1, baseY);
  ctx.lineTo(cx - archW / 2 + 1, baseY);
  ctx.closePath();
  ctx.fill();

  // Subtle sun ring inside
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = Math.max(1.2, t * 0.06);
  ctx.beginPath();
  ctx.arc(cx, baseY - archH * 0.5, t * 0.16 * pulse, 0, Math.PI * 2);
  ctx.stroke();
}

function drawRelic(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  _pal: ThemePalette,
  time: number,
  seed: number
) {
  const cx = x + t * 0.5;
  const cy = y + t * 0.48 + Math.sin(time * 3.1 + seed) * t * 0.09;
  const r = t * 0.28;

  // Soft diamond halo
  ctx.save();
  const glow = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.9);
  glow.addColorStop(0, 'rgba(66, 186, 174, 0.42)');
  glow.addColorStop(1, 'rgba(66, 186, 174, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Faceted teal relic crystal
  ctx.translate(cx, cy);
  ctx.fillStyle = '#1f7a73';
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.1);
  ctx.lineTo(r * 0.78, 0);
  ctx.lineTo(0, r * 1.1);
  ctx.lineTo(-r * 0.78, 0);
  ctx.closePath();
  ctx.fill();

  // Bright left facet
  ctx.fillStyle = '#53cfc2';
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.1);
  ctx.lineTo(0, r * 1.1);
  ctx.lineTo(-r * 0.78, 0);
  ctx.closePath();
  ctx.fill();

  // Specular sparkle core
  ctx.fillStyle = '#dcfffb';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.55);
  ctx.lineTo(r * 0.28, -r * 0.08);
  ctx.lineTo(0, r * 0.18);
  ctx.lineTo(-r * 0.28, -r * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawKey(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  pal: ThemePalette,
  time: number
) {
  const cx = x + t * 0.5;
  const cy = y + t * 0.48 + Math.sin(time * 2.8) * t * 0.08;

  ctx.save();
  const glow = ctx.createRadialGradient(cx, cy, t * 0.06, cx, cy, t * 0.52);
  glow.addColorStop(0, 'rgba(244, 200, 88, 0.55)');
  glow.addColorStop(1, 'rgba(244, 200, 88, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, t * 0.52, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(cx, cy);
  ctx.rotate(-0.25 + Math.sin(time * 2.2) * 0.08);
  ctx.strokeStyle = pal.brassDark;
  ctx.lineWidth = Math.max(2, t * 0.12);
  ctx.beginPath();
  ctx.arc(-t * 0.14, 0, t * 0.16, 0, Math.PI * 2);
  ctx.moveTo(t * 0.02, 0);
  ctx.lineTo(t * 0.3, 0);
  ctx.moveTo(t * 0.16, 0);
  ctx.lineTo(t * 0.16, t * 0.14);
  ctx.moveTo(t * 0.28, 0);
  ctx.lineTo(t * 0.28, t * 0.16);
  ctx.stroke();

  ctx.strokeStyle = pal.brassLight;
  ctx.lineWidth = Math.max(1.2, t * 0.065);
  ctx.beginPath();
  ctx.arc(-t * 0.14, 0, t * 0.16, 0, Math.PI * 2);
  ctx.moveTo(t * 0.02, 0);
  ctx.lineTo(t * 0.3, 0);
  ctx.moveTo(t * 0.16, 0);
  ctx.lineTo(t * 0.16, t * 0.14);
  ctx.moveTo(t * 0.28, 0);
  ctx.lineTo(t * 0.28, t * 0.16);
  ctx.stroke();
  ctx.restore();
}

function drawLockedGate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  pal: ThemePalette,
  openAnim: number
) {
  if (openAnim >= 1) return;
  const alpha = 1 - openAnim;
  const slideOffset = openAnim * t * 0.6;

  ctx.save();
  ctx.globalAlpha = alpha;
  // Iron bars
  ctx.fillStyle = '#333b46';
  ctx.fillRect(x + t * 0.2, y - slideOffset, t * 0.6, t);
  ctx.fillStyle = '#536070';
  ctx.fillRect(x + t * 0.28, y - slideOffset, t * 0.12, t);
  ctx.fillRect(x + t * 0.6, y - slideOffset, t * 0.12, t);

  // Brass lock band
  ctx.fillStyle = pal.brass;
  ctx.fillRect(x + t * 0.15, y + t * 0.36 - slideOffset, t * 0.7, t * 0.28);
  ctx.fillStyle = '#262b33';
  ctx.beginPath();
  ctx.arc(x + t * 0.5, y + t * 0.5 - slideOffset, t * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTurretTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  pal: ThemePalette,
  time: number,
  state: TurretState | undefined,
  phase: GamePhase
) {
  const cx = x + t * 0.5;
  const baseY = y + t;
  const pivotY = y + t * 0.52;

  // Idle scanning during PLANNING/TITLE; active player tracking in PLAYING
  const aimAngle =
    phase === 'PLAYING' && state
      ? state.aimAngle
      : Math.PI + Math.sin(time * 1.45 + cx * 0.03) * 0.55;
  const charge = phase === 'PLAYING' && state ? state.charge : 0;
  const recoil = phase === 'PLAYING' && state ? state.recoil * t * 0.14 : 0;

  ctx.save();

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY - t * 0.02, t * 0.34, t * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();

  // Riveted iron pedestal base
  ctx.fillStyle = '#2d333c';
  ctx.beginPath();
  ctx.moveTo(cx - t * 0.34, baseY);
  ctx.lineTo(cx - t * 0.24, baseY - t * 0.32);
  ctx.lineTo(cx + t * 0.24, baseY - t * 0.32);
  ctx.lineTo(cx + t * 0.34, baseY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.brass;
  ctx.fillRect(cx - t * 0.28, baseY - t * 0.14, t * 0.56, Math.max(2, t * 0.07));

  // Rotating brass cannon barrel
  ctx.save();
  ctx.translate(cx, pivotY);
  ctx.rotate(aimAngle);
  const bx = -recoil;
  ctx.fillStyle = '#252a32';
  roundRect(ctx, bx, -t * 0.12, t * 0.48, t * 0.24, 2);
  ctx.fill();
  ctx.fillStyle = pal.brassDark;
  ctx.fillRect(bx + t * 0.06, -t * 0.08, t * 0.34, t * 0.16);
  // Muzzle collar
  ctx.fillStyle = charge > 0.05 ? '#f59f45' : pal.brassLight;
  ctx.fillRect(bx + t * 0.38, -t * 0.14, t * 0.11, t * 0.28);

  // Charging glow orb at barrel tip
  if (charge > 0.05) {
    const r = t * (0.08 + charge * 0.16);
    const glow = ctx.createRadialGradient(bx + t * 0.49, 0, 0, bx + t * 0.49, 0, r * 2.1);
    glow.addColorStop(0, `rgba(255, 240, 196, ${Math.min(1, charge * 1.1).toFixed(3)})`);
    glow.addColorStop(0.5, `rgba(232, 92, 54, ${(charge * 0.78).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(232, 92, 54, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bx + t * 0.49, 0, r * 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Domed bronze turret head
  ctx.fillStyle = '#333a45';
  ctx.beginPath();
  ctx.arc(cx, pivotY, t * 0.27, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = pal.brass;
  ctx.lineWidth = Math.max(1.4, t * 0.065);
  ctx.beginPath();
  ctx.arc(cx, pivotY, t * 0.25, 0, Math.PI * 2);
  ctx.stroke();

  // Glowing targeting eye lens
  const eyePulse = charge > 0.05 ? 0.75 + 0.25 * Math.sin(time * 28) : 0.65 + 0.2 * Math.sin(time * 3);
  const eyeColor =
    charge > 0.05
      ? `rgba(255, 102, 64, ${eyePulse.toFixed(3)})`
      : state?.hasSight
        ? 'rgba(242, 166, 72, 0.95)'
        : 'rgba(218, 128, 72, 0.75)';
  ctx.fillStyle = eyeColor;
  ctx.beginPath();
  ctx.arc(cx + Math.cos(aimAngle) * t * 0.1, pivotY + Math.sin(aimAngle) * t * 0.1, t * 0.095, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fff5dc';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(aimAngle) * t * 0.11, pivotY + Math.sin(aimAngle) * t * 0.11, t * 0.04, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawTurretSightlines(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  turrets: TurretState[],
  player: PlayerState,
  time: number
) {
  const px = layout.originX + player.x * layout.tilePx;
  const py = layout.originY + (player.y - PLAYER_HEIGHT * 0.5) * layout.tilePx;

  ctx.save();
  for (const tu of turrets) {
    if (!tu.hasSight || tu.charge <= 0.06) continue;
    const tx = layout.originX + tu.x * layout.tilePx;
    const ty = layout.originY + tu.y * layout.tilePx;
    const alpha = 0.18 + tu.charge * 0.58;
    const flicker = tu.charge > 0.72 ? 0.65 + 0.35 * Math.sin(time * 40) : 1;

    ctx.strokeStyle = `rgba(232, 92, 54, ${(alpha * flicker).toFixed(3)})`;
    ctx.lineWidth = 1 + tu.charge * 1.4;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(px, py);
    ctx.stroke();
  }
  ctx.restore();
}

function drawProjectiles(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  projectiles: Projectile[],
  time: number
) {
  const t = layout.tilePx;
  ctx.save();
  for (const b of projectiles) {
    // Tapered glowing trail
    if (b.trail.length >= 2) {
      ctx.lineCap = 'round';
      for (let i = 0; i < b.trail.length - 1; i++) {
        const a = b.trail[i];
        const c = b.trail[i + 1];
        const ratio = (i + 1) / b.trail.length;
        ctx.strokeStyle = `rgba(238, 114, 58, ${(ratio * 0.62).toFixed(3)})`;
        ctx.lineWidth = Math.max(2, t * 0.24 * ratio);
        ctx.beginPath();
        ctx.moveTo(layout.originX + a.x * t, layout.originY + a.y * t);
        ctx.lineTo(layout.originX + c.x * t, layout.originY + c.y * t);
        ctx.stroke();
      }
    }

    const sx = layout.originX + b.x * t;
    const sy = layout.originY + b.y * t;
    const r = Math.max(3.5, t * 0.19);
    const pulse = 1 + 0.12 * Math.sin(time * 24);

    // Outer ember halo
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 2.4 * pulse);
    glow.addColorStop(0, 'rgba(255, 224, 152, 0.85)');
    glow.addColorStop(0.45, 'rgba(226, 82, 48, 0.65)');
    glow.addColorStop(1, 'rgba(226, 82, 48, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 2.4 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Crisp rimmed orb core
    ctx.fillStyle = '#cf3f28';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.56, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWrappedPortals(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  level: LevelDef,
  board: (string | null)[],
  time: number,
  active: boolean
) {
  const wraps = findWrappedEdgePairs(board, level.cols, level.rows, level.chunks);
  if (wraps.length === 0) return;

  const t = layout.tilePx;
  const pulse = 0.62 + 0.28 * Math.sin(time * 4.2);
  const edgeAlpha = active ? pulse : pulse * 0.72;
  const bandW = Math.max(3.5, t * 0.22);

  ctx.save();
  for (const w of wraps) {
    const minSlot = Math.min(...w.slots);
    const maxSlot = Math.max(...w.slots);
    const spanPx = (maxSlot - minSlot + 1) * t;

    if (w.dir === 'H') {
      const topY = layout.originY + w.index * layout.chunkPx + minSlot * t;
      const midY = topY + spanPx / 2;
      const leftX = layout.originX;
      const rightX = layout.originX + layout.boardW;

      // Soft cyan-teal portal glow bands on both left and right outer borders
      const lg = ctx.createLinearGradient(leftX, midY, leftX + bandW * 2.6, midY);
      lg.addColorStop(0, `rgba(72, 212, 198, ${edgeAlpha.toFixed(3)})`);
      lg.addColorStop(1, 'rgba(72, 212, 198, 0)');
      ctx.fillStyle = lg;
      ctx.fillRect(leftX, topY, bandW * 2.6, spanPx);

      const rg = ctx.createLinearGradient(rightX, midY, rightX - bandW * 2.6, midY);
      rg.addColorStop(0, `rgba(72, 212, 198, ${edgeAlpha.toFixed(3)})`);
      rg.addColorStop(1, 'rgba(72, 212, 198, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(rightX - bandW * 2.6, topY, bandW * 2.6, spanPx);

      // Outward chevron markers indicating wrap loop
      ctx.strokeStyle = `rgba(210, 255, 248, ${(edgeAlpha * 0.95).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.8, t * 0.11);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const bob = Math.sin(time * 5.2) * 2.2;
      const cs = Math.max(4, t * 0.24);
      // Left edge outward chevron (<)
      ctx.beginPath();
      ctx.moveTo(leftX - 3 - bob + cs * 0.6, midY - cs);
      ctx.lineTo(leftX - 3 - bob - cs * 0.4, midY);
      ctx.lineTo(leftX - 3 - bob + cs * 0.6, midY + cs);
      ctx.stroke();
      // Right edge outward chevron (>)
      ctx.beginPath();
      ctx.moveTo(rightX + 3 + bob - cs * 0.6, midY - cs);
      ctx.lineTo(rightX + 3 + bob + cs * 0.4, midY);
      ctx.lineTo(rightX + 3 + bob - cs * 0.6, midY + cs);
      ctx.stroke();
    } else {
      const leftX = layout.originX + w.index * layout.chunkPx + minSlot * t;
      const midX = leftX + spanPx / 2;
      const topY = layout.originY;
      const botY = layout.originY + layout.boardH;

      const tg = ctx.createLinearGradient(midX, topY, midX, topY + bandW * 2.6);
      tg.addColorStop(0, `rgba(72, 212, 198, ${edgeAlpha.toFixed(3)})`);
      tg.addColorStop(1, 'rgba(72, 212, 198, 0)');
      ctx.fillStyle = tg;
      ctx.fillRect(leftX, topY, spanPx, bandW * 2.6);

      const bg = ctx.createLinearGradient(midX, botY, midX, botY - bandW * 2.6);
      bg.addColorStop(0, `rgba(72, 212, 198, ${edgeAlpha.toFixed(3)})`);
      bg.addColorStop(1, 'rgba(72, 212, 198, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(leftX, botY - bandW * 2.6, spanPx, bandW * 2.6);

      ctx.strokeStyle = `rgba(210, 255, 248, ${(edgeAlpha * 0.95).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.8, t * 0.11);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const bob = Math.sin(time * 5.2) * 2.2;
      const cs = Math.max(4, t * 0.24);
      // Top edge outward chevron (^)
      ctx.beginPath();
      ctx.moveTo(midX - cs, topY - 3 - bob + cs * 0.6);
      ctx.lineTo(midX, topY - 3 - bob - cs * 0.4);
      ctx.lineTo(midX + cs, topY - 3 - bob + cs * 0.6);
      ctx.stroke();
      // Bottom edge outward chevron (v)
      ctx.beginPath();
      ctx.moveTo(midX - cs, botY + 3 + bob - cs * 0.6);
      ctx.lineTo(midX, botY + 3 + bob + cs * 0.4);
      ctx.lineTo(midX + cs, botY + 3 + bob - cs * 0.6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSealedDoorways(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  level: LevelDef,
  board: (string | null)[],
  pal: ThemePalette,
  lockAnim: number
) {
  const t = Math.min(1, lockAnim);
  const thick = Math.max(3, layout.tilePx * 0.19);
  ctx.save();
  ctx.globalAlpha = Math.min(1, t * 1.25);

  const isSealedEdge = (r: number, c: number, lr: number, lc: number, dir: 'T' | 'B' | 'L' | 'R'): boolean => {
    const id = board[r * level.cols + c];
    if (!id) return false;
    const ch = level.chunks[id].rows[lr][lc];
    if (ch === '#' || ch === 'D') return false;

    let nr = r;
    let nc = c;
    let nlr = lr;
    let nlc = lc;
    if (dir === 'T') {
      nr = (nr - 1 + level.rows) % level.rows;
      nlr = CHUNK_SIZE - 1;
    } else if (dir === 'B') {
      nr = (nr + 1) % level.rows;
      nlr = 0;
    } else if (dir === 'L') {
      nc = (nc - 1 + level.cols) % level.cols;
      nlc = CHUNK_SIZE - 1;
    } else {
      nc = (nc + 1) % level.cols;
      nlc = 0;
    }
    const nid = board[nr * level.cols + nc];
    if (!nid) return true;
    return level.chunks[nid].rows[nlr][nlc] === '#';
  };

  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      if (!board[r * level.cols + c]) continue;
      const cx = layout.originX + c * layout.chunkPx;
      const cy = layout.originY + r * layout.chunkPx;

      for (let i = 0; i < CHUNK_SIZE; i++) {
        // Top exposed edge
        if (isSealedEdge(r, c, 0, i, 'T')) {
          const sx = cx + i * layout.tilePx;
          ctx.fillStyle = pal.brassDark;
          ctx.fillRect(sx, cy, Math.ceil(layout.tilePx), thick);
          ctx.fillStyle = pal.brass;
          ctx.fillRect(sx + 1, cy + 1, Math.max(1, layout.tilePx - 2), Math.max(1, thick - 2));
        }
        // Bottom exposed edge
        if (isSealedEdge(r, c, CHUNK_SIZE - 1, i, 'B')) {
          const sx = cx + i * layout.tilePx;
          const sy = cy + layout.chunkPx - thick;
          ctx.fillStyle = pal.brassDark;
          ctx.fillRect(sx, sy, Math.ceil(layout.tilePx), thick);
          ctx.fillStyle = pal.brass;
          ctx.fillRect(sx + 1, sy + 1, Math.max(1, layout.tilePx - 2), Math.max(1, thick - 2));
        }
        // Left exposed edge
        if (isSealedEdge(r, c, i, 0, 'L')) {
          const sy = cy + i * layout.tilePx;
          ctx.fillStyle = pal.brassDark;
          ctx.fillRect(cx, sy, thick, Math.ceil(layout.tilePx));
          ctx.fillStyle = pal.brass;
          ctx.fillRect(cx + 1, sy + 1, Math.max(1, thick - 2), Math.max(1, layout.tilePx - 2));
        }
        // Right exposed edge
        if (isSealedEdge(r, c, i, CHUNK_SIZE - 1, 'R')) {
          const sx = cx + layout.chunkPx - thick;
          const sy = cy + i * layout.tilePx;
          ctx.fillStyle = pal.brassDark;
          ctx.fillRect(sx, sy, thick, Math.ceil(layout.tilePx));
          ctx.fillStyle = pal.brass;
          ctx.fillRect(sx + 1, sy + 1, Math.max(1, thick - 2), Math.max(1, layout.tilePx - 2));
        }
      }
    }
  }
  ctx.restore();
}

function drawLockClamps(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  level: LevelDef,
  board: (string | null)[],
  pal: ThemePalette,
  lockAnim: number
) {
  // Ease out back feel
  const t = Math.min(1, lockAnim);
  const clampSize = Math.max(6, layout.chunkPx * 0.068);
  const slideOut = (1 - t) * clampSize * 1.4;

  ctx.save();
  ctx.globalAlpha = Math.min(1, t * 1.4);

  // Draw machined brass brackets at internal grid intersections bordering active chunks
  for (let r = 0; r <= level.rows; r++) {
    for (let c = 0; c <= level.cols; c++) {
      // Only draw interior corners (and skip corners touching only empty void)
      const adj = [
        r > 0 && c > 0 && board[(r - 1) * level.cols + (c - 1)] !== null,
        r > 0 && c < level.cols && board[(r - 1) * level.cols + c] !== null,
        r < level.rows && c > 0 && board[r * level.cols + (c - 1)] !== null,
        r < level.rows && c < level.cols && board[r * level.cols + c] !== null,
      ];
      if (!adj.some(Boolean)) continue;

      const ix = layout.originX + c * layout.chunkPx;
      const iy = layout.originY + r * layout.chunkPx;

      // Subtle diamond brass lock bolt at corner
      const s = clampSize * 0.55 - slideOut * 0.2;
      if (s <= 1) continue;

      ctx.fillStyle = pal.brassDark;
      ctx.beginPath();
      ctx.moveTo(ix, iy - s - 1);
      ctx.lineTo(ix + s + 1, iy);
      ctx.lineTo(ix, iy + s + 1);
      ctx.lineTo(ix - s - 1, iy);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.brassLight;
      ctx.beginPath();
      ctx.moveTo(ix, iy - s * 0.7);
      ctx.lineTo(ix + s * 0.7, iy);
      ctx.lineTo(ix, iy + s * 0.7);
      ctx.lineTo(ix - s * 0.7, iy);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#212730';
      ctx.beginPath();
      ctx.arc(ix, iy, Math.max(1.2, s * 0.24), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawFrameBolts(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pal: ThemePalette
) {
  const offset = 9;
  const pts = [
    [x + offset, y + offset],
    [x + w - offset, y + offset],
    [x + offset, y + h - offset],
    [x + w - offset, y + h - offset],
  ];
  for (const [bx, by] of pts) {
    ctx.fillStyle = pal.brassDark;
    ctx.beginPath();
    ctx.arc(bx, by, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.brassLight;
    ctx.beginPath();
    ctx.arc(bx - 0.8, by - 0.8, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawExplorer(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  t: number,
  pal: ThemePalette,
  facing: 1 | -1,
  vx: number,
  _vy: number,
  onLadder: boolean,
  onGround: boolean,
  squashX: number,
  squashY: number,
  hasKey: boolean,
  screenScarf: ScarfNode[],
  time: number,
  idlePreview: boolean,
  runCycle = 0
) {
  const h = t * PLAYER_HEIGHT;

  // Dynamic trailing scarf behind the character
  if (!idlePreview && screenScarf.length >= 2) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < screenScarf.length - 1; i++) {
      const a = screenScarf[i];
      const b = screenScarf[i + 1];
      const ratio = 1 - i / screenScarf.length;
      ctx.strokeStyle = i % 2 === 0 ? pal.scarf : pal.scarfDark;
      ctx.lineWidth = Math.max(1.8, t * 0.21 * ratio);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  } else if (idlePreview) {
    // Gentle breeze scarf when standing at spawn in PLANNING mode
    const wave1 = Math.sin(time * 3.1) * t * 0.08;
    const wave2 = Math.sin(time * 3.1 - 1.1) * t * 0.12;
    ctx.save();
    ctx.strokeStyle = pal.scarf;
    ctx.lineWidth = Math.max(2, t * 0.18);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px - facing * t * 0.08, py - h * 0.56);
    ctx.quadraticCurveTo(
      px - facing * t * 0.32,
      py - h * 0.52 + wave1,
      px - facing * t * 0.54,
      py - h * 0.42 + wave2
    );
    ctx.stroke();
    ctx.restore();
  }

  // Soft grounded contact shadow
  if (onGround) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.ellipse(px, py, t * 0.28 * squashX, t * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle brass halo ring if carrying key
  if (hasKey) {
    ctx.save();
    ctx.strokeStyle = `rgba(244, 200, 88, ${(0.55 + 0.25 * Math.sin(time * 5)).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.5, t * 0.06);
    ctx.beginPath();
    ctx.arc(px, py - h * 0.52, t * 0.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(px, py);
  const breathe = onGround && Math.abs(vx) < 0.4 ? Math.sin(time * 3.8) * 0.025 : 0;
  ctx.scale(squashX - breathe * 0.4, squashY + breathe);

  // Legs (animated stride)
  const stride = onLadder
    ? Math.sin(runCycle * 2.1) * t * 0.12
    : onGround && Math.abs(vx) > 0.6
      ? Math.sin(runCycle * 2.4) * t * 0.14
      : 0;

  ctx.fillStyle = '#181e26';
  ctx.fillRect(-t * 0.17 + stride, -t * 0.2, t * 0.12, t * 0.2);
  ctx.fillRect(t * 0.05 - stride, -t * 0.2, t * 0.12, t * 0.2);

  // Cloak body
  ctx.fillStyle = '#212a36';
  ctx.beginPath();
  ctx.moveTo(-t * 0.28, -t * 0.14);
  ctx.lineTo(-t * 0.2, -h * 0.62);
  ctx.lineTo(t * 0.2, -h * 0.62);
  ctx.lineTo(t * 0.28, -t * 0.14);
  ctx.closePath();
  ctx.fill();

  // Warm scarf collar band
  ctx.fillStyle = pal.scarf;
  roundRect(ctx, -t * 0.23, -h * 0.64, t * 0.46, t * 0.15, t * 0.06);
  ctx.fill();

  // Head
  ctx.fillStyle = '#232c38';
  ctx.beginPath();
  ctx.arc(0, -h * 0.78, t * 0.24, 0, Math.PI * 2);
  ctx.fill();

  // Subtle rim light on hood
  ctx.fillStyle = 'rgba(255, 248, 228, 0.18)';
  ctx.beginPath();
  ctx.arc(-facing * t * 0.04, -h * 0.85, t * 0.14, Math.PI, 0);
  ctx.fill();

  // Expressive luminous eyes looking in facing direction
  const eyeOffX = facing * t * 0.09;
  const eyeY = -h * 0.78;
  ctx.fillStyle = '#faf3e0';
  ctx.beginPath();
  ctx.arc(eyeOffX - t * 0.055, eyeY, Math.max(1.3, t * 0.046), 0, Math.PI * 2);
  ctx.arc(eyeOffX + t * 0.055, eyeY, Math.max(1.3, t * 0.046), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
