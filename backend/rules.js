// Puzzle rules and level generator for "เป็ดหัวหม้อ".
// (The file keeps the name defense.js because the installed Android shell requires it in every patch.)
const rules = (function () {
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const DIR_NAMES = Object.keys(DIRS);

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Cells a duck at (x,y) walks over on its way out, in order.
  function path(cols, rows, x, y, dir) {
    const [dx, dy] = DIRS[dir];
    const cells = [];
    for (let cx = x + dx, cy = y + dy; cx >= 0 && cy >= 0 && cx < cols && cy < rows; cx += dx, cy += dy) cells.push([cx, cy]);
    return cells;
  }

  function size(level) {
    return { cols: Math.min(4 + Math.floor(level / 4), 8), rows: Math.min(4 + Math.floor(level / 3), 11) };
  }

  // Build a level backwards from an empty nest: each duck is placed only where its way out is
  // still empty, so taking them away in the reverse order always works. Every level is solvable.
  function openNest(level) {
    const { cols, rows } = size(level);
    const rand = rng(level * 9973 + 7);
    const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
    const mx = Math.floor((cols - 1) / 2), my = Math.floor((rows - 1) / 2);
    grid[my][mx] = { mascot: true, dir: DIR_NAMES[Math.floor(rand() * 4)] };
    const target = Math.round(cols * rows * Math.min(0.55 + level * 0.03, 0.9));
    let placed = 0;
    for (let tries = 0; tries < 4000 && placed < target; tries++) {
      const x = Math.floor(rand() * cols), y = Math.floor(rand() * rows);
      if (grid[y][x]) continue;
      const options = DIR_NAMES.filter(d => path(cols, rows, x, y, d).every(([cx, cy]) => !grid[cy][cx]));
      if (!options.length) continue;
      // Later levels favour long ways out, so fewer ducks are free at the start.
      const longest = options.reduce((a, d) => path(cols, rows, x, y, d).length > path(cols, rows, x, y, a).length ? d : a);
      const dir = rand() < Math.min(0.3 + level * 0.04, 0.85) ? longest : options[Math.floor(rand() * options.length)];
      grid[y][x] = { dir };
      placed++;
    }
    return { level, cols, rows, grid };
  }

  function shuffledLanes(length, rand) {
    const lanes = Array.from({ length }, (_, i) => i);
    for (let i = length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }
    return lanes;
  }

  function hasExit(board, x, y, dir) {
    if (!board.gates) return true;
    return board.gates[dir].includes(DIRS[dir][0] ? y : x);
  }

  function gatedNest(level, rand) {
    const { cols, rows } = size(level);
    const gates = { up: [], down: [], left: [], right: [] };
    const mx = Math.floor(cols / 2), my = Math.floor(rows / 2);
    // At least one open lane crosses the parent's cell.
    const rowOrder = [my, ...shuffledLanes(rows, rand).filter(y => y !== my)];
    const colOrder = shuffledLanes(cols, rand);
    const fraction = 0.42 + 0.36 / (1 + level / 9);
    for (const y of rowOrder.slice(0, Math.ceil(rows * fraction))) {
      gates[rand() < 0.5 ? 'left' : 'right'].push(y);
    }
    for (const x of colOrder.slice(0, Math.ceil(cols * fraction))) {
      gates[rand() < 0.5 ? 'up' : 'down'].push(x);
    }
    const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
    const board = { level, cols, rows, grid, gates };
    const cells = [];
    const occupied = new Set([my * cols + mx]);
    const density = Math.min(0.98, 0.59 + 0.018 * level);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const routes = DIR_NAMES.filter(dir => hasExit(board, x, y, dir));
      if (x === mx && y === my) {
        grid[y][x] = { mascot: true, dir: routes[0] };
      } else if (routes.length && rand() < density) {
        const id = y * cols + x;
        occupied.add(id);
        cells.push({ x, y, id, routes: routes.map(dir => ({
          dir, lane: path(cols, rows, x, y, dir).map(([cx, cy]) => cy * cols + cx)
        })) });
      }
    }

    // Peel ducks off towards real gates. Prefer exits that depend on earlier moves.
    // Only moves in this solution get copied onto the board.
    const depths = new Uint16Array(rows * cols);
    let longestChain = 0, placed = 0, freeAtStart = 0;
    while (cells.length) {
      let best = null, bestScore = -1;
      for (let i = 0; i < cells.length; i++) {
        for (const route of cells[i].routes) {
          if (route.lane.some(id => occupied.has(id))) continue;
          let depth = 0;
          for (const id of route.lane) depth = Math.max(depth, depths[id]);
          const score = rand() * (2 + 30 / (level + 1)) + depth + route.lane.length * 0.1;
          if (score > bestScore) { bestScore = score; best = { i, dir: route.dir, depth }; }
        }
      }
      if (!best) break;
      const cell = cells.splice(best.i, 1)[0];
      grid[cell.y][cell.x] = { dir: best.dir, order: placed };
      depths[cell.id] = best.depth + 1;
      occupied.delete(cell.id);
      longestChain = Math.max(longestChain, depths[cell.id]);
      placed++;
      if (!best.depth) freeAtStart++;
    }
    return { board, score: placed + longestChain * 2 - freeAtStart };
  }

  const laneOf = (x, y, dir) => DIRS[dir][0] ? y : x;

  // Treat each occupied cell on an exit lane as a prerequisite. A key can only
  // be carried by a duck that can already escape while its own gate is closed.
  function addLocks(board) {
    const nodes = [], byCell = new Map(), gates = new Map();
    board.grid.forEach((row,y) => row.forEach((duck,x) => {
      if (!duck || duck.mascot) return;
      const lane = laneOf(x,y,duck.dir), gate = duck.dir + lane;
      const node = {x,y,duck,gate,needs:[]};
      nodes.push(node); byCell.set(y*board.cols+x,node);
      if (!gates.has(gate)) gates.set(gate,{dir:duck.dir,lane,users:[]});
      gates.get(gate).users.push(node);
    }));
    for (const node of nodes) {
      for (const [x,y] of path(board.cols,board.rows,node.x,node.y,node.duck.dir)) {
        const other = byCell.get(y*board.cols+x);
        if (other) node.needs.push(other);
      }
    }
    function depths(closedGate) {
      const memo = new Map();
      function depth(node) {
        if (!memo.has(node)) {
          const value = node.gate === closedGate ? Infinity : 1+Math.max(0,...node.needs.map(depth));
          memo.set(node,value);
        }
        return memo.get(node);
      }
      nodes.forEach(depth);
      return memo;
    }
    board.locks = [];
    const count = board.level < 16 ? 1 : 2;
    for (let i=0; i<count; i++) {
      const open = depths(null);
      const targetDepth = Math.min(13, 3+Math.floor((board.level-10)/2)+i*3);
      let best = null;
      for (const [gate,entry] of gates) {
        if (entry.lock) continue;
        const earliest = Math.min(...entry.users.map(node => open.get(node)));
        const closed = depths(gate);
        for (const key of nodes) {
          const d = closed.get(key);
          if (!Number.isFinite(d) || key.duck.key !== undefined) continue;
          // Prefer an early exit held shut until a short, readable sequence releases it.
          const chained = board.locks.length && key.gate === board.locks[0].gate;
          const score = Math.min(d-earliest,5)*2 - Math.abs(d-targetDepth)*2
            - earliest + Math.min(entry.users.length,4) + (chained ? 6 : 0);
          if (!best || score > best.score) best = {key,gate,entry,score};
        }
      }
      if (!best) break;
      const {key,gate,entry} = best;
      const lock = {id:i, gate, dir:entry.dir, lane:entry.lane, x:key.x, y:key.y};
      entry.lock = lock; key.duck.key = i; board.locks.push(lock);
      for (const node of entry.users) node.needs.push(key);
    }
  }

  // Clockwise turn: up -> right -> down -> left.
  const CW = { up: 'right', right: 'down', down: 'left', left: 'up' };
  const CCW = { right: 'up', down: 'right', left: 'down', up: 'left' };
  // A stubborn duck faces one way but turns clockwise before it runs.
  const exitDir = duck => duck.stubborn ? CW[duck.dir] : duck.dir;

  // Special ducks, added after the layout so every level keeps its solution:
  //   sleepy   - the first tap only wakes it
  //   stubborn - drawn turned back a quarter; it turns clockwise, then runs
  //   egg      - blocks like a duck and hatches once all four neighbours are empty.
  //              Only ducks whose neighbours all leave earlier in the solution become eggs.
  function decorate(board) {
    const { level, cols, rows, grid } = board;
    if (level < 13) return;
    const rand = rng(level * 7919 + 3);
    const pool = [];
    grid.forEach((row, y) => row.forEach((duck, x) => {
      if (duck && !duck.mascot && duck.key === undefined) pool.push({ duck, x, y });
    }));
    const take = (count, ok) => {
      for (let n = 0; n < count; n++) {
        const options = pool.filter(c => !c.used && ok(c));
        if (!options.length) return;
        const pick = options[Math.floor(rand() * options.length)];
        pick.used = true;
        options.length = 0;
        return pick;
      }
    };
    const pickMany = (count, ok, apply) => { for (let n = 0; n < count; n++) { const c = take(1, ok); if (!c) return; apply(c); } };
    if (level >= 24) {
      pickMany(Math.min(1 + Math.floor((level - 24) / 8), 3), ({ duck, x, y }) =>
        duck.order !== undefined && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => {
          const n = grid[y + dy]?.[x + dx];
          return !n || (!n.mascot && n.order !== undefined && n.order < duck.order && !n.egg);
        }), ({ duck }) => { duck.egg = true; });
    }
    if (level >= 18) {
      pickMany(Math.min(1 + Math.floor((level - 18) / 6), 4), c => !c.duck.egg,
        ({ duck }) => { duck.stubborn = true; duck.dir = CCW[duck.dir]; });
    }
    pickMany(Math.min(1 + Math.floor((level - 13) / 6), 4), c => !c.duck.egg && !c.duck.stubborn,
      ({ duck }) => { duck.sleepy = true; });
  }

  function hatchable(board, x, y) {
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => !board.grid[y + dy]?.[x + dx]);
  }

  function closedLock(board, dir, lane) {
    return board.locks?.find(lock => lock.dir === dir && lock.lane === lane
      && board.grid[lock.y][lock.x]);
  }

  function generate(level, useLocks = true) {
    if (level <= 2) return openNest(level);
    const rand = rng(level * 9973 + 19);
    let best = gatedNest(level, rand);
    const variants = Math.min(8, 2 + Math.floor(level / 7));
    for (let n = 1; n < variants; n++) {
      const candidate = gatedNest(level, rand);
      if (candidate.score > best.score) best = candidate;
    }
    if (useLocks && level >= 10) addLocks(best.board);
    if (useLocks) decorate(best.board);
    return best.board;
  }

  // Returns null if the duck can walk out, or the first cell that blocks it.
  function blocker(board, x, y) {
    const duck = board.grid[y][x], dir = exitDir(duck);
    if (duck.egg) return [x, y];
    for (const [cx, cy] of path(board.cols, board.rows, x, y, dir)) if (board.grid[cy][cx]) return [cx, cy];
    if (!hasExit(board, x, y, dir) || closedLock(board,dir,laneOf(x,y,dir))) {
      const [dx, dy] = DIRS[dir];
      return [dx ? (dx > 0 ? board.cols : -1) : x, dy ? (dy > 0 ? board.rows : -1) : y];
    }
    return null;
  }

  function ducklingsLeft(board) {
    let n = 0;
    for (const row of board.grid) for (const d of row) if (d && !d.mascot) n++;
    return n;
  }

  function freeDuck(board) {
    for (let y = 0; y < board.rows; y++) for (let x = 0; x < board.cols; x++) {
      const d = board.grid[y][x];
      if (d && !d.mascot && !d.egg && !blocker(board, x, y)) return [x, y];
    }
    for (let y = 0; y < board.rows; y++) for (let x = 0; x < board.cols; x++) if (board.grid[y][x] && !board.grid[y][x].egg) return [x, y];
    return null;
  }

  function stars(bumps) { return bumps === 0 ? 3 : bumps <= 2 ? 2 : 1; }

  return { DIRS, CW, exitDir, hatchable, hasExit, closedLock, path, generate, blocker, ducklingsLeft, freeDuck, stars };
})();

// Reconstruct a checkpoint using the same deterministic board on the server and client.
function replayPotDuck(rules, level, moves) {
  if (!Array.isArray(moves) || moves.length > 256) throw Error('Invalid move history');
  const board = rules.generate(level, true);
  const removed = [], awake = [], turned = [];
  let hearts = 3, bumps = 0, won = false;
  for (const id of moves) {
    if (id === -1 && hearts === 0 && !won) { hearts = 2; continue; }
    if (!Number.isSafeInteger(id) || id < 0 || id >= board.cols * board.rows || !hearts || won)
      throw Error('Invalid move');
    const y = Math.floor(id / board.cols), x = id % board.cols;
    const duck = board.grid[y][x];
    if (!duck || duck.egg) throw Error('Invalid duck');
    if (duck.mascot && rules.ducklingsLeft(board)) { hearts--; bumps++; continue; }
    if (duck.sleepy) { duck.sleepy = false; awake.push(id); continue; }
    if (duck.stubborn) {
      duck.stubborn = false;
      duck.dir = rules.CW[duck.dir];
      turned.push(id);
    }
    if (rules.blocker(board,x,y)) { hearts--; bumps++; continue; }
    board.grid[y][x] = null;
    removed.push(id);
    if (duck.mascot) { won = true; continue; }
    board.grid.forEach((row, cy) => row.forEach((cell, cx) => {
      if (cell?.egg && rules.hatchable(board,cx,cy)) cell.egg = false;
    }));
  }
  return {won, nest: {v:2, level, keyGates:true, hearts, bumps, removed, awake, turned}};
}

export {rules,replayPotDuck};
