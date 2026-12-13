// The installed Android patcher requires this entry filename.
(() => {
  const steps = [[0,-1],[1,0],[0,1],[-1,0]];
  const opposite = dir => (dir + 2) % 4;
  function direction(a, b, size) {
    return steps.findIndex(([x,y]) => a % size + x === b % size && Math.floor(a/size) + y === Math.floor(b/size));
  }
  function random(seed) {
    return () => { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  }
  function neighbour(id, dir, n) {
    const [dx,dy] = steps[dir], x = id % n + dx, y = Math.floor(id/n) + dy;
    return x < 0 || x >= n || y < 0 || y >= n ? -1 : x + y*n;
  }
  function walk(n, length, rand) {
    // Keep the best walk if random routes end in a cul-de-sac.
    let longest = [];
    for (let attempt=0; attempt<50; attempt++) {
      let path = [Math.floor(rand()*n)*n], prev = -1;
      while (path.length < length) {
        const last = path[path.length-1];
        const options = [0,1,2,3].filter(dir => {
          const id = neighbour(last,dir,n);
          return id >= 0 && !path.includes(id);
        });
        if (!options.length) break;
        const bends = options.filter(dir => dir !== prev);
        const pool = bends.length && rand()<.6 ? bends : options;
        prev = pool[Math.floor(rand()*pool.length)];
        path.push(neighbour(last,prev,n));
      }
      if (path.length >= length) return path;
      if (path.length > longest.length) longest = path;
    }
    return longest;
  }
  function generate(level) {
    const rand = random((level * 7919) ^ 0xadee);
    const dual = level >= 6 && level % 2 === 0;
    const n = level === 1 ? 4 : level < 6 ? 5 : level < 14 ? 6 : 7;
    let routes;
    if (level === 1) routes = [[8,9,5,6,2,3]];
    else if (!dual) routes = [walk(n, Math.min(n*n-4, 6+Math.floor(level/2)),rand)];
    else {
      // Orthogonal tracks share a four-way crossing. Corners vary on both banks.
      const c = 2+Math.floor(rand()*(n-4)), r = 2+Math.floor(rand()*(n-4));
      const id = (x,y) => x+y*n;
      const horizontal=[id(0,r-1),id(1,r-1),id(1,r)];
      for(let x=2;x<n-1;x++) horizontal.push(id(x,r));
      horizontal.push(id(n-2,r+1),id(n-1,r+1));
      const vertical=[id(c+1,0),id(c+1,1),id(c,1)];
      for(let y=2;y<n-1;y++) vertical.push(id(c,y));
      vertical.push(id(c-1,n-2),id(c-1,n-1));
      // At the outer bends keep one tile between the two paths.
      if (horizontal.some(a=>a!==id(c,r) && vertical.includes(a))) {
        horizontal.splice(0,horizontal.length,...Array.from({length:n},(_,x)=>id(x,r)));
      }
      routes=[horizontal,vertical];
      if(rand()<.5) routes[0].reverse();
      if(rand()<.5) routes[1].reverse();
      const turns=Math.floor(rand()*4);
      routes=routes.map(path=>path.map(pos=>{
        let x=pos%n,y=Math.floor(pos/n);
        for(let i=0;i<turns;i++) [x,y]=[n-1-y,x];
        return id(x,y);
      }));
    }
    const tiles = Array(n*n).fill(null);
    routes.forEach((path,color) => path.forEach((id,i) => {
      if (tiles[id]) {tiles[id]={kind:'cross'};return;}
      if (!i) {tiles[id]={kind:'start',color,dir:direction(id,path[1],n)};return;}
      if (i===path.length-1) {tiles[id]={kind:'nest',color};return;}
      const a=direction(id,path[i-1],n), b=direction(id,path[i+1],n);
      const line=opposite(a)===b, period=line?2:4;
      const solved=line ? a%2 : ((a+1)%4===b ? a : b);
      tiles[id]={kind:line?'line':'bend',period,solved,initial:solved};
    }));
    const bridges=tiles.filter(t=>t&&t.period);
    for(let i=bridges.length-1;i>0;i--){
      const j=Math.floor(rand()*(i+1)); [bridges[i],bridges[j]]=[bridges[j],bridges[i]];
    }
    const scrambled=Math.min(bridges.length,level===1?2:level+1);
    bridges.slice(0,scrambled).forEach(t=>{
      t.initial=(t.solved+t.period-1-Math.floor(rand()*(level===1?1:t.period-1)))%t.period;
    });
    const board={n,tiles,routes};
    const initial=tiles.map(t=>t?.initial||0);
    if(routes.every((_,i)=>trace(board,initial,i).ok)){
      const first=routes[0][1], tile=tiles[first], incoming=direction(first,routes[0][0],n);
      do {tile.initial=(tile.initial+1)%tile.period;}
      while(tile.initial===incoming || (tile.initial+(tile.kind==='line'?2:1))%4===incoming);
    }
    return board;
  }
  function trace(board, turns, color) {
    const start=board.routes[color][0], path=[start], visited=new Set();
    let id=start, dir=board.tiles[start].dir;
    while (!visited.has(id*4+dir)) {
      visited.add(id*4+dir);
      const next=neighbour(id,dir,board.n), tile=board.tiles[next];
      if (!tile) break;
      if (tile.kind==='nest') return {path:[...path,next],ok:tile.color===color,stop:next};
      if (tile.kind==='start') break;
      if (tile.kind!=='cross') {
        const a=turns[next]%tile.period,b=(a+(tile.kind==='line'?2:1))%4, enter=opposite(dir);
        if (enter!==a && enter!==b) return {path,ok:false,stop:next};
        dir=enter===a?b:a;
      }
      path.push(next); id=next;
    }
    return {path,ok:false,stop:id};
  }
  // Compare against the clockwise turns needed to build the successful routes actually used.
  function report(board,turns,rotations,misses,hints,trips) {
    const used=new Set(trips.flatMap(t=>t.path));
    let necessary=0;
    for (const id of used) {
      const t=board.tiles[id];
      if (t.period) necessary+=(turns[id]-t.initial+t.period)%t.period;
    }
    const extra=Math.max(0,rotations-necessary);
    return {score:Math.max(0,100-Math.min(40,misses*10)-Math.min(30,extra*3)-Math.min(30,hints*10)),extra};
  }
  window.BridgeRules={generate,trace,report,direction};
})();
