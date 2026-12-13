(function () {
  const R = window.DuckRules;
  const $ = id => document.getElementById(id);
  const canvas = $('board'), ctx = canvas.getContext('2d');
  const KEY = 'potduck.v1';
  const ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

  const duckSprites = new Image();
  duckSprites.src = 'ducks.webp';
  const spriteSize = 256;

  let save = { level: 1, sound: true, stars: {} };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };

  let board, bumps, leaving, effects, hint, done, cell, ox, oy, W, H, tut = null;

  let hearts = 3, rewardRequest = 0, pendingReward = 0;

  // ---------- sound (synthesised, no files) ----------
  let audio;
  function tone(freq, end, dur, type, vol, delay) {
    if (!save.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime + (delay || 0);
      const o = audio.createOscillator(), g = audio.createGain(), f = audio.createBiquadFilter();
      o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(end, t + dur);
      f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 1.2;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f); f.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + dur + 0.05);
    } catch (e) {}
  }
  const sfx = {
    out: () => tone(900, 1400, 0.09, 'triangle', 0.25),
    quack: () => { tone(620, 380, 0.13, 'sawtooth', 0.35); tone(560, 340, 0.12, 'sawtooth', 0.3, 0.16); },
    wait: () => tone(500, 420, 0.15, 'sawtooth', 0.25),
    win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, f * 1.01, 0.22, 'triangle', 0.3, i * 0.12)),
  };

  // ---------- level flow ----------
  const pondLayer = document.createElement('canvas');
  const ponds = ['lotus', 'maple', 'lantern'];
  const windup = 0.24;

  function start(level, resume = false) {
    board = R.generate(level);
    const now = performance.now() / 1000;
    for (const row of board.grid) for (const duck of row) {
      if (duck) duck.nextGlance = now + 1 + Math.random() * 7;
    }
    hearts = 3; bumps = 0;
    const prior = resume && save.nest;
    if (prior && prior.level === level && Array.isArray(prior.removed) &&
        Number.isInteger(prior.hearts) && prior.hearts >= 0 && prior.hearts <= 3) {
      for (const id of prior.removed) {
        const row = board.grid[Math.floor(id / board.cols)], x = id % board.cols;
        if (row && row[x] && !row[x].mascot) row[x] = null;
      }
      hearts = prior.hearts; bumps = prior.bumps;
    }
    leaving = []; effects = []; hint = null; done = false;
    $('level').textContent = level;
    document.body.dataset.pond = ponds[Math.floor((level - 1) / 3) % ponds.length];
    $('tip').textContent = board.gates ? 'ปล่อยเป็ดผ่านช่องลูกศร · เคลียร์ตัวที่ขวางก่อน' : 'แตะลูกเป็ดให้เดินไปทางที่หันหน้า';
    $('tip').style.opacity = level <= 5 ? 1 : 0;
    tut = null;
    if (level === 1 && !save.tutorial) { const f = R.freeDuck(board); tut = { step: 1, x: f[0], y: f[1] }; }
    hud(); layout(); coach();
    if (!resume) { delete save.nest; store(); }
  }

  // ---------- tutorial: dark screen, a spotlight and a pointing hand ----------
  const COACH = {
    1: 'แตะลูกเป็ดตัวนี้ 👆<small>ลูกเป็ดจะเดินออกไปทางที่หันหน้า</small>',
    2: 'ตัวนี้มีเพื่อนขวางทางอยู่ แตะแล้วจะชน<small>ต้องพาตัวที่ขวางออกก่อน · แตะที่ไหนก็ได้เพื่อไปต่อ</small>',
    3: 'เป็ดหัวหม้อจะออกเป็นตัวสุดท้าย<small>พาลูก ๆ ออกให้หมดนะ · แตะเพื่อเริ่มเล่น</small>',
  };
  function coach() {
    const el = $('coach');
    if (!tut) { el.hidden = true; return; }
    el.innerHTML = COACH[tut.step]; el.hidden = false;
    const low = tut.y >= board.rows / 2;
    el.style.top = low ? '6px' : ''; el.style.bottom = low ? '' : '6px';
  }
  function tutorialNext() {
    if (tut.step === 1) {
      let blocked = null;
      for (let y = 0; y < board.rows && !blocked; y++) for (let x = 0; x < board.cols && !blocked; x++) {
        const d = board.grid[y][x]; if (d && !d.mascot && R.blocker(board, x, y)) blocked = [x, y];
      }
      if (blocked) { tut = { step: 2, x: blocked[0], y: blocked[1] }; coach(); return; }
    }
    if (tut.step <= 2) {
      for (let y = 0; y < board.rows; y++) for (let x = 0; x < board.cols; x++) if (board.grid[y][x] && board.grid[y][x].mascot) tut = { step: 3, x, y };
      coach(); return;
    }
    tut = null; save.tutorial = true; store(); coach();
  }
  function hud() {
    $('left').textContent = R.ducklingsLeft(board);
    $('hearts').textContent = '♥'.repeat(hearts) + '♡'.repeat(3 - hearts);
    $('hearts').setAttribute('aria-label', 'หัวใจ ' + hearts + ' จาก 3');
    $('starsNow').textContent = '★'.repeat(R.stars(bumps)) + '☆'.repeat(3 - R.stars(bumps));
  }

  function checkpoint() {
    if (!save.tutorial && board.level === 1) return;
    const removed = [];
    board.grid.forEach((row,y) => row.forEach((duck,x) => {
      if (!duck) removed.push(y * board.cols + x);
    }));
    save.nest = {level: board.level, hearts, bumps, removed}; store();
  }

  function loseHeart() {
    hearts--; bumps++; hud(); checkpoint();
    if (hearts === 0) showLoss();
  }

  function showLoss(message = 'เริ่มด่านเดิมใหม่ หรือรับ 2 หัวใจเพื่อเล่นต่อ') {
    dialog('หัวใจหมด', null, message, 'เริ่มด่านนี้ใหม่', () => start(board.level));
    $('dlgSound').hidden = true;
    $('reward').hidden = false; $('reward').disabled = false;
    $('reward').textContent = 'ดูวิดีโอ  +2 ♥';
  }

  $('reward').onclick = () => {
    if (hearts || pendingReward) return;
    const ads = window.PotDuckAds;
    if (!ads || !ads.showRewarded) { showLoss('อัปเดตแอปเป็นรุ่น 0.7-test ขึ้นไปเพื่อดูวิดีโอ'); return; }
    pendingReward = ++rewardRequest;
    $('reward').disabled = true; $('dlgMain').disabled = true;
    $('dlgBody').textContent = 'กำลังเปิดวิดีโอ…';
    try { ads.showRewarded(pendingReward); } catch (e) { window.__potduckRewardDone(pendingReward, 0); }
  };

  window.__potduckRewardDone = (request, status) => {
    if (!pendingReward || request !== pendingReward) return;
    pendingReward = 0; $('dlgMain').disabled = false;
    if (status !== 2) {
      showLoss(status === 1 ? 'ดูวิดีโอจนจบเพื่อรับหัวใจ' : 'วิดีโอยังไม่พร้อม ลองอีกครั้งหรือเริ่มด่านใหม่');
      return;
    }
    hearts = 2; hud(); checkpoint(); $('overlay').hidden = true;
  };

  function tap(x, y) {
    if (!$('overlay').hidden || !hearts) return;
    if (tut) {
      if (tut.step !== 1) { tutorialNext(); return; }
      if (x !== tut.x || y !== tut.y) return;
    }
    if (done || x < 0 || y < 0 || x >= board.cols || y >= board.rows) return;
    const duck = board.grid[y][x];
    if (!duck) return;
    hint = null;
    if (window.PotDuckTouch) window.PotDuckTouch.tap();
    else if (navigator.vibrate) navigator.vibrate(24);
    effects.push({ kind: 'ripple', x, y, t: 0 });
    if (duck.mascot && R.ducklingsLeft(board) > 0) {
      sfx.wait(); say(x, y, 'รอลูก ๆ ออกก่อนนะ'); effects.push({ kind: 'shake', x, y, t: 0 });
      loseHeart(); return;
    }
    const block = R.blocker(board, x, y);
    if (block) {
      sfx.quack(); say(x, y, 'ก้าบ!');
      effects.push({ kind: 'bump', x, y, t: 0 }, { kind: 'shake', x: block[0], y: block[1], t: 0 });
      loseHeart(); return;
    }
    board.grid[y][x] = null;
    leaving.push({ duck, x, y, d: 0, age: 0 });
    sfx.out(); hud();
    if (tut) tutorialNext();
    if (duck.mascot) done = true; else checkpoint();
  }
  function say(x, y, text) { effects.push({ kind: 'say', x, y, text, t: 0 }); }

  function win() {
    const level = board.level, s = R.stars(bumps);
    save.stars[level] = Math.max(save.stars[level] || 0, s);
    delete save.nest; save.level = level + 1; store(); sfx.win();
    dialog('ผ่านด่าน ' + level, s, '', 'ด่านต่อไป', () => adThen(() => start(save.level)), true);
  }

  function adThen(next) {
    const ads = window.PotDuckAds;
    if (!ads || !ads.showInterstitial) { next(); return; }
    $('ad').hidden = false;
    const finish = () => {
      if (window.__potduckAdDone !== finish) return;
      window.__potduckAdDone = null;
      $('ad').hidden = true;
      next();
    };
    window.__potduckAdDone = finish;
    try { ads.showInterstitial(); } catch (e) { finish(); }
  }

  // ---------- dialog ----------
  let onMain = null;
  function dialog(title, starCount, body, mainText, action, bowing) {
    $('reward').hidden = true; $('rules').hidden = true;
    $('overlay').classList.toggle('victory', !!bowing);
    $('wai').hidden = !bowing; $('dlgSound').hidden = !!bowing;
    $('dlgTitle').textContent = title;
    $('dlgStars').innerHTML = starCount == null ? '' : [0, 1, 2].map(i => '<span class="' + (i < starCount ? '' : 'off') + '">★</span>').join('');
    $('dlgBody').textContent = body;
    $('dlgMain').textContent = mainText; onMain = action;
    $('dlgSound').textContent = save.sound ? '🔊 เสียง: เปิด' : '🔇 เสียง: ปิด';
    $('overlay').hidden = false;
  }
  $('dlgMain').onclick = () => { $('overlay').hidden = true; const action = onMain; onMain = null; if (action) action(); };
  $('dlgSound').onclick = () => { save.sound = !save.sound; store(); $('dlgSound').textContent = save.sound ? '🔊 เสียง: เปิด' : '🔇 เสียง: ปิด'; };
  function menu() {
    const total = Object.values(save.stars).reduce((a, b) => a + b, 0);
    dialog('พักก่อน', null, 'ดาวที่สะสมได้ทั้งหมด ★ ' + total, 'เล่นต่อ', null);
    $('rules').hidden = false;
  }
  $('rules').onclick = () => {
    dialog('วิธีพาเป็ดออกจากคอก', null,
      'ดูว่าเป็ดหันปากไปทางไหน แล้วแตะตัวที่ทางข้างหน้าว่าง\nด่านที่มีรั้ว ให้ออกทางช่องลูกศร\nพาลูกเป็ดออกให้ครบ แล้วแตะเป็ดหัวหม้อเป็นตัวสุดท้าย',
      'ชี้ทางให้ดู', showHint);
    $('dlgSound').hidden = true;
  };
  $('menu').onclick = menu;
  $('restart').onclick = () => start(board.level);
  function showHint() {
    if (done || !hearts || tut) return;
    const free = R.freeDuck(board);
    if (free) hint = { x: free[0], y: free[1], t: 0 };
  }
  $('hint').onclick = showHint;
  window.addEventListener('gamebackground', store);
  document.addEventListener('pointerdown', e => { if ($('overlay').hidden && tut && tut.step !== 1 && e.target !== canvas) tutorialNext(); });

  // ---------- layout & input ----------
  function layout() {
    const main = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    cell = Math.floor(Math.min(main.width / (board.cols + 0.8), main.height / (board.rows + 0.8), 92));
    W = main.width; H = Math.min(main.height, cell * (board.rows + 0.8));
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ox = (W - cell * board.cols) / 2; oy = (H - cell * board.rows) / 2;
    paintPen(dpr);
  }
  window.addEventListener('resize', () => board && layout());
  canvas.addEventListener('pointerdown', e => {
    const r = canvas.getBoundingClientRect();
    tap(Math.floor((e.clientX - r.left - ox) / cell), Math.floor((e.clientY - r.top - oy) / cell));
  });

  // ---------- drawing ----------
  function ellipse(x, y, rx, ry, fill, stroke, lw) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }
  // The body keeps its heading across all three poses. Only idle ducks raise their head.
  function glancePose(duck, time) {
    const elapsed = time - duck.nextGlance;
    if (elapsed < 0) return 0;
    if (elapsed < 0.15) return 1;
    if (elapsed < 0.82) return 2;
    if (elapsed < 0.98) return 1;
    duck.nextGlance = time + 4 + Math.random() * 6;
    return 0;
  }

  function duckShape(duck, cx, cy, s, time, glow, pose = 0) {
    const m = duck.mascot, k = m ? 1.18 : 1;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ANGLE[duck.dir] + Math.sin(time * 9 + cx) * 0.05); ctx.scale(k, k);
    if (glow) ellipse(0, 0, s * 0.48, s * 0.42, 'rgba(255,255,160,' + glow + ')');
    ellipse(-s * 0.02, s * 0.04, s * 0.36, s * 0.3, 'rgba(0,0,0,.15)');
    if (duckSprites.naturalWidth && duckSprites.complete) {
      // The atlas faces down. Align its bill with the puzzle's movement vector.
      ctx.rotate(-Math.PI / 2);
      const size = s * 0.86;
      ctx.drawImage(duckSprites, pose * spriteSize, m ? spriteSize : 0, spriteSize, spriteSize,
        -size / 2, -size / 2, size, size);
      ctx.restore();
      return;
    }
    const body = m ? '#ffffff' : '#ffd93b', edge = m ? '#b9c3c9' : '#e0a400', wing = m ? '#e7edf0' : '#ffc61a';
    ctx.beginPath(); ctx.moveTo(-s * 0.46, 0); ctx.lineTo(-s * 0.3, -s * 0.1); ctx.lineTo(-s * 0.3, s * 0.1); ctx.closePath(); ctx.fillStyle = edge; ctx.fill();
    ellipse(-s * 0.08, 0, s * 0.32, s * 0.27, body, edge, 2);
    ellipse(-s * 0.12, -s * 0.2, s * 0.16, s * 0.07, wing); ellipse(-s * 0.12, s * 0.2, s * 0.16, s * 0.07, wing);
    ellipse(s * 0.46, 0, s * 0.11, s * 0.075, '#ff8a1f', '#d2600a', 1.5);
    ellipse(s * 0.22, 0, s * 0.19, s * 0.19, body, edge, 2);
    if (m) {
      // the pot on its head, handles sticking out to the sides
      ellipse(s * 0.13, -s * 0.21, s * 0.06, s * 0.04, '#5d6b73'); ellipse(s * 0.13, s * 0.21, s * 0.06, s * 0.04, '#5d6b73');
      ellipse(s * 0.15, 0, s * 0.18, s * 0.18, '#8a99a1', '#4f5c63', 2.5);
      ellipse(s * 0.15, 0, s * 0.12, s * 0.12, '#a9b6bd');
      ellipse(s * 0.11, -s * 0.04, s * 0.04, s * 0.025, 'rgba(255,255,255,.7)');
    }
    ellipse(s * 0.32, -s * 0.09, s * 0.035, s * 0.035, '#222'); ellipse(s * 0.32, s * 0.09, s * 0.035, s * 0.035, '#222');
    ctx.restore();
  }

  function paintPen(dpr) {
    pondLayer.width = canvas.width; pondLayer.height = canvas.height;
    const c = pondLayer.getContext('2d');
    c.setTransform(dpr * cell, 0, 0, dpr * cell, dpr * ox, dpr * oy);
    const { cols, rows } = board;
    c.fillStyle = 'rgba(15,59,64,.24)';
    c.fillRect(0, 0, cols, rows);
    c.strokeStyle = 'rgba(222,255,237,.23)'; c.lineWidth = .016; c.beginPath();
    for (let x = 0; x <= cols; x++) { c.moveTo(x,0); c.lineTo(x,rows); }
    for (let y = 0; y <= rows; y++) { c.moveTo(0,y); c.lineTo(cols,y); }
    c.stroke();
    if (!board.gates) return;
    // Draw the rim once per layout, with gaps exactly one lane wide.
    for (const [dir, [dx, dy]] of Object.entries(R.DIRS)) {
      const count = dx ? rows : cols;
      for (let lane = 0; lane < count; lane++) {
        const x = dx ? (dx < 0 ? 0 : cols) : lane + .5;
        const y = dy ? (dy < 0 ? 0 : rows) : lane + .5;
        c.save(); c.translate(x,y); c.rotate(ANGLE[dir] + Math.PI / 2); c.lineCap = 'round';
        if (board.gates[dir].includes(lane)) {
          c.lineWidth = .1; c.strokeStyle = '#22635e'; c.beginPath();
          c.moveTo(-.16,-.13); c.lineTo(0,-.27); c.lineTo(.16,-.13); c.stroke();
          c.lineWidth = .056; c.strokeStyle = '#e7ffe6'; c.stroke();
        } else {
          for (const [offset, width, color] of [[.022,.12,'#65452e'],[0,.095,'#d59c57'],[-.022,.028,'#ffe1a0']]) {
            c.lineWidth = width; c.strokeStyle = color; c.beginPath();
            c.moveTo(-.47,offset); c.lineTo(.47,offset); c.stroke();
          }
          for (const end of [-.47,.47]) {
            c.beginPath(); c.arc(end,0,.078,0,2*Math.PI); c.fillStyle='#765133'; c.fill();
            c.beginPath(); c.arc(end,-.014,.057,0,2*Math.PI); c.fillStyle='#f1c480'; c.fill();
          }
        }
        c.restore();
      }
    }
  }

  function drawExitHint() {
    const {x, y} = hint, duck = board.grid[y][x];
    if (!duck) return;
    const cellsToEdge = {left:x, right:board.cols-1-x, up:y, down:board.rows-1-y};
    const distance = (cellsToEdge[duck.dir] + .64) * cell;
    ctx.save();
    ctx.translate(ox + (x + .5) * cell, oy + (y + .5) * cell);
    ctx.rotate(ANGLE[duck.dir]);
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2,cell * .045);
    ctx.strokeStyle = '#fff5a5'; ctx.setLineDash([cell * .09, cell * .09]);
    ctx.beginPath(); ctx.moveTo(cell * .3, 0); ctx.lineTo(distance, 0); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(distance-cell*.16,-cell*.12); ctx.lineTo(distance,0);
    ctx.lineTo(distance-cell*.16,cell*.12); ctx.stroke();
    ctx.restore();
  }

  function draw(time) {
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(pondLayer, 0, 0, W, H);
    if (hint) drawExitHint();
    for (const e of effects) if (e.kind === 'ripple') {
      const p = e.t / 0.4;
      const x = ox + (e.x + .5) * cell, y = oy + (e.y + .5) * cell;
      ctx.save(); ctx.globalAlpha = (1 - p) * .9;
      ellipse(x, y, cell * (.25 + p * .48), cell * (.2 + p * .39), null, '#d5fff3', 2);
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3 + .3, r = cell * (.26 + p * .42);
        ellipse(x + r*Math.cos(angle), y + r*Math.sin(angle), cell*.036, cell*.024, '#c8fff3');
      }
      ctx.restore();
    }
    const offset = {};
    for (const e of effects) {
      const p = Math.sin(Math.PI * Math.min(e.t / 0.3, 1));
      if (e.kind === 'bump') { const d = board.grid[e.y][e.x]; if (d) { const [dx, dy] = R.DIRS[d.dir]; offset[e.x + ',' + e.y] = [dx * p * cell * 0.22, dy * p * cell * 0.22]; } }
      if (e.kind === 'shake') offset[e.x + ',' + e.y] = [Math.sin(e.t * 60) * cell * 0.05 * (1 - Math.min(e.t / 0.35, 1)), 0];
    }
    for (let y = 0; y < board.rows; y++) for (let x = 0; x < board.cols; x++) {
      const d = board.grid[y][x]; if (!d) continue;
      const positionKey = x + ',' + y;
      const pose = offset[positionKey] ? 0 : glancePose(d, time);
      const o = offset[positionKey] || [0, 0];
      const glow = hint && hint.x === x && hint.y === y ? 0.5 + 0.4 * Math.sin(hint.t * 8) : 0;
      duckShape(d, ox + (x + 0.5) * cell + o[0], oy + (y + 0.5) * cell + o[1], cell, time, glow, pose);
    }
    for (const l of leaving) {
      const [dx, dy] = R.DIRS[l.duck.dir];
      const x = ox + (l.x + .5 + dx * l.d) * cell, y = oy + (l.y + .5 + dy * l.d) * cell;
      const p = Math.min(1, l.age / windup), squeeze = Math.sin(Math.PI * p);
      ctx.save(); ctx.translate(x - dx * cell * .07 * squeeze, y - dy * cell * .07 * squeeze);
      ctx.rotate(Math.sin(p * Math.PI * 5) * squeeze * .22);
      ctx.scale(1 + squeeze * (dy ? .13 : -.12), 1 + squeeze * (dx ? .13 : -.12));
      duckShape(l.duck, 0, 0, cell, time * 2, 0, squeeze > .5 ? 1 : 0);
      ctx.restore();
    }
    for (const e of effects) if (e.kind === 'say') {
      const a = 1 - Math.max(0, (e.t - 0.6) / 0.4);
      ctx.globalAlpha = Math.max(a, 0);
      ctx.font = 'bold ' + Math.max(14, cell * 0.24) + 'px system-ui,sans-serif'; ctx.textAlign = 'center';
      const tx = Math.min(Math.max(ox + (e.x + 0.5) * cell, 70), W - 70), ty = oy + e.y * cell - e.t * 18 + 4;
      const w = ctx.measureText(e.text).width + 16;
      ctx.fillStyle = '#fff'; roundRect(tx - w / 2, ty - cell * 0.24 - 6, w, cell * 0.24 + 12, 10); ctx.fill();
      ctx.fillStyle = '#24414d'; ctx.fillText(e.text, tx, ty);
      ctx.globalAlpha = 1;
    }
    drawCoach(time);
  }
  const shade = $('shade'), sctx = shade.getContext('2d');
  function drawCoach(time) {
    shade.hidden = !tut; document.body.classList.toggle('tutorial', !!tut);
    if (!tut) return;
    const dpr = window.devicePixelRatio || 1, vw = innerWidth, vh = innerHeight;
    if (shade.width !== Math.round(vw * dpr) || shade.height !== Math.round(vh * dpr)) { shade.width = Math.round(vw * dpr); shade.height = Math.round(vh * dpr); }
    const c = sctx, rect = canvas.getBoundingClientRect();
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, vw, vh);
    const cx = rect.left + ox + (tut.x + 0.5) * cell, cy = rect.top + oy + (tut.y + 0.5) * cell, r = cell * (tut.step === 3 ? 0.68 : 0.58);
    c.beginPath(); c.rect(0, 0, vw, vh); c.arc(cx, cy, r + Math.sin(time * 4) * 2, 0, Math.PI * 2, true);
    c.fillStyle = 'rgba(0,15,25,.72)'; c.fill();
    c.beginPath(); c.arc(cx, cy, r + 3, 0, Math.PI * 2); c.strokeStyle = 'rgba(255,240,150,.9)'; c.lineWidth = 3; c.stroke();
    if (tut.step === 1) {
      const press = (Math.sin(time * 5) + 1) / 2;
      c.font = Math.round(Math.max(cell * 0.7, 40)) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('👆', cx + cell * 0.3, cy + cell * (0.62 + press * 0.15));
    }
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    const far = Math.max(board.cols, board.rows) + 2;
    for (const l of leaving) {
      l.age += dt;
      l.d = Math.max(0, l.age - windup) * 9;
      if (l.duck.mascot && l.d >= (R.path(board.cols, board.rows, l.x, l.y, l.duck.dir).length + 1)) {
        l.d = far;
        win();
      }
    }
    leaving = leaving.filter(l => l.d < far);
    effects.forEach(e => e.t += dt); effects = effects.filter(e => e.t < (e.kind === 'say' ? 1 : 0.4));
    if (hint && (hint.t += dt) > 2.5) hint = null;
    draw(now / 1000);
    requestAnimationFrame(frame);
  }

  start(save.level, true);
  if (!hearts) showLoss();
  requestAnimationFrame(frame);
  document.body.dataset.ready = '1';
  fetch('patch.json', { cache: 'no-store' }).then(r => r.json()).then(j => { $('ver').textContent = 'แพตช์ ' + j.revision; }).catch(() => {});
  window.PotDuck = { tap, get board() { return board; }, start, menu };
})();
