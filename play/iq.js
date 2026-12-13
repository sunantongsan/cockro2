(() => {
  const $ = id => document.getElementById(id);
  // Rows run north to south. T is the lost duck, P holds the lily latch, B is the barrier.
  const map = ['L...RD', '..R.U.', 'L..U..', 'T.UBD.', '.P.R..', '....L.'];
  const directions = {L:'left', R:'right', U:'up', D:'down', T:'right', P:'down'};
  const angles = {down:0, left:90, up:180, right:270};
  const names = {down:'ลง',left:'ซ้าย',up:'ขึ้น',right:'ขวา'};
  const arrows = {down:'↓',left:'←',up:'↑',right:'→'};
  const gates = {left:[0,2,5], right:[0,1,3,4], up:[2,3,4], down:[1,4,5]};
  const minimum = 9;
  let board, cells, latch, taps, finished, generation = 0;

  function cellAt(x,y) { return cells[y * board.cols + x]; }
  function note(text) { $('rescueNote').textContent = text; }

  function start() {
    generation++; taps = 0; finished = false;
    board = {cols:map[0].length, rows:map.length, gates, grid:[]};
    cells = []; $('rescueBoard').replaceChildren(); $('rescueResult').hidden = true;
    $('rescueCount').textContent = '0 แตะ';
    note('เป็ดเดินตามลูกศร • ปล่อยเป็ดบนใบบัวเพื่อเปิดประตูไม้');
    map.forEach((row,y) => {
      const ducks = []; board.grid.push(ducks);
      [...row].forEach((symbol,x) => {
        const cell = document.createElement('div'); cell.className = 'rescueCell';
        if (!y && !gates.up.includes(x)) cell.classList.add('railN');
        if (y === board.rows-1 && !gates.down.includes(x)) cell.classList.add('railS');
        if (!x && !gates.left.includes(y)) cell.classList.add('railW');
        if (x === board.cols-1 && !gates.right.includes(y)) cell.classList.add('railE');
        cells.push(cell); $('rescueBoard').append(cell);
        if (symbol === 'B') {
          ducks.push({barrier:true}); latch = [x,y]; cell.classList.add('latch');
          cell.setAttribute('aria-label','ประตูไม้'); return;
        }
        const dir = directions[symbol];
        if (!dir) { ducks.push(null); return; }
        const duck = {dir, target:symbol === 'T', switchDuck:symbol === 'P'};
        ducks.push(duck);
        if (duck.switchDuck) cell.classList.add('lily');
        const button = document.createElement('button');
        button.className = 'rescueDuck'; button.dataset.x = x; button.dataset.y = y;
        button.setAttribute('aria-label', (duck.target ? 'ลูกเป็ดโบฟ้า' : duck.switchDuck ? 'เป็ดบนใบบัว' : 'เป็ด') + ' หัน' + names[dir]);
        button.style.setProperty('--heading', angles[dir] + 'deg');
        const bird = document.createElement('span'); bird.className = 'bird';
        if (duck.target) bird.classList.add('bow');
        const arrow = document.createElement('span'); arrow.className = 'heading ' + dir; arrow.textContent = arrows[dir];
        button.append(bird,arrow); button.onclick = () => move(x,y,button);
        cell.append(button);
      });
    });
  }

  function move(x,y,button) {
    const duck = board.grid[y][x];
    if (!duck || finished) return;
    const rules = window.DuckRules;
    if (window.PotDuckTouch) window.PotDuckTouch.tap();
    taps++; $('rescueCount').textContent = taps + ' แตะ';
    const blocked = rules.blocker(board,x,y);
    if (blocked) {
      const [bx,by] = blocked;
      const blocker = cellAt(bx,by);
      note(board.grid[by]?.[bx]?.barrier ? 'ประตูไม้ยังปิดอยู่' : 'มีเป็ดขวางทางอยู่');
      if (blocker) blocker.animate([{backgroundColor:'#ffd688aa'},{backgroundColor:'transparent'}],360);
      button.animate([{transform:'translateX(0)'},{transform:'translateX(-3px)'},{transform:'translateX(3px)'},{transform:'translateX(0)'}],180);
      return;
    }
    board.grid[y][x] = null;
    button.disabled = true;
    if (duck.switchDuck) {
      const [lx,ly] = latch; board.grid[ly][lx] = null;
      cellAt(lx,ly).classList.remove('latch');
      cellAt(x,y).classList.add('released'); note('ประตูไม้เปิดแล้ว');
    } else note(duck.target ? 'กลับถึงแม่แล้ว' : 'เปิดทางแล้ว');
    const [dx,dy] = rules.DIRS[duck.dir];
    const distance = rules.path(board.cols,board.rows,x,y,duck.dir).length + 1;
    const stamp = generation;
    if (duck.target) finished = true;
    button.style.zIndex = '3';
    const trip = button.animate([
      {transform:'scale(1)',opacity:1},
      {transform:'scale(.90,1.06)',opacity:1,offset:.14},
      {transform:'translate('+dx*distance*100+'%,'+dy*distance*100+'%)',opacity:0.1}
    ], {duration:200 + 55*distance,easing:'ease-in',fill:'forwards'});
    trip.onfinish = () => {
      button.remove(); trip.cancel();
      if (duck.target && stamp === generation) {
        $('rescueResult').hidden = false;
        $('rescueScore').textContent = 'คุณใช้ ' + taps + ' แตะ · ทางสั้นที่สุด ' + minimum + ' แตะ';
      }
    };
  }

  $('playIQ').onclick = () => { $('modeHome').hidden = true; $('iqPage').hidden = false; start(); };
  $('rescueRestart').onclick = start;
  $('iqBack').onclick = () => { generation++; $('iqPage').hidden = true; $('modeHome').hidden = false; };
})();
