global.window = {};
require('../play/defense.js');
const rules = window.DuckRules;
const seeds = require('./seeds.json');

function blockedPairs(board) {
    let count = 0;
    board.grid.forEach((row,y) => row.forEach((duck,x) => {
        if (!duck || duck.mascot) return;
        const ray = rules.path(board.cols,board.rows,x,y,rules.exitDir(duck));
        count += ray.filter(([cx,cy]) => board.grid[cy][cx]).length;
    }));
    return count;
}

// Extra ducks must have an immediately clear, unlocked exit. Removing them
// in reverse insertion order restores the original solvable layout.
function fillToTarget(board,target) {
    let score = blockedPairs(board);
    while (score < target) {
        let best;
        board.grid.forEach((row,y) => row.forEach((duck,x) => {
            if (duck) return;
            for (const dir of Object.keys(rules.DIRS)) {
                row[x] = {dir};
                if (!rules.blocker(board,x,y)) {
                    const next = blockedPairs(board);
                    if (next>score && Math.abs(next-target)<Math.abs(score-target)
                        && (!best || Math.abs(next-target)<Math.abs(best.next-target))) best={x,y,dir,next};
                }
                row[x] = null;
            }
        }));
        if (!best) break;
        board.grid[best.y][best.x] = {dir:best.dir};
        score = best.next;
    }
}
const levels = seeds.map((seed,i) => {
    const target = Math.round(blockedPairs(rules.generate(i+1))*1.20);
    const board = rules.generate(i+1,true,seed);
    fillToTarget(board,target);
    return board;
});
if (process.argv.includes('--metrics')) {
    console.log(JSON.stringify(levels.map((b,i)=>[blockedPairs(rules.generate(i+1)),blockedPairs(b)])));
} else {
    process.stdout.write(JSON.stringify(levels));
}
