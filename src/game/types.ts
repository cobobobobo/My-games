export type GamePhase = 'TITLE' | 'PLANNING' | 'PLAYING' | 'VICTORY';

export type WorldTheme = 'limestone' | 'botanical' | 'clockwork';

export type TileChar =
  | '.' // air
  | '#' // solid stone
  | 'L' // climbable ladder
  | '=' // one-way platform
  | '^' // spike hazard (bottom-aligned)
  | 'B' // spring pad (launches upward)
  | 'S' // player spawn
  | 'E' // exit sun-beacon
  | 'C' // collectible relic shard
  | 'K' // brass key
  | 'D' // locked gate (opens when key collected)
  | 'T'; // brass sentinel turret (tracks and shoots projectiles)

export const CHUNK_SIZE = 8;

export interface ChunkDef {
  id: string;
  /** 8 rows of 8 characters */
  rows: readonly string[];
  /** Visual doorway metadata is auto-derived from rows, keeping art and physics unified */
  variant?: number;
}

export interface LevelDef {
  id: number;
  name: string;
  chapter: string;
  theme: WorldTheme;
  cols: number;
  rows: number;
  /** Solved order of chunk IDs (row-major); null denotes the empty sliding bay */
  solved: (string | null)[];
  /**
   * Explicit sequence of empty-bay move directions ('U'|'D'|'L'|'R')
   * applied from `solved` to produce the initial scrambled state.
   * Direction indicates which neighbor moves INTO the empty bay,
   * guaranteeing 100% mathematical solvability!
   */
  scrambleFromSolved: ('U' | 'D' | 'L' | 'R')[];
  /** Chunk definitions indexed by id */
  chunks: Record<string, ChunkDef>;
  /** Target par slide count (overridden by exact solver distance when small enough) */
  parFallback: number;
  /** Optional short planning tip shown unobtrusively on first visit */
  tip: string;
}

export interface PlayerState {
  x: number; // world tile coordinate (center X)
  y: number; // world tile coordinate (bottom feet Y)
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  onLadder: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dropThroughTimer: number;
  hasKey: boolean;
  collectedRelics: Set<string>; // key `${chunkId}:${localRow}:${localCol}`
  alive: boolean;
  respawnTimer: number;
  squashX: number;
  squashY: number;
  runCycle: number;
  stepTimer: number;
  springBounceTimers: Record<string, number>;
  gateOpenAnim: number; // 0 = locked, 1 = dissolved
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  shape: 'circle' | 'square' | 'diamond';
  rot: number;
  vRot: number;
}

export interface ScarfNode {
  x: number;
  y: number;
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
}

export interface StageRecord {
  completed: boolean;
  bestSlides: number | null;
  bestTime: number | null; // seconds
  bestRelics: number; // 0..3
}

export interface SaveData {
  stages: Record<number, StageRecord>;
  muted: boolean;
}

export interface ThemePalette {
  outerBg: string;
  outerGrid: string;
  frameOuter: string;
  frameInner: string;
  brass: string;
  brassLight: string;
  brassDark: string;
  chamberTop: string;
  chamberBottom: string;
  chamberBgDetail: string;
  stone: string;
  stoneDark: string;
  stoneHighlight: string;
  stoneCap: string;
  stoneCapHighlight: string;
  ladder: string;
  ladderDark: string;
  platform: string;
  platformEdge: string;
  accent: string;
  accentGlow: string;
  scarf: string;
  scarfDark: string;
  seamGlow: string;
  spike: string;
  spikeHighlight: string;
}

export interface PhysicsCallbacks {
  onJump: () => void;
  onLand: (impact: number) => void;
  onSpring: () => void;
  onCollectRelic: (wx: number, wy: number) => void;
  onCollectKey: (wx: number, wy: number) => void;
  onGateOpen: () => void;
  onDeath: (wx: number, wy: number) => void;
  onRespawn: () => void;
  onVictory: (wx: number, wy: number) => void;
  onStep: () => void;
  onShoot?: (wx: number, wy: number) => void;
  onBoltHit?: (wx: number, wy: number) => void;
  onWrap?: (fromX: number, fromY: number, toX: number, toY: number, dx: number, dy: number) => void;
}

export interface TurretState {
  id: string; // `${chunkId}:${lr}:${lc}`
  x: number; // world tile center X
  y: number; // world tile center Y (turret barrel pivot)
  aimAngle: number; // radians
  cooldown: number; // seconds until next charge
  charge: number; // 0..1 telegraph before firing
  recoil: number; // 0..1 barrel kickback animation
  hasSight: boolean;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  trail: Array<{ x: number; y: number }>;
}
