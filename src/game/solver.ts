/**
 * Fast A* / BFS sliding-puzzle solver for Wayframe.
 * Computes exact minimum slide distance (for 3x2 / 3x3 boards) and
 * a reliable next-move hint (including fast weighted A* for the 4x3 finale).
 */

interface SearchNode {
  key: string;
  board: (string | null)[];
  emptyIdx: number;
  g: number;
  f: number;
  firstMoveIdx: number; // board index of the chunk slid FIRST from the start state
}

function manhattanHeuristic(
  board: (string | null)[],
  goalPos: Map<string, { r: number; c: number }>,
  cols: number
): number {
  let h = 0;
  for (let i = 0; i < board.length; i++) {
    const id = board[i];
    if (!id) continue;
    const goal = goalPos.get(id);
    if (!goal) continue;
    const r = Math.floor(i / cols);
    const c = i % cols;
    h += Math.abs(r - goal.r) + Math.abs(c - goal.c);
  }
  return h;
}

function encode(board: (string | null)[]): string {
  return board.map((x) => x ?? '_').join(',');
}

/**
 * Returns the optimal distance and the board index of the chunk to slide next.
 * Uses exact A* (weight = 1) for boards <= 9 cells, and slight weight (1.5)
 * with a node cap for the 4x3 finale so it always returns instantly (<15ms).
 */
export function solveSlidingHint(
  current: (string | null)[],
  solved: (string | null)[],
  cols: number,
  rows: number
): { distance: number | null; hintChunkIdx: number | null } {
  const startKey = encode(current);
  const goalKey = encode(solved);
  if (startKey === goalKey) {
    return { distance: 0, hintChunkIdx: null };
  }

  const goalPos = new Map<string, { r: number; c: number }>();
  for (let i = 0; i < solved.length; i++) {
    const id = solved[i];
    if (id) goalPos.set(id, { r: Math.floor(i / cols), c: i % cols });
  }

  const cellCount = cols * rows;
  const isSmall = cellCount <= 9;
  const isHuge = cellCount >= 20;
  const weight = isSmall ? 1.0 : isHuge ? 2.5 : 1.65;
  const maxExpansions = isSmall ? 18000 : isHuge ? 4200 : 12000;

  const startEmpty = current.indexOf(null);
  const h0 = manhattanHeuristic(current, goalPos, cols);
  const open: SearchNode[] = [
    {
      key: startKey,
      board: [...current],
      emptyIdx: startEmpty,
      g: 0,
      f: h0 * weight,
      firstMoveIdx: -1,
    },
  ];
  const bestG = new Map<string, number>([[startKey, 0]]);

  // Simple binary-like min selection (open list stays modest for puzzle sizes)
  const popMin = (): SearchNode => {
    let minI = 0;
    let minF = open[0].f;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < minF) {
        minF = open[i].f;
        minI = i;
      }
    }
    const node = open[minI];
    open[minI] = open[open.length - 1];
    open.pop();
    return node;
  };

  let expansions = 0;
  let closestNode: SearchNode = open[0];
  let closestH = h0;

  const deltas = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  while (open.length > 0 && expansions < maxExpansions) {
    const curr = popMin();
    const prevBest = bestG.get(curr.key);
    if (prevBest !== undefined && curr.g > prevBest) continue;

    if (curr.key === goalKey) {
      return {
        distance: curr.g,
        hintChunkIdx: curr.firstMoveIdx === -1 ? null : curr.firstMoveIdx,
      };
    }

    expansions++;
    const er = Math.floor(curr.emptyIdx / cols);
    const ec = curr.emptyIdx % cols;

    for (const [dr, dc] of deltas) {
      const nr = er + dr;
      const nc = ec + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nIdx = nr * cols + nc;

      const nextBoard = [...curr.board];
      nextBoard[curr.emptyIdx] = nextBoard[nIdx];
      nextBoard[nIdx] = null;
      const nKey = encode(nextBoard);
      const ng = curr.g + 1;

      const known = bestG.get(nKey);
      if (known !== undefined && ng >= known) continue;
      bestG.set(nKey, ng);

      const h = manhattanHeuristic(nextBoard, goalPos, cols);
      const firstMoveIdx = curr.firstMoveIdx === -1 ? nIdx : curr.firstMoveIdx;
      const node: SearchNode = {
        key: nKey,
        board: nextBoard,
        emptyIdx: nIdx,
        g: ng,
        f: ng + h * weight,
        firstMoveIdx,
      };
      if (h < closestH || (h === closestH && ng < closestNode.g)) {
        closestH = h;
        closestNode = node;
      }
      open.push(node);
    }
  }

  return {
    distance: null,
    hintChunkIdx: closestNode.firstMoveIdx === -1 ? null : closestNode.firstMoveIdx,
  };
}
