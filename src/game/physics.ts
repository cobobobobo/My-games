import {
  CHUNK_SIZE,
  type InputState,
  type LevelDef,
  type PhysicsCallbacks,
  type PlayerState,
  type Projectile,
  type TileChar,
  type TurretState,
} from './types';

// Physics constants (in tile units, where each chunk is 8x8 tiles)
export const PLAYER_HALF_W = 0.29;
export const PLAYER_HEIGHT = 0.84;

const GRAVITY = 34;
const MAX_FALL_SPEED = 24;
const MOVE_SPEED = 7.6;
const GROUND_ACCEL = 62;
const GROUND_DECEL = 58;
const AIR_ACCEL = 42;
const AIR_DECEL = 22;
const JUMP_VELOCITY = -13.6;
const JUMP_CUT_MULT = 0.48;
const COYOTE_TIME = 0.115;
const JUMP_BUFFER_TIME = 0.12;
const LADDER_SPEED = 5.4;
const SPRING_VELOCITY = -25.2;
const RESPAWN_DELAY = 0.52;

/** Lookup tile char in world tile coordinates (wx, wy). Empty bay returns '#' boundary wall. */
export function getTileAt(
  board: (string | null)[],
  level: LevelDef,
  tx: number,
  ty: number
): { char: TileChar; chunkId: string | null; lr: number; lc: number } {
  const worldCols = level.cols * CHUNK_SIZE;
  const worldRows = level.rows * CHUNK_SIZE;

  if (tx < 0 || tx >= worldCols || ty < 0 || ty >= worldRows) {
    return { char: '#', chunkId: null, lr: -1, lc: -1 };
  }

  const cr = Math.floor(ty / CHUNK_SIZE);
  const cc = Math.floor(tx / CHUNK_SIZE);
  const chunkId = board[cr * level.cols + cc];
  if (!chunkId) {
    // Empty sliding bay is sealed so the player can never fall into the void!
    return { char: '#', chunkId: null, lr: -1, lc: -1 };
  }

  const lr = ty - cr * CHUNK_SIZE;
  const lc = tx - cc * CHUNK_SIZE;
  const ch = level.chunks[chunkId];
  return {
    char: ch.rows[lr][lc] as TileChar,
    chunkId,
    lr,
    lc,
  };
}

/**
 * Collision lookup with Pac-Man style wrap-around!
 * Crossing past an outer border succeeds ONLY when both the exit outer tile
 * and the matching opposite-side entry tile are open (not '#' / locked 'D').
 */
function getCollisionTile(
  board: (string | null)[],
  level: LevelDef,
  tx: number,
  ty: number,
  hasKey: boolean
): { char: TileChar; chunkId: string | null; lr: number; lc: number } {
  const worldCols = level.cols * CHUNK_SIZE;
  const worldRows = level.rows * CHUNK_SIZE;

  // Horizontal wrap across left <-> right
  if (tx < 0 && ty >= 0 && ty < worldRows) {
    const exitT = getTileAt(board, level, 0, ty);
    const entryT = getTileAt(board, level, worldCols - 1, ty);
    if (!isSolidChar(exitT.char, hasKey) && !isSolidChar(entryT.char, hasKey)) {
      return entryT;
    }
    return { char: '#', chunkId: null, lr: -1, lc: -1 };
  }
  if (tx >= worldCols && ty >= 0 && ty < worldRows) {
    const exitT = getTileAt(board, level, worldCols - 1, ty);
    const entryT = getTileAt(board, level, 0, ty);
    if (!isSolidChar(exitT.char, hasKey) && !isSolidChar(entryT.char, hasKey)) {
      return entryT;
    }
    return { char: '#', chunkId: null, lr: -1, lc: -1 };
  }

  // Vertical wrap across top <-> bottom
  if (ty < 0 && tx >= 0 && tx < worldCols) {
    const exitT = getTileAt(board, level, tx, 0);
    const entryT = getTileAt(board, level, tx, worldRows - 1);
    if (!isSolidChar(exitT.char, hasKey) && !isSolidChar(entryT.char, hasKey)) {
      return entryT;
    }
    return { char: '#', chunkId: null, lr: -1, lc: -1 };
  }
  if (ty >= worldRows && tx >= 0 && tx < worldCols) {
    const exitT = getTileAt(board, level, tx, worldRows - 1);
    const entryT = getTileAt(board, level, tx, 0);
    if (!isSolidChar(exitT.char, hasKey) && !isSolidChar(entryT.char, hasKey)) {
      return entryT;
    }
    return { char: '#', chunkId: null, lr: -1, lc: -1 };
  }

  return getTileAt(board, level, tx, ty);
}

export function findSpawnPosition(
  board: (string | null)[],
  level: LevelDef
): { x: number; y: number } {
  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      const id = board[r * level.cols + c];
      if (!id) continue;
      const ch = level.chunks[id];
      for (let lr = 0; lr < CHUNK_SIZE; lr++) {
        for (let lc = 0; lc < CHUNK_SIZE; lc++) {
          if (ch.rows[lr][lc] === 'S') {
            return {
              x: c * CHUNK_SIZE + lc + 0.5,
              y: r * CHUNK_SIZE + lr + 1.0,
            };
          }
        }
      }
    }
  }
  return { x: 2.5, y: 6.0 };
}

export function createInitialPlayer(board: (string | null)[], level: LevelDef): PlayerState {
  const spawn = findSpawnPosition(board, level);
  return {
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    onLadder: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    dropThroughTimer: 0,
    hasKey: false,
    collectedRelics: new Set<string>(),
    alive: true,
    respawnTimer: 0,
    squashX: 1,
    squashY: 1,
    runCycle: 0,
    stepTimer: 0,
    springBounceTimers: {},
    gateOpenAnim: 0,
  };
}

function isSolidChar(char: TileChar, hasKey: boolean): boolean {
  if (char === '#') return true;
  if (char === 'D' && !hasKey) return true;
  return false;
}

function approach(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

/**
 * Check whether the player bounding box overlaps a ladder tile.
 */
function overlapsLadder(
  board: (string | null)[],
  level: LevelDef,
  px: number,
  py: number
): boolean {
  const left = Math.floor(px - PLAYER_HALF_W + 0.08);
  const right = Math.floor(px + PLAYER_HALF_W - 0.08);
  const top = Math.floor(py - PLAYER_HEIGHT + 0.12);
  const bottom = Math.floor(py - 0.05);
  for (let ty = top; ty <= bottom; ty++) {
    for (let tx = left; tx <= right; tx++) {
      if (getTileAt(board, level, tx, ty).char === 'L') return true;
    }
  }
  return false;
}

function isLadderBelowFeet(
  board: (string | null)[],
  level: LevelDef,
  px: number,
  py: number
): boolean {
  const left = Math.floor(px - PLAYER_HALF_W + 0.08);
  const right = Math.floor(px + PLAYER_HALF_W - 0.08);
  const footTile = Math.floor(py + 0.05);
  for (let tx = left; tx <= right; tx++) {
    if (getTileAt(board, level, tx, footTile).char === 'L') return true;
  }
  return false;
}

/**
 * Advance player physics by fixed delta `dt`.
 * Returns true if the player reached the Exit beacon.
 */
export function stepPlayer(
  player: PlayerState,
  board: (string | null)[],
  level: LevelDef,
  input: InputState,
  dt: number,
  cb: PhysicsCallbacks
): boolean {
  // Decay spring bounce animation timers
  for (const key of Object.keys(player.springBounceTimers)) {
    player.springBounceTimers[key] = Math.max(0, player.springBounceTimers[key] - dt * 3.8);
    if (player.springBounceTimers[key] <= 0) {
      delete player.springBounceTimers[key];
    }
  }

  // Animate gate dissolve once key is held
  if (player.hasKey && player.gateOpenAnim < 1) {
    player.gateOpenAnim = Math.min(1, player.gateOpenAnim + dt * 4.5);
  }

  // Ease squash & stretch back toward (1, 1)
  player.squashX = approach(player.squashX, 1, dt * 6.5);
  player.squashY = approach(player.squashY, 1, dt * 6.5);

  if (!player.alive) {
    player.respawnTimer -= dt;
    if (player.respawnTimer <= 0) {
      const spawn = findSpawnPosition(board, level);
      player.x = spawn.x;
      player.y = spawn.y;
      player.vx = 0;
      player.vy = 0;
      player.onGround = false;
      player.onLadder = false;
      player.alive = true;
      player.squashX = 0.72;
      player.squashY = 1.28;
      // Keep collected relics and key? Resetting key/relics on death feels cleaner
      // only if player dies before exit — actually keeping them feels generous and fun!
      cb.onRespawn();
    }
    return false;
  }

  // Timers
  if (player.coyoteTimer > 0) player.coyoteTimer -= dt;
  if (player.jumpBufferTimer > 0) player.jumpBufferTimer -= dt;
  if (player.dropThroughTimer > 0) player.dropThroughTimer -= dt;
  if (input.jumpJustPressed) {
    player.jumpBufferTimer = JUMP_BUFFER_TIME;
  }

  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (moveDir !== 0) {
    player.facing = moveDir as 1 | -1;
  }

  // Ladder detection
  const touchingLadder = overlapsLadder(board, level, player.x, player.y);
  const ladderBelow = isLadderBelowFeet(board, level, player.x, player.y);

  if (touchingLadder && (input.up || input.down)) {
    player.onLadder = true;
  } else if (!touchingLadder && ladderBelow && input.down) {
    player.onLadder = true;
    player.dropThroughTimer = 0.16;
  } else if (!touchingLadder) {
    player.onLadder = false;
  }

  // Horizontal velocity
  if (player.onLadder) {
    player.vx = approach(player.vx, moveDir * MOVE_SPEED * 0.72, GROUND_ACCEL * dt);
    const climbDir = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    player.vy = climbDir * LADDER_SPEED;
    player.coyoteTimer = COYOTE_TIME;

    if (player.jumpBufferTimer > 0 && !input.down) {
      player.onLadder = false;
      player.vy = JUMP_VELOCITY * 0.96;
      player.jumpBufferTimer = 0;
      player.coyoteTimer = 0;
      player.squashX = 0.8;
      player.squashY = 1.24;
      cb.onJump();
    }
  } else {
    const targetVx = moveDir * MOVE_SPEED;
    const accel = player.onGround
      ? moveDir !== 0
        ? GROUND_ACCEL
        : GROUND_DECEL
      : moveDir !== 0
        ? AIR_ACCEL
        : AIR_DECEL;
    player.vx = approach(player.vx, targetVx, accel * dt);

    // Drop through one-way platforms when holding Down + Jump or tapping Down
    if (input.down && player.onGround) {
      const footY = Math.floor(player.y + 0.06);
      const tL = getTileAt(board, level, Math.floor(player.x - PLAYER_HALF_W + 0.06), footY).char;
      const tR = getTileAt(board, level, Math.floor(player.x + PLAYER_HALF_W - 0.06), footY).char;
      if (tL === '=' || tR === '=' || tL === 'L' || tR === 'L') {
        player.dropThroughTimer = 0.18;
        player.onGround = false;
        player.y += 0.06;
      }
    }

    // Coyote-time + jump buffer jump
    if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
      player.vy = JUMP_VELOCITY;
      player.onGround = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.squashX = 0.78;
      player.squashY = 1.26;
      cb.onJump();
    }

    // Variable jump height cut when player releases jump early
    if (!input.jumpHeld && player.vy < -4.2 && player.vy > JUMP_VELOCITY - 0.5) {
      player.vy *= Math.pow(JUMP_CUT_MULT, dt * 16);
    }

    // Subtle apex hang-time softening
    const gravMult = Math.abs(player.vy) < 1.9 && !player.onGround ? 0.82 : 1.0;
    player.vy = Math.min(MAX_FALL_SPEED, player.vy + GRAVITY * gravMult * dt);
  }

  // --- Horizontal movement & solid collision ---
  player.x += player.vx * dt;
  const topY = player.y - PLAYER_HEIGHT + 0.05;
  const botY = player.y - 0.05;

  const worldCols = level.cols * CHUNK_SIZE;
  const worldRows = level.rows * CHUNK_SIZE;

  if (player.vx > 0) {
    const rightTile = Math.floor(player.x + PLAYER_HALF_W);
    for (let ty = Math.floor(topY); ty <= Math.floor(botY); ty++) {
      if (isSolidChar(getCollisionTile(board, level, rightTile, ty, player.hasKey).char, player.hasKey)) {
        player.x = rightTile - PLAYER_HALF_W - 0.0005;
        player.vx = 0;
        break;
      }
    }
  } else if (player.vx < 0) {
    const leftTile = Math.floor(player.x - PLAYER_HALF_W);
    for (let ty = Math.floor(topY); ty <= Math.floor(botY); ty++) {
      if (isSolidChar(getCollisionTile(board, level, leftTile, ty, player.hasKey).char, player.hasKey)) {
        player.x = leftTile + 1 + PLAYER_HALF_W + 0.0005;
        player.vx = 0;
        break;
      }
    }
  }

  // Horizontal Pac-Man wrap when crossing outer side seam
  if (player.x < 0) {
    const fromY = player.y - PLAYER_HEIGHT * 0.5;
    player.x += worldCols;
    cb.onWrap?.(0.15, fromY, player.x, fromY, worldCols, 0);
  } else if (player.x >= worldCols) {
    const fromY = player.y - PLAYER_HEIGHT * 0.5;
    player.x -= worldCols;
    cb.onWrap?.(worldCols - 0.15, fromY, player.x, fromY, -worldCols, 0);
  }

  // --- Vertical movement & collision ---
  const prevY = player.y;
  const wasOnGround = player.onGround;
  const prevVy = player.vy;
  player.onGround = false;
  player.y += player.vy * dt;

  const leftTx = Math.floor(player.x - PLAYER_HALF_W + 0.04);
  const rightTx = Math.floor(player.x + PLAYER_HALF_W - 0.04);

  if (player.vy >= 0) {
    const footRow = Math.floor(player.y);
    const prevFootRow = Math.floor(prevY - 0.01);

    let landed = false;
    for (let tx = leftTx; tx <= rightTx; tx++) {
      const tile = getCollisionTile(board, level, tx, footRow, player.hasKey);
      if (isSolidChar(tile.char, player.hasKey)) {
        player.y = footRow;
        landed = true;
        break;
      }
      // One-way platforms '=' and tops of ladders 'L' (only when NOT climbing/dropping)
      if (!player.onLadder && player.dropThroughTimer <= 0 && footRow > prevFootRow) {
        if (tile.char === '=') {
          player.y = footRow;
          landed = true;
          break;
        }
        if (tile.char === 'L') {
          const above = getCollisionTile(board, level, tx, footRow - 1, player.hasKey).char;
          if (above !== 'L' && !input.down) {
            player.y = footRow;
            landed = true;
            break;
          }
        }
      }
    }

    if (landed) {
      player.vy = 0;
      player.onGround = true;
      player.coyoteTimer = COYOTE_TIME;
      if (!wasOnGround && prevVy > 4.0) {
        const stretch = Math.min(0.28, prevVy * 0.014);
        player.squashX = 1 + stretch;
        player.squashY = 1 - stretch * 0.85;
        cb.onLand(prevVy);
      }
    }
  } else {
    const headRow = Math.floor(player.y - PLAYER_HEIGHT);
    for (let tx = leftTx; tx <= rightTx; tx++) {
      if (isSolidChar(getCollisionTile(board, level, tx, headRow, player.hasKey).char, player.hasKey)) {
        player.y = headRow + 1 + PLAYER_HEIGHT + 0.0005;
        player.vy = 0;
        break;
      }
    }
  }

  // Vertical Pac-Man wrap when crossing top <-> bottom open shafts
  const centerY = player.y - PLAYER_HEIGHT * 0.5;
  if (centerY < 0) {
    player.y += worldRows;
    cb.onWrap?.(player.x, 0.2, player.x, player.y - PLAYER_HEIGHT * 0.5, 0, worldRows);
  } else if (centerY >= worldRows) {
    player.y -= worldRows;
    cb.onWrap?.(player.x, worldRows - 0.2, player.x, player.y - PLAYER_HEIGHT * 0.5, 0, -worldRows);
  }

  // Footstep cadence & run animation
  if (player.onGround && Math.abs(player.vx) > 1.2) {
    player.runCycle += Math.abs(player.vx) * dt * 2.1;
    player.stepTimer -= dt;
    if (player.stepTimer <= 0) {
      player.stepTimer = 0.25;
      cb.onStep();
    }
  } else if (player.onLadder && Math.abs(player.vy) > 0.5) {
    player.runCycle += Math.abs(player.vy) * dt * 2.2;
  } else if (player.onGround) {
    player.runCycle = 0;
    player.stepTimer = 0.08;
  }

  // --- Interactive tiles: Springs, Relics, Key, Spikes, Exit ---
  const pLeft = player.x - PLAYER_HALF_W;
  const pRight = player.x + PLAYER_HALF_W;
  const pTop = player.y - PLAYER_HEIGHT;
  const pBot = player.y;

  const minTx = Math.floor(pLeft);
  const maxTx = Math.floor(pRight);
  const minTy = Math.floor(pTop);
  const maxTy = Math.floor(pBot);

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const tile = getTileAt(board, level, tx, ty);
      if (!tile.chunkId) continue;

      // Spring pad 'B' (launches when falling onto or walking across top half)
      if (tile.char === 'B') {
        const springTop = ty + 0.52;
        if (pBot >= springTop && pTop <= ty + 1 && pRight > tx + 0.08 && pLeft < tx + 0.92) {
          if (player.vy >= -2) {
            player.vy = SPRING_VELOCITY;
            player.onGround = false;
            player.onLadder = false;
            player.coyoteTimer = 0;
            player.squashX = 0.68;
            player.squashY = 1.38;
            player.springBounceTimers[`${tile.chunkId}:${tile.lr}:${tile.lc}`] = 1;
            cb.onSpring();
          }
        }
      }

      // Relic shard 'C'
      if (tile.char === 'C') {
        const relicKey = `${tile.chunkId}:${tile.lr}:${tile.lc}`;
        if (!player.collectedRelics.has(relicKey)) {
          const cx = tx + 0.5;
          const cy = ty + 0.5;
          const dx = player.x - cx;
          const dy = player.y - PLAYER_HEIGHT * 0.5 - cy;
          if (dx * dx + dy * dy < 0.64 * 0.64) {
            player.collectedRelics.add(relicKey);
            cb.onCollectRelic(cx, cy);
          }
        }
      }

      // Brass key 'K'
      if (tile.char === 'K' && !player.hasKey) {
        const cx = tx + 0.5;
        const cy = ty + 0.5;
        const dx = player.x - cx;
        const dy = player.y - PLAYER_HEIGHT * 0.5 - cy;
        if (dx * dx + dy * dy < 0.68 * 0.68) {
          player.hasKey = true;
          cb.onCollectKey(cx, cy);
          cb.onGateOpen();
        }
      }

      // Spike hazard '^' (generous inset hitbox for fair platforming feel!)
      if (tile.char === '^') {
        const sLeft = tx + 0.2;
        const sRight = tx + 0.8;
        const sTop = ty + 0.58;
        const sBot = ty + 1.0;
        if (pRight > sLeft && pLeft < sRight && pBot > sTop && pTop < sBot) {
          player.alive = false;
          player.respawnTimer = RESPAWN_DELAY;
          cb.onDeath(player.x, player.y - PLAYER_HEIGHT * 0.5);
          return false;
        }
      }

      // Exit beacon 'E'
      if (tile.char === 'E') {
        const cx = tx + 0.5;
        const cy = ty + 0.5;
        const dx = player.x - cx;
        const dy = player.y - PLAYER_HEIGHT * 0.5 - cy;
        if (dx * dx + dy * dy < 0.72 * 0.72) {
          cb.onVictory(cx, cy);
          return true;
        }
      }
    }
  }

  return false;
}

// ---------------------------------------------------------------------------
// Brass Sentinel Turret AI & Projectile Simulation
// ---------------------------------------------------------------------------

const TURRET_RANGE = 13.5;
const TURRET_CHARGE_TIME = 0.62;
const TURRET_COOLDOWN = 1.28;
const PROJECTILE_SPEED = 8.2;
const PROJECTILE_MAX_LIFE = 4.2;
const PROJECTILE_HIT_RADIUS = 0.18;

export function createTurrets(board: (string | null)[], level: LevelDef): TurretState[] {
  const turrets: TurretState[] = [];
  let idx = 0;
  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      const id = board[r * level.cols + c];
      if (!id) continue;
      const ch = level.chunks[id];
      for (let lr = 0; lr < CHUNK_SIZE; lr++) {
        for (let lc = 0; lc < CHUNK_SIZE; lc++) {
          if (ch.rows[lr][lc] === 'T') {
            turrets.push({
              id: `${id}:${lr}:${lc}`,
              x: c * CHUNK_SIZE + lc + 0.5,
              y: r * CHUNK_SIZE + lr + 0.52,
              aimAngle: Math.PI, // face left by default
              cooldown: 0.65 + (idx % 3) * 0.25,
              charge: 0,
              recoil: 0,
              hasSight: false,
            });
            idx++;
          }
        }
      }
    }
  }
  return turrets;
}

export function hasLineOfSight(
  board: (string | null)[],
  level: LevelDef,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  hasKey: boolean
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.2) return true;
  const steps = Math.ceil(dist / 0.22);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const sx = x1 + dx * t;
    const sy = y1 + dy * t;
    const tile = getTileAt(board, level, Math.floor(sx), Math.floor(sy));
    if (isSolidChar(tile.char, hasKey)) return false;
  }
  return true;
}

/**
 * Step all sentinel turrets and projectiles inside the locked level.
 */
export function stepTurretsAndProjectiles(
  turrets: TurretState[],
  projectiles: Projectile[],
  player: PlayerState,
  board: (string | null)[],
  level: LevelDef,
  dt: number,
  cb: PhysicsCallbacks
): void {
  const targetX = player.x;
  const targetY = player.y - PLAYER_HEIGHT * 0.5;

  // Update turrets
  for (const turret of turrets) {
    if (turret.recoil > 0) {
      turret.recoil = Math.max(0, turret.recoil - dt * 5.2);
    }

    if (!player.alive) {
      turret.charge = 0;
      turret.hasSight = false;
      continue;
    }

    const dx = targetX - turret.x;
    const dy = targetY - turret.y;
    const dist = Math.hypot(dx, dy);

    const sight =
      dist <= TURRET_RANGE &&
      hasLineOfSight(board, level, turret.x, turret.y, targetX, targetY, player.hasKey);
    turret.hasSight = sight;

    if (sight) {
      const desired = Math.atan2(dy, dx);
      // Smoothly rotate barrel toward player
      let diff = desired - turret.aimAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      turret.aimAngle += diff * Math.min(1, dt * 8.5);

      if (turret.cooldown > 0) {
        turret.cooldown -= dt;
        turret.charge = 0;
      } else {
        turret.charge += dt / TURRET_CHARGE_TIME;
        if (turret.charge >= 1) {
          turret.charge = 0;
          turret.cooldown = TURRET_COOLDOWN;
          turret.recoil = 1;
          const fireAngle = Math.atan2(dy, dx);
          const muzzleX = turret.x + Math.cos(fireAngle) * 0.44;
          const muzzleY = turret.y + Math.sin(fireAngle) * 0.44;
          projectiles.push({
            x: muzzleX,
            y: muzzleY,
            vx: Math.cos(fireAngle) * PROJECTILE_SPEED,
            vy: Math.sin(fireAngle) * PROJECTILE_SPEED,
            life: PROJECTILE_MAX_LIFE,
            trail: [{ x: muzzleX, y: muzzleY }],
          });
          cb.onShoot?.(muzzleX, muzzleY);
        }
      }
    } else {
      turret.charge = Math.max(0, turret.charge - dt * 2.2);
      if (turret.cooldown > 0) {
        turret.cooldown = Math.max(0.25, turret.cooldown - dt * 0.6);
      }
    }
  }

  // Update projectiles
  const pLeft = player.x - PLAYER_HALF_W + 0.04;
  const pRight = player.x + PLAYER_HALF_W - 0.04;
  const pTop = player.y - PLAYER_HEIGHT + 0.05;
  const pBot = player.y - 0.04;

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const b = projectiles[i];
    b.life -= dt;
    if (b.life <= 0) {
      projectiles.splice(i, 1);
      continue;
    }

    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // Maintain short comet trail
    const last = b.trail[b.trail.length - 1];
    if (!last || Math.hypot(b.x - last.x, b.y - last.y) >= 0.14) {
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 6) b.trail.shift();
    }

    const worldCols = level.cols * CHUNK_SIZE;
    const worldRows = level.rows * CHUNK_SIZE;

    // Seamless projectile wrap through aligned outer doorways
    if (b.x < 0 || b.x >= worldCols || b.y < 0 || b.y >= worldRows) {
      const wrapTile = getCollisionTile(board, level, Math.floor(b.x), Math.floor(b.y), player.hasKey);
      if (!isSolidChar(wrapTile.char, player.hasKey)) {
        if (b.x < 0) b.x += worldCols;
        else if (b.x >= worldCols) b.x -= worldCols;
        if (b.y < 0) b.y += worldRows;
        else if (b.y >= worldRows) b.y -= worldRows;
        b.trail = [{ x: b.x, y: b.y }];
      } else {
        cb.onBoltHit?.(Math.max(0.1, Math.min(worldCols - 0.1, b.x)), Math.max(0.1, Math.min(worldRows - 0.1, b.y)));
        projectiles.splice(i, 1);
        continue;
      }
    }

    // Wall / gate impact
    const hitTile = getTileAt(board, level, Math.floor(b.x), Math.floor(b.y));
    if (isSolidChar(hitTile.char, player.hasKey)) {
      cb.onBoltHit?.(b.x, b.y);
      projectiles.splice(i, 1);
      continue;
    }

    // Player impact
    if (
      player.alive &&
      b.x + PROJECTILE_HIT_RADIUS > pLeft &&
      b.x - PROJECTILE_HIT_RADIUS < pRight &&
      b.y + PROJECTILE_HIT_RADIUS > pTop &&
      b.y - PROJECTILE_HIT_RADIUS < pBot
    ) {
      player.alive = false;
      player.respawnTimer = RESPAWN_DELAY;
      cb.onDeath(player.x, player.y - PLAYER_HEIGHT * 0.5);
      projectiles.length = 0;
      return;
    }
  }
}

