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
