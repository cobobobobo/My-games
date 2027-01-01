import { CHUNK_SIZE, type ChunkDef, type LevelDef, type ThemePalette, type WorldTheme } from './types';

export const THEME_PALETTES: Record<WorldTheme, ThemePalette> = {
  limestone: {
    outerBg: '#171f28',
    outerGrid: 'rgba(186, 198, 212, 0.055)',
    frameOuter: '#10161d',
    frameInner: '#242f3d',
    brass: '#c99c45',
    brassLight: '#ecd088',
    brassDark: '#7b5b22',
    chamberTop: '#dce6ee',
    chamberBottom: '#f0ece1',
    chamberBgDetail: 'rgba(100, 116, 134, 0.14)',
    stone: '#485463',
    stoneDark: '#2f3844',
    stoneHighlight: '#6b7a8c',
    stoneCap: '#7c8d6a',
    stoneCapHighlight: '#9eb287',
    ladder: '#9d7238',
    ladderDark: '#5e411c',
    platform: '#b48a43',
    platformEdge: '#e0bf73',
    accent: '#d97a3a',
    accentGlow: 'rgba(224, 155, 75, 0.35)',
    scarf: '#df6537',
    scarfDark: '#9e391b',
    seamGlow: 'rgba(72, 169, 153, 0.72)',
    spike: '#5a6370',
    spikeHighlight: '#b9c2ce',
  },
  botanical: {
    outerBg: '#15201e',
    outerGrid: 'rgba(176, 212, 198, 0.055)',
    frameOuter: '#0e1715',
    frameInner: '#1f302c',
    brass: '#c49d4f',
    brassLight: '#ebd396',
    brassDark: '#6f5523',
    chamberTop: '#d3e5df',
    chamberBottom: '#e9efe6',
    chamberBgDetail: 'rgba(67, 108, 96, 0.14)',
    stone: '#3f524c',
    stoneDark: '#283631',
    stoneHighlight: '#5c756d',
    stoneCap: '#4f8563',
    stoneCapHighlight: '#76b08a',
    ladder: '#916c3e',
    ladderDark: '#543c1f',
    platform: '#8e7346',
    platformEdge: '#cfaf72',
    accent: '#d67844',
    accentGlow: 'rgba(220, 148, 86, 0.35)',
    scarf: '#e26a3c',
    scarfDark: '#9d3e1c',
    seamGlow: 'rgba(72, 184, 142, 0.74)',
    spike: '#4b5a56',
    spikeHighlight: '#b2c4bf',
  },
  clockwork: {
    outerBg: '#181c26',
    outerGrid: 'rgba(205, 196, 178, 0.05)',
    frameOuter: '#10131a',
    frameInner: '#252b3b',
    brass: '#d09c3e',
    brassLight: '#f3d48c',
    brassDark: '#7a561c',
    chamberTop: '#d4dce6',
    chamberBottom: '#ebe4d6',
    chamberBgDetail: 'rgba(104, 96, 82, 0.14)',
    stone: '#424656',
    stoneDark: '#292c38',
    stoneHighlight: '#646b80',
    stoneCap: '#9c7840',
    stoneCapHighlight: '#c9a15a',
    ladder: '#a67b36',
    ladderDark: '#5c4116',
    platform: '#b88b3d',
    platformEdge: '#e8c474',
    accent: '#e08936',
    accentGlow: 'rgba(232, 160, 74, 0.38)',
    scarf: '#e35d3b',
    scarfDark: '#96311a',
    seamGlow: 'rgba(218, 170, 74, 0.78)',
    spike: '#585c6b',
    spikeHighlight: '#c2c7d4',
  },
};

function chunk(id: string, rows: readonly string[], variant = 0): ChunkDef {
  if (rows.length !== CHUNK_SIZE || rows.some((r) => r.length !== CHUNK_SIZE)) {
    throw new Error(`Chunk "${id}" must be strictly ${CHUNK_SIZE}x${CHUNK_SIZE}`);
  }
  return { id, rows, variant };
}

/**
 * Helper: apply a legal empty-bay move sequence to a solved board to guarantee
 * 100% mathematical solvability.
 * dir = 'U' moves the chunk ABOVE the empty bay DOWN into it (empty moves up).
 */
export function applyScramble(
  solved: (string | null)[],
  cols: number,
  rows: number,
  moves: ('U' | 'D' | 'L' | 'R')[]
): (string | null)[] {
  const board = [...solved];
  let emptyIdx = board.indexOf(null);

  for (const dir of moves) {
    const er = Math.floor(emptyIdx / cols);
    const ec = emptyIdx % cols;
    let nr = er;
    let nc = ec;
    if (dir === 'U') nr -= 1;
    else if (dir === 'D') nr += 1;
    else if (dir === 'L') nc -= 1;
    else if (dir === 'R') nc += 1;

    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) {
      throw new Error(`Invalid scramble move "${dir}" from (${ec},${er})`);
    }
    const targetIdx = nr * cols + nc;
    board[emptyIdx] = board[targetIdx];
    board[targetIdx] = null;
    emptyIdx = targetIdx;
  }

  return board;
}

/**
 * Doorway convention (8x8 chunk, rows 0..7, cols 0..7):
 * - Low side opening: rows 4..5 open, floor rows 6..7
 * - High side opening: rows 1..2 open, floor row 3
 * - Vertical shaft opening: cols 3..4 open
 *
 * Every single chunk in every stage has MULTIPLE open doorways so players can
 * invent shortcuts, alternate paths, vertical drops, and custom routes — there
 * are zero closed dead filler boxes!
 */
export const LEVELS: LevelDef[] = [
  // -------------------------------------------------------------------------
  // STAGE 1: First Seam (3x2, Limestone)
  // Every chunk is multi-directional: you can bridge straight across, drop via
  // the ladder, or detour through the open 4-way crossway atrium!
  // -------------------------------------------------------------------------
  {
    id: 1,
    name: 'First Seam',
    chapter: 'Limestone Court',
    theme: 'limestone',
    cols: 3,
    rows: 2,
    solved: ['s1_start', 's1_bridge', 's1_drop', 's1_cross', null, 's1_exit'],
    scrambleFromSolved: ['L', 'U', 'R', 'R', 'D'],
    parFallback: 5,
    tip: 'Every chamber opens in multiple directions — build any path from the banner to the beacon.',
    chunks: {
      // Open RIGHT + BOTTOM (ladder) — head out sideways or drop down
      s1_start: chunk('s1_start', [
        '########',
        '#......#',
        '#......#',
        '#......#',
        '#..LL...',
        '#S.LL...',
        '###LL###',
        '###LL###',
      ]),
      // Open LEFT + RIGHT + BOTTOM (central drop/climb option)
      s1_bridge: chunk('s1_bridge', [
        '########',
        '#......#',
        '#..C...#',
        '#..==..#',
        '...LL...',
        '..^LL^..',
        '###LL###',
        '###LL###',
      ], 1),
      // Open LEFT + RIGHT + BOTTOM (ladder + relic balcony)
      s1_drop: chunk('s1_drop', [
        '########',
        '#......#',
        '#..T...#',
        '#..==..#',
        '...LL...',
        '...LL.C.',
        '###LL###',
        '###LL###',
      ], 2),
      // Open 4-WAY CROSSWAY Atrium (replaces old closed arch!)
      s1_cross: chunk('s1_cross', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 3),
      // Open LEFT + RIGHT + TOP (enter from above or sideways!)
      s1_exit: chunk('s1_exit', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..LL..#',
        '...LL...',
        '.C.LL.E.',
        '########',
        '########',
      ], 4),
    },
  },

  // -------------------------------------------------------------------------
  // STAGE 2: Rising Shaft (3x2, Limestone)
  // Multiple vertical options: spring shafts, ladder gallery, or high/low runs!
  // -------------------------------------------------------------------------
  {
    id: 2,
    name: 'Rising Shaft',
    chapter: 'Limestone Court',
    theme: 'limestone',
    cols: 3,
    rows: 2,
    solved: ['s2_gallery', 's2_top', 's2_exit', 's2_start', 's2_spring', null],
    scrambleFromSolved: ['U', 'L', 'D', 'L', 'U', 'R', 'D'],
    parFallback: 7,
    tip: 'Use either the brass spring pad or the open ladder gallery to climb to the upper beacon.',
    chunks: {
      // Open RIGHT + BOTTOM + TOP (replaces old closed pillar!)
      s2_gallery: chunk('s2_gallery', [
        '###..###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ]),
      // Open RIGHT + TOP (can climb up into gallery or walk right to spring!)
      s2_start: chunk('s2_start', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..LLC.#',
        '#..LL...',
        '#S.LL...',
        '########',
        '########',
      ], 1),
      // Open LEFT + RIGHT + TOP (spring launch + pass-through corridor)
      s2_spring: chunk('s2_spring', [
        '###..###',
        '#......#',
        '#...C..#',
        '#......#',
        '........',
        '...BB...',
        '########',
        '########',
      ], 2),
      // Open LEFT + RIGHT + BOTTOM (one-way landing deck connects all sides)
      s2_top: chunk('s2_top', [
        '########',
        '#......#',
        '#...T..#',
        '#..==..#',
        '........',
        '.C......',
        '###==###',
        '###..###',
      ], 3),
      // Open LEFT + RIGHT + BOTTOM (drop in or cross from left!)
      s2_exit: chunk('s2_exit', [
        '########',
        '#......#',
        '#......#',
        '#......#',
        '........',
        '...^..E.',
        '###LL###',
        '###LL###',
      ], 4),
    },
  },

  // -------------------------------------------------------------------------
  // STAGE 3: Brass Key (3x2, Botanical)
  // Open cloister replaces closed arch — link the key vault from above, below,
  // or sideways, and discover alternate ways around the botanical courtyard!
  // -------------------------------------------------------------------------
  {
    id: 3,
    name: 'Brass Key',
    chapter: 'Botanical Atrium',
    theme: 'botanical',
    cols: 3,
    rows: 2,
    solved: ['s3_start', 's3_gate', 's3_exit', 's3_key', 's3_cloister', null],
    scrambleFromSolved: ['L', 'U', 'L', 'D', 'R', 'U', 'R', 'D'],
    parFallback: 8,
    tip: 'Open cloisters let you loop through the garden in several ways to grab the key and unlock the gate.',
    chunks: {
      // Open LEFT + RIGHT + BOTTOM (flexible hub start)
      s3_start: chunk('s3_start', [
        '########',
        '#......#',
        '#......#',
        '#..==..#',
        '...LL...',
        '.S.LL...',
        '###LL###',
        '###LL###',
      ]),
      // Open TOP + LEFT + RIGHT (approach key from any direction!)
      s3_key: chunk('s3_key', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#C.LL..#',
        '...LL...',
        '..^LL.K.',
        '########',
        '########',
      ], 1),
      // Gate chamber: LOW entry (L), spring bounce up to Gate D -> HIGH exit (R) + BOTTOM shaft
      s3_gate: chunk('s3_gate', [
        '########',
        '#...D...',
        '#C..D...',
        '#...####',
        '....####',
        '..BB####',
        '###..###',
        '###..###',
      ], 2),
      // High Exit on rows 1..2 (open BOTH L & R) plus open lower passage (rows 4..5 + bottom shaft)!
      s3_exit: chunk('s3_exit', [
        '########',
        '......C.',
        '......E.',
        '########',
        '...T....',
        '...==...',
        '###LL###',
        '###LL###',
      ], 3),
      // Open 4-WAY Cloister with Spring + Side Doors (replaces closed arch!)
      s3_cloister: chunk('s3_cloister', [
        '###..###',
        '#..==..#',
        '#......#',
        '#..==..#',
        '........',
        '...BB...',
        '###LL###',
        '###LL###',
      ], 4),
    },
  },

  // -------------------------------------------------------------------------
  // STAGE 4: Split Atrium (3x3, Botanical)
  // Fully interconnected 3x3 atrium: weave an S-curve, drop straight down a
  // central shaft, bounce sideways across upper decks, or sweep every relic!
  // -------------------------------------------------------------------------
  {
    id: 4,
    name: 'Split Atrium',
    chapter: 'Botanical Atrium',
    theme: 'botanical',
    cols: 3,
    rows: 3,
    solved: [
      's4_start', 's4_top_mid', 's4_top_r',
      's4_mid_l', 's4_mid_c', 's4_mid_r',
      's4_bot_l', 's4_exit', null,
    ],
    scrambleFromSolved: ['U', 'L', 'U', 'L', 'D', 'R', 'D', 'L', 'U', 'R'],
    parFallback: 10,
    tip: 'Multi-opening chambers let you choose a direct drop, a high bridge, or a full relic sweep.',
    chunks: {
      // Open RIGHT + BOTTOM
      s4_start: chunk('s4_start', [
        '########',
        '#......#',
        '#......#',
        '#......#',
        '#..LL...',
        '#S.LL...',
        '###LL###',
        '###LL###',
      ]),
      // Open LEFT + RIGHT + BOTTOM
      s4_top_mid: chunk('s4_top_mid', [
        '########',
        '#......#',
        '#..C...#',
        '#..==..#',
        '...LL...',
        '..^LL^..',
        '###LL###',
        '###LL###',
      ], 1),
      // Open LEFT + RIGHT + BOTTOM
      s4_top_r: chunk('s4_top_r', [
        '########',
        '#......#',
        '#......#',
        '#......#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 2),
      // 4-WAY open chamber
      s4_mid_r: chunk('s4_mid_r', [
        '###LL###',
        '#..LL..#',
        '#...T..#',
        '#..==..#',
        '...LL.C.',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 3),
      // 4-WAY central spring-and-platform hub
      s4_mid_c: chunk('s4_mid_c', [
        '###..###',
        '#..==..#',
        '#......#',
        '#..==..#',
        '........',
        '..^BB^..',
        '###..###',
        '###..###',
      ], 4),
      // 4-WAY left hall
      s4_mid_l: chunk('s4_mid_l', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..LL..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 5),
      // Open TOP + LEFT + RIGHT
      s4_bot_l: chunk('s4_bot_l', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#C.LL..#',
        '...LL...',
        '...LL...',
        '########',
        '########',
      ], 6),
      // Open LEFT + RIGHT + TOP
      s4_exit: chunk('s4_exit', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '..^LL.E.',
        '########',
        '########',
      ], 7),
    },
  },

  // -------------------------------------------------------------------------
  // STAGE 5: Twin Vaults (3x3, Botanical)
  // Garden crossroads replaces closed seal — link the upper key vault,
  // central gate, and lower gallery in whichever order you invent!
  // -------------------------------------------------------------------------
  {
    id: 5,
    name: 'Twin Vaults',
    chapter: 'Botanical Atrium',
    theme: 'botanical',
    cols: 3,
    rows: 3,
    solved: [
      's5_key', 's5_garden', 's5_exit',
      's5_start', 's5_gate', 's5_ascend',
      's5_low_l', 's5_low_r', null,
    ],
    scrambleFromSolved: ['L', 'U', 'U', 'L', 'D', 'R', 'D', 'R', 'U', 'L', 'D'],
    parFallback: 11,
    tip: 'Use the open garden crossroads to stitch your own loop between the key vault and the exit.',
    chunks: {
      // Open LEFT + RIGHT + BOTTOM (connect key chamber laterally or vertically!)
      s5_key: chunk('s5_key', [
        '########',
        '#......#',
        '#......#',
        '#C.LL..#',
        '...LL...',
        '..^LL.K.',
        '###LL###',
        '###LL###',
      ]),
      // Open 4-WAY Garden Crossroads (replaces closed seal!)
      s5_garden: chunk('s5_garden', [
        '###..###',
        '#..==..#',
        '#...T..#',
        '#..==..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 1),
      // Open LEFT + RIGHT + BOTTOM (enter exit from left, right, or below)
      s5_exit: chunk('s5_exit', [
        '########',
        '#......#',
        '#..C...#',
        '#..==..#',
        '...LL...',
        '.E.LL...',
        '###LL###',
        '###LL###',
      ], 2),
      // 4-WAY start hub
      s5_start: chunk('s5_start', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..LL..#',
        '.S.LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 3),
      // Gate chamber (L low -> spring -> Gate D -> R high) + BOTTOM shaft
      s5_gate: chunk('s5_gate', [
        '########',
        '#...D...',
        '#...D...',
        '#...####',
        '....####',
        '..BB####',
        '###..###',
        '###..###',
      ], 4),
      // Multi-route riser: HIGH left/right (rows 1..2), LOW left/right (rows 4..5), TOP+BOTTOM ladder
      s5_ascend: chunk('s5_ascend', [
        '###LL###',
        '...LL...',
        '...LL...',
        '###LL###',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 5),
      // Open TOP + LEFT + RIGHT
      s5_low_l: chunk('s5_low_l', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..LL..#',
        '...LL...',
        '...LL^..',
        '########',
        '########',
      ], 6),
      // Open TOP + LEFT + RIGHT
      s5_low_r: chunk('s5_low_r', [
        '###..###',
        '#......#',
        '#...T..#',
        '#..==..#',
        '........',
        '..^..C..',
        '########',
        '########',
      ], 7),
    },
  },

  // -------------------------------------------------------------------------
  // STAGE 6: Spring Tower (3x3, Clockwork)
  // Every chamber opens vertically AND horizontally — stack double springs,
  // build a side ladder elevator, or mix both to soar up to the exit!
  // -------------------------------------------------------------------------
  {
    id: 6,
    name: 'Spring Tower',
    chapter: 'Clockwork Vault',
    theme: 'clockwork',
    cols: 3,
    rows: 3,
    solved: [
      null, 's6_exit', 's6_top_r',
      's6_relic', 's6_mid_c', 's6_mid_r',
      's6_start', 's6_sp1', 's6_lift',
    ],
    scrambleFromSolved: ['R', 'D', 'L', 'D', 'R', 'U', 'L', 'U', 'R', 'D', 'L', 'U'],
    parFallback: 12,
    tip: 'Combine brass springs and the open ladder lift in any order to climb the tower.',
    chunks: {
      // Open RIGHT + TOP (can bounce or climb directly up!)
      s6_start: chunk('s6_start', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..LL..#',
        '#..LL...',
        '#S.LL...',
        '########',
        '########',
      ]),
      // Open LEFT + RIGHT + TOP (spring launch chamber)
      s6_sp1: chunk('s6_sp1', [
        '###..###',
        '#......#',
        '#...C..#',
        '#......#',
        '........',
        '...BB...',
        '########',
        '########',
      ], 1),
      // Open 4-WAY Clockwork Ladder Lift (replaces closed gear block!)
      s6_lift: chunk('s6_lift', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 2),
      // Open 4-WAY Mid Crossing (pass straight through or drop down)
      s6_mid_c: chunk('s6_mid_c', [
        '###..###',
        '#..==..#',
        '#..T...#',
        '#..==..#',
        '........',
        '........',
        '###==###',
        '###..###',
      ], 3),
      // Open LEFT + RIGHT + TOP + BOTTOM relic balcony
      s6_relic: chunk('s6_relic', [
        '###..###',
        '#..==..#',
        '#...T..#',
        '#..==..#',
        '........',
        '.C..^...',
        '###LL###',
        '###LL###',
      ], 4),
      // Open LEFT + RIGHT + TOP + BOTTOM spring chamber
      s6_mid_r: chunk('s6_mid_r', [
        '###..###',
        '#......#',
        '#......#',
        '#......#',
        '........',
        '...BB...',
        '###..###',
        '###..###',
      ], 5),
      // Open LEFT + RIGHT + BOTTOM high landing
      s6_top_r: chunk('s6_top_r', [
        '########',
        '#......#',
        '#......#',
        '#..==..#',
        '........',
        '........',
        '###==###',
        '###..###',
      ], 6),
      // Open LEFT + RIGHT + BOTTOM exit hall
      s6_exit: chunk('s6_exit', [
        '########',
        '#......#',
        '#......#',
        '#...C..#',
        '........',
        '.E..^^..',
        '###LL###',
        '###LL###',
      ], 7),
    },
  },

  // -------------------------------------------------------------------------
  // STAGE 7: Switchback (3x3, Clockwork)
  // Open 4-way vault hub replaces closed seal — chain shafts clockwise,
  // counter-clockwise, or build a compact vertical spring-bridge shortcut!
  // -------------------------------------------------------------------------
  {
    id: 7,
    name: 'Switchback',
    chapter: 'Clockwork Vault',
    theme: 'clockwork',
    cols: 3,
    rows: 3,
    solved: [
      's7_start', 's7_gate', 's7_exit',
      's7_mid_l', 's7_mid_c', 's7_mid_r',
      's7_hub', null, 's7_key',
    ],
    scrambleFromSolved: ['U', 'L', 'U', 'R', 'R', 'D', 'L', 'D', 'L', 'U', 'R', 'D'],
    parFallback: 12,
    tip: 'Switchbacks work in either direction — connect the open hub to forge a faster climb to the key.',
    chunks: {
      // Open LEFT + RIGHT + BOTTOM
      s7_start: chunk('s7_start', [
        '########',
        '#......#',
        '#......#',
        '#..==..#',
        '...LL...',
        '.S.LL...',
        '###LL###',
        '###LL###',
      ]),
      // Gate chamber (L low -> spring -> Gate D -> R high) + BOTTOM opening
      s7_gate: chunk('s7_gate', [
        '########',
        '#...D...',
        '#C..D...',
        '#...####',
        '....####',
        '..BB####',
        '###..###',
        '###..###',
      ], 1),
      // High Exit (open L + R at rows 1..2) + open lower gallery (rows 4..5 + bottom shaft)
      s7_exit: chunk('s7_exit', [
        '########',
        '........',
        '......E.',
        '########',
        '...T....',
        '...==...',
        '###LL###',
        '###LL###',
      ], 2),
      // 4-WAY Left Shaft
      s7_mid_l: chunk('s7_mid_l', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..LL..#',
        '.C.LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 3),
      // 4-WAY Center Bridge (spring + spikes + platforms)
      s7_mid_c: chunk('s7_mid_c', [
        '###..###',
        '#..==..#',
        '#...T..#',
        '#..==..#',
        '........',
        '..^BB^..',
        '###..###',
        '###..###',
      ], 4),
      // 4-WAY Right Shaft
      s7_mid_r: chunk('s7_mid_r', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..LL..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 5),
      // Open TOP + LEFT + RIGHT Key Vault
      s7_key: chunk('s7_key', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..LL..#',
        '...LL...',
        '.C^LL.K.',
        '########',
        '########',
      ], 6),
      // Open 4-WAY Clockwork Hub with Ladders (replaces closed seal!)
      s7_hub: chunk('s7_hub', [
        '###LL###',
        '#..LL..#',
        '#..==..#',
        '#..LL..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 7),
    },
  },

  // -------------------------------------------------------------------------
  // STAGE 8: Grand Observatory (4x3, Clockwork)
  // An open 11-chamber architectural playground! Mix ladders, springs,
  // upper/lower wings, and shortcuts in dozens of working combinations!
  // -------------------------------------------------------------------------
  {
    id: 8,
    name: 'Observatory',
    chapter: 'Clockwork Vault',
    theme: 'clockwork',
    cols: 4,
    rows: 3,
    solved: [
      's8_start', 's8_gate', 's8_sky', 's8_exit',
      's8_m0', 's8_m1', 's8_m2', 's8_m3',
      's8_b0', 's8_b1', 's8_b2', null,
    ],
    scrambleFromSolved: ['L', 'U', 'L', 'U', 'R', 'R', 'D', 'L', 'D', 'L', 'U', 'L', 'D', 'R', 'R'],
    parFallback: 15,
    tip: 'Nearly every wing links in multiple directions — route your own path from the lower vault to the skywalk.',
    chunks: {
      // Open LEFT + RIGHT + BOTTOM
      s8_start: chunk('s8_start', [
        '########',
        '#......#',
        '#......#',
        '#..==..#',
        '...LL...',
        '.S.LL...',
        '###LL###',
        '###LL###',
      ]),
      // Gate chamber (L low -> spring -> Gate D -> R high) + BOTTOM shaft
      s8_gate: chunk('s8_gate', [
        '########',
        '#...D...',
        '#...D...',
        '#...####',
        '....####',
        '..BB####',
        '###..###',
        '###..###',
      ], 1),
      // Dual-deck Skywalk: HIGH corridor (L+R) + open LOW corridor (L+R+BOTTOM)!
      s8_sky: chunk('s8_sky', [
        '########',
        '....C...',
        '...^....',
        '########',
        '........',
        '...==...',
        '###LL###',
        '###LL###',
      ], 2),
      // High Exit (L+R rows 1..2) + open LOW gallery (L+R rows 4..5 + BOTTOM)
      s8_exit: chunk('s8_exit', [
        '########',
        '........',
        '......E.',
        '########',
        '........',
        '...==...',
        '###LL###',
        '###LL###',
      ], 3),
      // 4-WAY Wing M0
      s8_m0: chunk('s8_m0', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..LL..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 4),
      // 4-WAY Spring Bridge M1
      s8_m1: chunk('s8_m1', [
        '###..###',
        '#..==..#',
        '#..T...#',
        '#..==..#',
        '........',
        '...BB...',
        '###..###',
        '###..###',
      ], 5),
      // 4-WAY Central Shaft M2
      s8_m2: chunk('s8_m2', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 6),
      // 4-WAY East Relic Wing M3
      s8_m3: chunk('s8_m3', [
        '###..###',
        '#..==..#',
        '#...T..#',
        '#..==..#',
        '........',
        '...^.C..',
        '###LL###',
        '###LL###',
      ], 7),
      // Open TOP + LEFT + RIGHT Key Vault B0
      s8_b0: chunk('s8_b0', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..LL..#',
        '...LL...',
        '.K.LL^..',
        '########',
        '########',
      ], 8),
      // Open TOP + LEFT + RIGHT Lower Gallery B1
      s8_b1: chunk('s8_b1', [
        '###..###',
        '#......#',
        '#..C...#',
        '#..==..#',
        '........',
        '..^..^..',
        '########',
        '########',
      ], 9),
      // Open TOP + LEFT + RIGHT East Lift B2
      s8_b2: chunk('s8_b2', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..LL..#',
        '...LL...',
        '...LL...',
        '########',
        '########',
      ], 10),
    },
  },

  // -------------------------------------------------------------------------
  // STAGE 9: Sentry Gallery (3x3, Limestone)
  // Open marble colonnade with two sentinel turrets — dodge shots across
  // upper balconies or slide a stone wall between chambers to take cover!
  // -------------------------------------------------------------------------
  {
    id: 9,
    name: 'Sentry Gallery',
    chapter: 'Limestone Court',
    theme: 'limestone',
    cols: 3,
    rows: 3,
    solved: [
      's9_start', 's9_watch_a', 's9_drop',
      's9_hub', 's9_bridge', 's9_watch_b',
      's9_low_l', null, 's9_exit',
    ],
    scrambleFromSolved: ['L', 'U', 'R', 'U', 'L', 'D', 'R', 'D', 'R', 'U', 'L', 'D'],
    parFallback: 12,
    tip: 'Sentinel turrets only fire with a clear line of sight — use stone ledges or chunk layouts for cover.',
    chunks: {
      s9_start: chunk('s9_start', [
        '########',
        '#......#',
        '#......#',
        '#..==..#',
        '...LL...',
        '.S.LL...',
        '###LL###',
        '###LL###',
      ]),
      s9_watch_a: chunk('s9_watch_a', [
        '###..###',
        '#......#',
        '#...T..#',
        '#..==..#',
        '........',
        '..C..^..',
        '###LL###',
        '###LL###',
      ], 1),
      s9_drop: chunk('s9_drop', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 2),
      s9_hub: chunk('s9_hub', [
        '###LL###',
        '#..LL..#',
        '#..==..#',
        '#..LL..#',
        '...LL...',
        '...LL.C.',
        '###LL###',
        '###LL###',
      ], 3),
      s9_bridge: chunk('s9_bridge', [
        '###..###',
        '#..==..#',
        '#......#',
        '#..==..#',
        '........',
        '..^BB^..',
        '###..###',
        '###..###',
      ], 4),
      s9_watch_b: chunk('s9_watch_b', [
        '###LL###',
        '#..LL..#',
        '#..T...#',
        '#..==..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 5),
      s9_low_l: chunk('s9_low_l', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '.C.LL...',
        '########',
        '########',
      ], 6),
      s9_exit: chunk('s9_exit', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '..^LL.E.',
        '########',
        '########',
      ], 7),
    },
  },

  // -------------------------------------------------------------------------
  // STAGE 10: Crossfire Court (3x3, Botanical)
  // Lush open glasshouse with three sentinel turrets, twin spring shafts,
  // and plenty of interconnected routes to weave past incoming fire.
  // -------------------------------------------------------------------------
  {
    id: 10,
    name: 'Crossfire Court',
    chapter: 'Botanical Atrium',
    theme: 'botanical',
    cols: 3,
    rows: 3,
    solved: [
      's10_exit', 's10_high', null,
      's10_w', 's10_center', 's10_e',
      's10_start', 's10_sp', 's10_relic',
    ],
    scrambleFromSolved: ['D', 'L', 'D', 'R', 'U', 'L', 'U', 'L', 'D', 'R', 'R', 'U'],
    parFallback: 12,
    tip: 'Three sentries guard the atrium balconies — mix springs and ladders to stay ahead of their aim.',
    chunks: {
      s10_start: chunk('s10_start', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '.S.LL...',
        '########',
        '########',
      ]),
      s10_sp: chunk('s10_sp', [
        '###..###',
        '#......#',
        '#..C...#',
        '#..==..#',
        '........',
        '...BB...',
        '########',
        '########',
      ], 1),
      s10_relic: chunk('s10_relic', [
        '###LL###',
        '#..LL..#',
        '#...T..#',
        '#..==..#',
        '...LL...',
        '.C.LL...',
        '########',
        '########',
      ], 2),
      s10_w: chunk('s10_w', [
        '###LL###',
        '#..LL..#',
        '#..T...#',
        '#..==..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 3),
      s10_center: chunk('s10_center', [
        '###..###',
        '#..==..#',
        '#......#',
        '#..==..#',
        '........',
        '..^BB^..',
        '###..###',
        '###..###',
      ], 4),
      s10_e: chunk('s10_e', [
        '###LL###',
        '#..LL..#',
        '#...T..#',
        '#..==..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 5),
      s10_high: chunk('s10_high', [
        '########',
        '#......#',
        '#..C...#',
        '#..==..#',
        '........',
        '..^..^..',
        '###==###',
        '###..###',
      ], 6),
      s10_exit: chunk('s10_exit', [
        '########',
        '#......#',
        '#......#',
        '#..==..#',
        '........',
        '.E..^^..',
        '###LL###',
        '###LL###',
      ], 7),
    },
  },

  // -------------------------------------------------------------------------
  // STAGE 11: Belfry Lift (3x3, Clockwork)
  // High-altitude clockwork tower with a brass key, elevated gate, twin
  // sentinel turrets, and multiple lift/spring pathways.
  // -------------------------------------------------------------------------
  {
    id: 11,
    name: 'Belfry Lift',
    chapter: 'Clockwork Vault',
    theme: 'clockwork',
    cols: 3,
    rows: 3,
    solved: [
      's11_key', 's11_lift', 's11_exit',
      's11_start', 's11_gate', 's11_riser',
      's11_b0', 's11_b1', null,
    ],
    scrambleFromSolved: ['L', 'U', 'L', 'D', 'R', 'U', 'R', 'U', 'L', 'D', 'R', 'D'],
    parFallback: 12,
    tip: 'Use the open belfry lift and turrets’ blind spots to recover the key and reach the high exit.',
    chunks: {
      s11_key: chunk('s11_key', [
        '########',
        '#......#',
        '#..C...#',
        '#..==..#',
        '...LL...',
        '.K.LL^..',
        '###LL###',
        '###LL###',
      ]),
      s11_lift: chunk('s11_lift', [
        '###LL###',
        '...LL...',
        '..TLL...',
        '#.===..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 1),
      s11_exit: chunk('s11_exit', [
        '########',
        '......C.',
        '......E.',
        '########',
        '...T....',
        '...==...',
        '###LL###',
        '###LL###',
      ], 2),
      s11_start: chunk('s11_start', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '.S.LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 3),
      s11_gate: chunk('s11_gate', [
        '########',
        '#...D...',
        '#...D...',
        '#...####',
        '....####',
        '..BB####',
        '###..###',
        '###..###',
      ], 4),
      s11_riser: chunk('s11_riser', [
        '###LL###',
        '...LL...',
        '...LL...',
        '###LL###',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 5),
      s11_b0: chunk('s11_b0', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '...LL^..',
        '########',
        '########',
      ], 6),
      s11_b1: chunk('s11_b1', [
        '###..###',
        '#......#',
        '#...T..#',
        '#..==..#',
        '........',
        '..^..C..',
        '########',
        '########',
      ], 7),
    },
  },

  // -------------------------------------------------------------------------
  // STAGE 12: Citadel Core (4x3, Clockwork)
  // Epic 11-chamber finale combining 3 turrets, dual-deck skywalk, brass
  // key vault, elevated gate, twin springs, and fully multi-directional rooms!
  // -------------------------------------------------------------------------
  {
    id: 12,
    name: 'Citadel Core',
    chapter: 'Clockwork Vault',
    theme: 'clockwork',
    cols: 4,
    rows: 3,
    solved: [
      's12_start', 's12_gate', 's12_sky', 's12_exit',
      's12_m0', 's12_m1', 's12_m2', 's12_m3',
      's12_b0', 's12_b1', 's12_b2', null,
    ],
    scrambleFromSolved: ['U', 'L', 'L', 'U', 'R', 'D', 'L', 'D', 'R', 'R', 'U', 'L', 'L', 'D', 'R', 'R'],
    parFallback: 16,
    tip: 'Arrange the citadel wings to weave past three sentries, unlock the skywalk gate, and reach the beacon.',
    chunks: {
      s12_start: chunk('s12_start', [
        '########',
        '#......#',
        '#......#',
        '#..==..#',
        '...LL...',
        '.S.LL...',
        '###LL###',
        '###LL###',
      ]),
      s12_gate: chunk('s12_gate', [
        '########',
        '#...D...',
        '#...D...',
        '#...####',
        '....####',
        '..BB####',
        '###..###',
        '###..###',
      ], 1),
      s12_sky: chunk('s12_sky', [
        '########',
        '....C...',
        '...^....',
        '########',
        '...T....',
        '...==...',
        '###LL###',
        '###LL###',
      ], 2),
      s12_exit: chunk('s12_exit', [
        '########',
        '........',
        '......E.',
        '########',
        '........',
        '...==...',
        '###LL###',
        '###LL###',
      ], 3),
      s12_m0: chunk('s12_m0', [
        '###LL###',
        '#..LL..#',
        '#..T...#',
        '#..==..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 4),
      s12_m1: chunk('s12_m1', [
        '###..###',
        '#..==..#',
        '#......#',
        '#..==..#',
        '........',
        '..^BB^..',
        '###..###',
        '###..###',
      ], 5),
      s12_m2: chunk('s12_m2', [
        '###LL###',
        '#..LL..#',
        '#..==..#',
        '#..LL..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 6),
      s12_m3: chunk('s12_m3', [
        '###..###',
        '#..==..#',
        '#...T..#',
        '#..==..#',
        '........',
        '...^.C..',
        '###LL###',
        '###LL###',
      ], 7),
      s12_b0: chunk('s12_b0', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '.K.LL^..',
        '########',
        '########',
      ], 8),
      s12_b1: chunk('s12_b1', [
        '###..###',
        '#......#',
        '#..C...#',
        '#..==..#',
        '........',
        '..^..^..',
        '########',
        '########',
      ], 9),
      s12_b2: chunk('s12_b2', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '...LL...',
        '########',
        '########',
      ], 10),
    },
  },

  // -------------------------------------------------------------------------
  // STAGE 13: Grand Sovereign (5x5, Clockwork Finale)
  // Massive 24-chamber labyrinth with 8 cross-firing sentinel turrets,
  // twin spring towers, ladder lifts, spike gauntlets, a buried brass key,
  // an elevated locked skywalk gate, and a brutal 54-move scramble!
  // -------------------------------------------------------------------------
  {
    id: 13,
    name: 'Grand Sovereign',
    chapter: 'Clockwork Vault',
    theme: 'clockwork',
    cols: 5,
    rows: 5,
    solved: [
      's13_start', 's13_r0c1', 's13_r0c2', 's13_gate', 's13_exit',
      's13_r1c0', 's13_r1c1', 's13_r1c2', 's13_r1c3', 's13_r1c4',
      's13_r2c0', 's13_r2c1', 's13_r2c2', 's13_r2c3', 's13_r2c4',
      's13_r3c0', 's13_r3c1', 's13_r3c2', 's13_r3c3', 's13_r3c4',
      's13_b0', 's13_b1', 's13_b2', 's13_b3', null,
    ],
    // 64-move backtrack-free legal scramble from empty bay (4,4) -> brutally shuffled 5x5!
    scrambleFromSolved: [
      'L','L','L','U','R','D','R','R','U','U','L','D','L','U','R','R',
      'U','U','L','L','D','R','R','U','L','L','L','L','D','R','R','R',
      'D','L','L','L','D','R','U','U','L','D','R','D','R','U','R','D',
      'R','U','L','U','U','L','L','D','R','U','R','R','D','D','D','D',
    ],
    parFallback: 48,
    tip: 'Final trial: 24 shifting chambers and 8 sentries. Align cover, claim the deep key, and breach the skywalk gate.',
    chunks: {
      // Row 0: Sky Sanctuary
      s13_start: chunk('s13_start', [
        '########',
        '#......#',
        '#......#',
        '#..==..#',
        '...LL...',
        '.S.LL...',
        '###LL###',
        '###LL###',
      ]),
      s13_r0c1: chunk('s13_r0c1', [
        '########',
        '#......#',
        '#..T...#',
        '#..==..#',
        '...LL...',
        '..^LL^..',
        '###LL###',
        '###LL###',
      ], 1),
      s13_r0c2: chunk('s13_r0c2', [
        '########',
        '#..C...#',
        '#......#',
        '#..==..#',
        '...LL...',
        '..^LL^..',
        '###LL###',
        '###LL###',
      ], 2),
      s13_gate: chunk('s13_gate', [
        '########',
        '#...D...',
        '#...D...',
        '#...####',
        '....####',
        '..BB####',
        '###..###',
        '###..###',
      ], 3),
      s13_exit: chunk('s13_exit', [
        '########',
        '........',
        '......E.',
        '########',
        '...T....',
        '...==...',
        '###LL###',
        '###LL###',
      ], 4),

      // Row 1: Upper Ramparts
      s13_r1c0: chunk('s13_r1c0', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '..^LL^..',
        '###LL###',
        '###LL###',
      ], 5),
      s13_r1c1: chunk('s13_r1c1', [
        '###..###',
        '#..==..#',
        '#...T..#',
        '#..==..#',
        '........',
        '..^BB^..',
        '###..###',
        '###..###',
      ], 6),
      s13_r1c2: chunk('s13_r1c2', [
        '###LL###',
        '#..LL..#',
        '#..==..#',
        '#..LL..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 7),
      s13_r1c3: chunk('s13_r1c3', [
        '###..###',
        '#..==..#',
        '#......#',
        '#..==..#',
        '........',
        '..^BB^..',
        '###..###',
        '###..###',
      ], 8),
      s13_r1c4: chunk('s13_r1c4', [
        '###LL###',
        '#..LL..#',
        '#..T...#',
        '#.===..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 9),

      // Row 2: Heart of the Citadel
      s13_r2c0: chunk('s13_r2c0', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '...LL^..',
        '###LL###',
        '###LL###',
      ], 10),
      s13_r2c1: chunk('s13_r2c1', [
        '###..###',
        '#..==..#',
        '#......#',
        '#..==..#',
        '........',
        '..^BB^..',
        '###..###',
        '###..###',
      ], 11),
      s13_r2c2: chunk('s13_r2c2', [
        '###..###',
        '#..C...#',
        '#...T..#',
        '#..==..#',
        '........',
        '..^BB^..',
        '###..###',
        '###..###',
      ], 12),
      s13_r2c3: chunk('s13_r2c3', [
        '###LL###',
        '#..LL..#',
        '#..==..#',
        '#..LL..#',
        '...LL...',
        '..^LL^..',
        '###LL###',
        '###LL###',
      ], 13),
      s13_r2c4: chunk('s13_r2c4', [
        '###LL###',
        '#..LL..#',
        '#..T...#',
        '#.===..#',
        '...LL...',
        '..^LL...',
        '###LL###',
        '###LL###',
      ], 14),

      // Row 3: Lower Foundry
      s13_r3c0: chunk('s13_r3c0', [
        '###LL###',
        '#..LL..#',
        '#...T..#',
        '#..===.#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 15),
      s13_r3c1: chunk('s13_r3c1', [
        '###..###',
        '#..==..#',
        '#......#',
        '#..==..#',
        '........',
        '..^BB^..',
        '###..###',
        '###..###',
      ], 16),
      s13_r3c2: chunk('s13_r3c2', [
        '###LL###',
        '#..LL..#',
        '#..==..#',
        '#..LL..#',
        '...LL...',
        '...LL...',
        '###LL###',
        '###LL###',
      ], 17),
      s13_r3c3: chunk('s13_r3c3', [
        '###LL###',
        '#..LL..#',
        '#..T...#',
        '#.===..#',
        '...LL...',
        '..^LL^..',
        '###LL###',
        '###LL###',
      ], 18),
      s13_r3c4: chunk('s13_r3c4', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '..^LL...',
        '###LL###',
        '###LL###',
      ], 19),

      // Row 4: Abyssal Vaults
      s13_b0: chunk('s13_b0', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '.K^LL^..',
        '########',
        '########',
      ], 20),
      s13_b1: chunk('s13_b1', [
        '###..###',
        '#..==..#',
        '#......#',
        '#..==..#',
        '........',
        '..^..^..',
        '########',
        '########',
      ], 21),
      s13_b2: chunk('s13_b2', [
        '###..###',
        '#..C...#',
        '#......#',
        '#..==..#',
        '........',
        '...BB...',
        '########',
        '########',
      ], 22),
      s13_b3: chunk('s13_b3', [
        '###LL###',
        '#..LL..#',
        '#..LL..#',
        '#..==..#',
        '...LL...',
        '..^LL^..',
        '########',
        '########',
      ], 23),
    },
  },
];

export function getTotalRelics(level: LevelDef): number {
  let count = 0;
  for (const id of level.solved) {
    if (!id) continue;
    const ch = level.chunks[id];
    for (const row of ch.rows) {
      for (const chTile of row) {
        if (chTile === 'C') count++;
      }
    }
  }
  return count;
}

export function getDoorways(chunkDef: ChunkDef) {
  const { rows } = chunkDef;
  const openTop: number[] = [];
  const openBottom: number[] = [];
  const openLeft: number[] = [];
  const openRight: number[] = [];

  for (let c = 0; c < CHUNK_SIZE; c++) {
    if (rows[0][c] !== '#' && rows[0][c] !== 'D') openTop.push(c);
    if (rows[CHUNK_SIZE - 1][c] !== '#' && rows[CHUNK_SIZE - 1][c] !== 'D') openBottom.push(c);
  }
  for (let r = 0; r < CHUNK_SIZE; r++) {
    if (rows[r][0] !== '#' && rows[r][0] !== 'D') openLeft.push(r);
    if (rows[r][CHUNK_SIZE - 1] !== '#' && rows[r][CHUNK_SIZE - 1] !== 'D') openRight.push(r);
  }
  return { openTop, openBottom, openLeft, openRight };
}

export function findAlignedSeamPairs(
  board: (string | null)[],
  cols: number,
  rows: number,
  chunks: Record<string, ChunkDef>
): Array<{ r1: number; c1: number; r2: number; c2: number; dir: 'H' | 'V'; slots: number[] }> {
  const pairs: Array<{ r1: number; c1: number; r2: number; c2: number; dir: 'H' | 'V'; slots: number[] }> = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = board[r * cols + c];
      if (!id) continue;
      const a = chunks[id];

      // Right neighbor
      if (c + 1 < cols) {
        const bid = board[r * cols + c + 1];
        if (bid) {
          const b = chunks[bid];
          const slots: number[] = [];
          for (let tr = 0; tr < CHUNK_SIZE; tr++) {
            const ca = a.rows[tr][CHUNK_SIZE - 1];
            const cb = b.rows[tr][0];
            if (ca !== '#' && cb !== '#') {
              slots.push(tr);
            }
          }
          if (slots.length > 0) {
            pairs.push({ r1: r, c1: c, r2: r, c2: c + 1, dir: 'H', slots });
          }
        }
      }

      // Bottom neighbor
      if (r + 1 < rows) {
        const bid = board[(r + 1) * cols + c];
        if (bid) {
          const b = chunks[bid];
          const slots: number[] = [];
          for (let tc = 0; tc < CHUNK_SIZE; tc++) {
            const ca = a.rows[CHUNK_SIZE - 1][tc];
            const cb = b.rows[0][tc];
            if (ca !== '#' && cb !== '#') {
              slots.push(tc);
            }
          }
          if (slots.length > 0) {
            pairs.push({ r1: r, c1: c, r2: r + 1, c2: c, dir: 'V', slots });
          }
        }
      }
    }
  }

  return pairs;
}

/**
 * Find matching open outer-border doorways that loop Pac-Man style
 * from Left <-> Right or Top <-> Bottom!
 */
export function findWrappedEdgePairs(
  board: (string | null)[],
  cols: number,
  rows: number,
  chunks: Record<string, ChunkDef>
): Array<{ dir: 'H' | 'V'; index: number; slots: number[] }> {
  const wraps: Array<{ dir: 'H' | 'V'; index: number; slots: number[] }> = [];

  // Horizontal wrap (col 0 <-> col cols-1 for each grid row)
  if (cols >= 2) {
    for (let r = 0; r < rows; r++) {
      const leftId = board[r * cols];
      const rightId = board[r * cols + cols - 1];
      if (!leftId || !rightId) continue;
      const a = chunks[leftId];
      const b = chunks[rightId];
      const slots: number[] = [];
      for (let tr = 0; tr < CHUNK_SIZE; tr++) {
        if (a.rows[tr][0] !== '#' && b.rows[tr][CHUNK_SIZE - 1] !== '#') {
          slots.push(tr);
        }
      }
      if (slots.length > 0) {
        wraps.push({ dir: 'H', index: r, slots });
      }
    }
  }

  // Vertical wrap (row 0 <-> row rows-1 for each grid col)
  if (rows >= 2) {
    for (let c = 0; c < cols; c++) {
      const topId = board[c];
      const botId = board[(rows - 1) * cols + c];
      if (!topId || !botId) continue;
      const a = chunks[topId];
      const b = chunks[botId];
      const slots: number[] = [];
      for (let tc = 0; tc < CHUNK_SIZE; tc++) {
        if (a.rows[0][tc] !== '#' && b.rows[CHUNK_SIZE - 1][tc] !== '#') {
          slots.push(tc);
        }
      }
      if (slots.length > 0) {
        wraps.push({ dir: 'V', index: c, slots });
      }
    }
  }

  return wraps;
}

