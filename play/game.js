(function () {
  const R = window.DuckRules;
  const $ = id => document.getElementById(id);
  const canvas = $('board'), ctx = canvas.getContext('2d');
  const KEY = 'potduck.v1';
  const ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

  let save = { level: 1, sound: true, stars: {} };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };

  let board, bumps, leaving, effects, hint, done, cell, ox, oy, W, H;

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
  function start(level) {
    board = R.generate(level);
    bumps = 0; leaving = []; effects = []; hint = null; done = false;
    $('level').textContent = level;
    $('tip').style.opacity = level <= 2 ? 1 : 0;
    hud(); layout();
  }
  function hud() {
    $('left').textContent = R.ducklingsLeft(board);
    $('bumps').textContent = bumps;
    $('starsNow').textContent = '★'.repeat(R.stars(bumps)) + '☆'.repeat(3 - R.stars(bumps));
  }

  function tap(x, y) {
    if (done || x < 0 || y < 0 || x >= board.cols || y >= board.rows) return;
    const duck = board.grid[y][x];
    if (!duck) return;
    hint = null;
    if (duck.mascot && R.ducklingsLeft(board) > 0) {
      sfx.wait(); say(x, y, 'รอลูก ๆ ออกก่อนนะ'); effects.push({ kind: 'shake', x, y, t: 0 });
      return;
    }
    const block = R.blocker(board, x, y);
    if (block) {
      bumps++; sfx.quack(); say(x, y, 'ก้าบ!');
      effects.push({ kind: 'bump', x, y, t: 0 }, { kind: 'shake', x: block[0], y: block[1], t: 0 });
      hud(); return;
    }
    board.grid[y][x] = null;
    leaving.push({ duck, x, y, d: 0 });
    sfx.out(); hud();
    if (duck.mascot) { done = true; setTimeout(win, 900); }
  }
  function say(x, y, text) { effects.push({ kind: 'say', x, y, text, t: 0 }); }

  function win() {
    const level = board.level, s = R.stars(bumps);
    save.stars[level] = Math.max(save.stars[level] || 0, s);
    save.level = level + 1; store(); sfx.win();
    dialog('เป็ดหัวหม้อพาลูกลงบ่อแล้ว!', s, bumps === 0 ? 'ไม่ชนเลยสักครั้ง เก่งมาก!' : 'ชน ' + bumps + ' ครั้ง · ลองใหม่ให้ได้ 3 ดาวก็ได้',
      'ด่านต่อไป ▶', () => start(save.level));
  }

  // ---------- dialog ----------
  let onMain = null;
  function dialog(title, starCount, body, mainText, action) {
    $('dlgTitle').textContent = title;
    $('dlgStars').innerHTML = starCount == null ? '' : [0, 1, 2].map(i => '<span class="' + (i < starCount ? '' : 'off') + '">★</span>').join('');
    $('dlgBody').textContent = body;
    $('dlgMain').textContent = mainText; onMain = action;
    $('dlgSound').textContent = save.sound ? '🔊 เสียง: เปิด' : '🔇 เสียง: ปิด';
    $('overlay').hidden = false;
  }
  $('dlgMain').onclick = () => { $('overlay').hidden = true; if (onMain) onMain(); };
  $('dlgSound').onclick = () => { save.sound = !save.sound; store(); $('dlgSound').textContent = save.sound ? '🔊 เสียง: เปิด' : '🔇 เสียง: ปิด'; };
  function menu() {
    const total = Object.values(save.stars).reduce((a, b) => a + b, 0);
    dialog('พักก่อน', null, 'ดาวที่สะสมได้ทั้งหมด ★ ' + total, 'เล่นต่อ', null);
  }
  $('menu').onclick = menu;
  $('restart').onclick = () => start(board.level);
  // TODO(ads): show a rewarded ad before giving the hint.
  $('hint').onclick = () => { if (!done) { const f = R.freeDuck(board); if (f) hint = { x: f[0], y: f[1], t: 0 }; } };
  window.addEventListener('gamebackground', store);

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
  function duckShape(duck, cx, cy, s, time, glow) {
    const m = duck.mascot, k = m ? 1.18 : 1;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ANGLE[duck.dir] + Math.sin(time * 9 + cx) * 0.05); ctx.scale(k, k);
    if (glow) ellipse(0, 0, s * 0.48, s * 0.42, 'rgba(255,255,160,' + glow + ')');
    ellipse(-s * 0.02, s * 0.04, s * 0.36, s * 0.3, 'rgba(0,0,0,.15)');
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

  function draw(time) {
    ctx.clearRect(0, 0, W, H);
    // nest
    const pad = cell * 0.18;
    ctx.fillStyle = '#b98a4a'; roundRect(ox - pad, oy - pad, cell * board.cols + pad * 2, cell * board.rows + pad * 2, cell * 0.35); ctx.fill();
    ctx.fillStyle = '#e6c27f'; roundRect(ox - pad / 2, oy - pad / 2, cell * board.cols + pad, cell * board.rows + pad, cell * 0.3); ctx.fill();
    for (let y = 0; y < board.rows; y++) for (let x = 0; x < board.cols; x++)
      ellipse(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, cell * 0.4, cell * 0.36, '#d9ae63');

    const offset = {};
    for (const e of effects) {
      const p = Math.sin(Math.PI * Math.min(e.t / 0.3, 1));
      if (e.kind === 'bump') { const d = board.grid[e.y][e.x]; if (d) { const [dx, dy] = R.DIRS[d.dir]; offset[e.x + ',' + e.y] = [dx * p * cell * 0.22, dy * p * cell * 0.22]; } }
      if (e.kind === 'shake') offset[e.x + ',' + e.y] = [Math.sin(e.t * 60) * cell * 0.05 * (1 - Math.min(e.t / 0.35, 1)), 0];
    }
    for (let y = 0; y < board.rows; y++) for (let x = 0; x < board.cols; x++) {
      const d = board.grid[y][x]; if (!d) continue;
      const o = offset[x + ',' + y] || [0, 0];
      const glow = hint && hint.x === x && hint.y === y ? 0.5 + 0.4 * Math.sin(hint.t * 8) : 0;
      duckShape(d, ox + (x + 0.5) * cell + o[0], oy + (y + 0.5) * cell + o[1], cell, time, glow);
    }
    for (const l of leaving) {
      const [dx, dy] = R.DIRS[l.duck.dir];
      duckShape(l.duck, ox + (l.x + 0.5 + dx * l.d) * cell, oy + (l.y + 0.5 + dy * l.d) * cell, cell, time * 2, 0);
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
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    const far = Math.max(board.cols, board.rows) + 2;
    leaving.forEach(l => l.d += dt * 7); leaving = leaving.filter(l => l.d < far);
    effects.forEach(e => e.t += dt); effects = effects.filter(e => e.t < (e.kind === 'say' ? 1 : 0.4));
    if (hint && (hint.t += dt) > 2.5) hint = null;
    draw(now / 1000);
    requestAnimationFrame(frame);
  }

  start(save.level);
  requestAnimationFrame(frame);
  document.body.dataset.ready = '1';
  fetch('patch.json', { cache: 'no-store' }).then(r => r.json()).then(j => { $('ver').textContent = 'แพตช์ ' + j.revision; }).catch(() => {});
  window.PotDuck = { tap, get board() { return board; }, start, menu };
})();
