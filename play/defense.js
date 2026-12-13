// Puzzle rules and level generator for "เป็ดหัวหม้อ".
// (The file keeps the name defense.js because the installed Android shell requires it in every patch.)
(function () {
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
  function generate(level) {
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

  // Returns null if the duck can walk out, or the first cell that blocks it.
  function blocker(board, x, y) {
    const duck = board.grid[y][x];
    for (const [cx, cy] of path(board.cols, board.rows, x, y, duck.dir)) if (board.grid[cy][cx]) return [cx, cy];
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
      if (d && !d.mascot && !blocker(board, x, y)) return [x, y];
    }
    for (let y = 0; y < board.rows; y++) for (let x = 0; x < board.cols; x++) if (board.grid[y][x]) return [x, y];
    return null;
  }

  function stars(bumps) { return bumps === 0 ? 3 : bumps <= 2 ? 2 : 1; }

  window.DuckRules = { DIRS, path, generate, blocker, ducklingsLeft, freeDuck, stars };
})();
