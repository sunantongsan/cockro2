(function () {
  const R = window.DuckRules;
  const $ = id => document.getElementById(id);
  const canvas = $('board'), ctx = canvas.getContext('2d');
  const t = window.potDuckText;
  const account = window.PotDuckAccount;
  const KEY = account?.storageKey || 'potduck.telegram.preview.v1';
  let moves = [];
  const pointsPerLevel = 2000;
  const ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
  const spriteSize = 256;

  const duckSprites = new Image();
  duckSprites.src = 'ducks.webp';
  // Sleepy ducks use a dimmed copy of the duckling row, made once. A canvas filter on every
  // frame was the main cause of lag on later levels, where sleepy ducks first appear.
  let sleepySprites = null;
  function bakeSleepy() {
    const c = document.createElement('canvas');
    c.width = spriteSize * 3; c.height = spriteSize;
    const g = c.getContext('2d');
    if ('filter' in g) g.filter = 'brightness(.78) saturate(.55)';
    g.drawImage(duckSprites, 0, 0, c.width, c.height, 0, 0, c.width, c.height);
    if (!('filter' in g)) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(60,66,82,.3)'; g.fillRect(0, 0, c.width, c.height);
    }
    c.id = 'sleepy'; sleepySprites = c;
  }
  if (duckSprites.complete && duckSprites.naturalWidth) bakeSleepy();
  else duckSprites.addEventListener('load', bakeSleepy, { once: true });
  // Ducks are drawn from copies already shrunk to board size, one row of three poses each.
  // Shrinking the 256px atlas for every duck on every frame was slow on big boards.
  const shrunk = new Map();
  function spriteRow(img, row, onScreen) {
    const px = Math.max(8, Math.ceil(onScreen * boardDpr()));
    const key = (img.src || img.id) + '|' + row + '|' + px;
    let c = shrunk.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = px * 3; c.height = px;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      // Halve in steps so the small copy stays clean.
      let src = img, sx = 0, sy = row * spriteSize, sw = spriteSize * 3, sh = spriteSize;
      while (sh / 2 >= px * 1.5) {
        const half = document.createElement('canvas');
        half.width = Math.ceil(sw / 2); half.height = Math.ceil(sh / 2);
        half.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, half.width, half.height);
        src = half; sx = sy = 0; sw = half.width; sh = half.height;
      }
      g.drawImage(src, sx, sy, sw, sh, 0, 0, px * 3, px);
      if (shrunk.size > 40) shrunk.clear();
      shrunk.set(key, c);
    }
    return c;
  }
  // Phones report 3x or more; above 2x the board costs far more to draw and looks the same.
  const boardDpr = () => Math.min(window.devicePixelRatio || 1, 2);
  // Pot shop skins: one row per skin in pots.webp, same three poses as ducks.webp.
  const POTS = [
    ['silver', t('หม้อเงิน', "Silver Pot"), 0], ['copper', t('หม้อทองแดง', "Copper Pot"), 10], ['clay', t('หม้อดินเผา', "Clay Pot"), 20],
    ['gold', t('หม้อทอง', "Golden Pot"), 40], ['jade', t('หม้อหยก', "Jade Pot"), 60], ['sakura', t('หม้อซากุระ', "Cherry Blossom Pot"), 80], ['royal', t('หม้อราชา', "Royal Pot"), 150],
  ];
  const potSprites = new Image();
  potSprites.src = 'pots.webp';
  // The five rows of outfits-board.webp follow this order.
  const OUTFITS = [
    { id: 'sailor', name: t('กะลาสีเรือน้อย', "Little Sailor"), price: 6 },
    { id: 'chef', name: t('เชฟขนมหวาน', "Pastry Chef"), price: 15 },
    { id: 'pilot', name: t('นักบินผ้าพันคอฟ้า', "Blue Scarf Pilot"), price: 30 },
    { id: 'wizard', name: t('จอมเวทดวงดาว', "Star Wizard"), price: 60 },
    { id: 'monarch', name: t('ราชันชุดทอง', "Golden Monarch"), price: 100 },
  ];
  const plain = { id: 'plain', name: t('ชุดดั้งเดิม', "Classic"), price: 0 };
  const outfitSprites = new Image();
  outfitSprites.src = 'outfits-board.webp';

  let save = { level: 1, sound: true, stars: {}, pot: 'silver', pots: ['silver'], spent: 0, bonus: 0, outfit: 'plain', outfits: [] };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };

  let board, bumps, leaving, effects, done, cell, ox, oy, W, H, tut = null;

  const idleWait = 8, hintDuration = 1.6;
  let idleSeconds = 0, hintDuck = null, hintQuacks = 0;
  let hearts = 3, rewardRequest = 0, pendingReward = 0, rewardKind = 'hearts';
  let combo = 0, lastExit = 0, cheered = false;

  // Bundle the clips with the patch so the same sounds work offline.
  let audio, fanfare, celebrationId = 0;
  const clips = {};
  function prepareSound() {
    if (!save.sound) return;
    try {
      if (!audio) {
        audio = new (window.AudioContext || window.webkitAudioContext)();
        for (const name of ['base-complete','pot-slip','pond-music','water-run','duck-drop','land','quack1']) {
          clips[name] = fetch(name + '.ogg').then(response => {
            if (!response.ok) throw Error('audio unavailable');
            return response.arrayBuffer();
          }).then(bytes => audio.decodeAudioData(bytes)).catch(() => null);
        }
      }
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch (e) {}
  }
  document.addEventListener('pointerdown', prepareSound, true);
  let music = null, musicOffset = 0, musicStarted = 0, backgrounded = false;
  function wantsMusic() {
    return board && hearts > 0 && save.sound && !backgrounded && !document.hidden &&
      $('welcome').hidden && $('overlay').hidden && $('ad').hidden;
  }
  async function syncMusic() {
    if (!wantsMusic()) {
      if (music) {
        musicOffset = (musicOffset + audio.currentTime - musicStarted) % music.buffer.duration;
        music.stop(); music = null;
      }
      return;
    }
    prepareSound();
    const buffer = await clips['pond-music'];
    if (!buffer || music || !wantsMusic()) return;
    const source = audio.createBufferSource(), gain = audio.createGain();
    source.buffer = buffer; source.loop = true;
    musicStarted = audio.currentTime;
    gain.gain.setValueAtTime(0, musicStarted);
    gain.gain.linearRampToValueAtTime(.24, musicStarted + .12);
    source.connect(gain); gain.connect(audio.destination);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    music = source; source.start(musicStarted, musicOffset);
  }
  // Older installed shells send a pause event and rely on WebView visibility or focus to resume.
  window.addEventListener('gamebackground', () => { backgrounded = true; syncMusic(); });
  function foregroundMusic() {
    if (!document.hidden) { backgrounded = false; syncMusic(); }
  }
  window.addEventListener('focus', foregroundMusic);
  document.addEventListener('visibilitychange', () => document.hidden ? syncMusic() : foregroundMusic());
  document.addEventListener('pointerdown', () => { if (backgrounded) foregroundMusic(); }, true);
  function tapTone(peakGain = .12) {
    prepareSound();
    if (!audio || !save.sound || document.hidden) return;
    const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(880,t); o.frequency.exponentialRampToValueAtTime(660,t+.05);
    g.gain.setValueAtTime(.001,t); g.gain.exponentialRampToValueAtTime(peakGain,t+.004);
    g.gain.exponentialRampToValueAtTime(.001,t+.055);
    o.onended = () => { o.disconnect(); g.disconnect(); };
    o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t+.06);
  }
  async function sample(name, volume, rate, delay = 0, token = null) {
    if (!save.sound) return;
    prepareSound();
    const buffer = await clips[name];
    if (!audio || !buffer || !save.sound || document.hidden || (token !== null && token !== celebrationId)) return;
    const source = audio.createBufferSource(), gain = audio.createGain();
    source.buffer = buffer; source.playbackRate.value = rate; gain.gain.value = volume;
    source.connect(gain); gain.connect(audio.destination);
    source.onended = () => { source.disconnect(); gain.disconnect(); if (source === fanfare) fanfare = null; };
    source.start(audio.currentTime + delay);
    if (token !== null) fanfare = source;
  }
  // Water effects can fire in bursts (a whole flock landing), so cap how often they sound.
  const lastWater = {};
  function waterSound(name, volume, gap, delay = 0) {
    const now = performance.now();
    if (now - (lastWater[name] || 0) < gap) return;
    lastWater[name] = now;
    sample(name, volume, .9 + Math.random() * .22, delay);
  }
  function stopCelebration() {
    victorySkit.stop();
    celebrationId++;
    if (fanfare) { fanfare.stop(); fanfare = null; }
    $('celebration').replaceChildren();
    sky = skyBrush = null;
  }
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Launch in pairs around the character, then finish with a golden crown over the pond.
  const salutes = [
    [.14,.34,0, '#ffda82'], [.87,.30,.26,'#86efdb'],
    [.27,.18,1.12,'#ffaca9'], [.77,.16,1.48,'#ffdd92'],
    [.09,.48,2.46,'#8cdce9'], [.93,.43,2.68,'#ffb395'],
    [.50,.13,3.65,'#ffe398']
  ];
  let skyTime = 0, sky = null, skyBrush = null;
  function drawSalutes(dt) {
    if (!sky) return;
    skyTime += dt;
    if (skyTime > 6.2) { sky.remove(); sky = skyBrush = null; return; }
    const w = sky.clientWidth, h = sky.clientHeight;
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    if (sky.width !== Math.round(w*scale) || sky.height !== Math.round(h*scale)) {
      sky.width = Math.round(w*scale); sky.height = Math.round(h*scale);
    }
    const c = skyBrush, unit = Math.min(w, h*.72);
    c.setTransform(scale,0,0,scale,0,0); c.clearRect(0,0,w,h);
    c.lineCap = 'round';
    for (const [x,y,cue,color] of salutes) {
      const t = skyTime-cue;
      if (t < 0 || t > 2.45) continue;
      const cx = x*w, cy = y*h;
      c.strokeStyle = color;
      if (t < .35) {
        const lift = (1-t/.35)**2;
        c.globalAlpha = .85; c.lineWidth = 2;
        c.beginPath(); c.moveTo(cx,cy+unit*.34*lift);
        c.lineTo(cx,cy+unit*(.34*lift+.045)); c.stroke(); continue;
      }
      const p = (t-.35)/2.1, reach = 1-(1-p)**3;
      const count = x === .5 ? 44 : 28;
      const radius = unit*(x === .5 ? .235 : .16);
      c.globalAlpha = (1-p)**.85;
      // A warm core and paired bright trails stay legible on narrow phone screens.
      if (p < .32) {
        const glowSize = radius*(.12+p);
        const core = c.createRadialGradient(cx,cy,0,cx,cy,glowSize);
        core.addColorStop(0,'#fffbe2'); core.addColorStop(.22,color); core.addColorStop(1,'transparent');
        c.fillStyle = core; c.fillRect(cx-glowSize,cy-glowSize,2*glowSize,2*glowSize);
      }
      c.lineWidth = 2.1;
      c.beginPath();
      for (let i=0; i<count; i++) {
        const angle = i*2*Math.PI/count+cue;
        const ray = radius*(i%2 ? .64 : 1);
        const dx = Math.cos(angle)*ray, dy = Math.sin(angle)*ray;
        const tail = Math.max(0,reach-.30*(1-p));
        c.moveTo(cx+dx*tail,cy+dy*tail+p*p*unit*.15);
        c.lineTo(cx+dx*reach,cy+dy*reach+p*p*unit*.15);
      }
      c.stroke();
      c.fillStyle = '#fff7cb';
      for (let i=0; i<count; i+=2) {
        const a = i*2*Math.PI/count+cue;
        const px = cx+Math.cos(a)*radius*reach, py = cy+Math.sin(a)*radius*reach+p*p*unit*.15;
        const r = (1.7+Math.sin(i+p*20)*.65)*(1-p);
        c.fillRect(px-r,py-r,2*r,2*r);
      }
    }
    c.globalAlpha = 1;
  }
  function celebrate() {
    stopCelebration();
    if (reducedMotion.matches) { sample('base-complete', .75, 1, 0, celebrationId); return; }
    const token = celebrationId;
    victorySkit.play($('dlgStars').querySelectorAll('span:not(.off)'), () => sample('pot-slip', .90, 1, 0, token));
    skyTime = 0; sky = document.createElement('canvas'); skyBrush = sky.getContext('2d');
    $('celebration').append(sky);
    const colors = ['#ffd477','#fff3c7','#85dec6','#ffa49b','#95caff'];
    const burst = document.createDocumentFragment();
    for (let i=0; i<52; i++) {
      const spark = document.createElement('i');
      const group = i % 4, side = group % 2 ? 1 : -1;
      const angle = (.16 + Math.random() * .97) * Math.PI;
      spark.className = i % 4 === 0 ? 'starSpark' : 'ribbon';
      spark.style.left = (side < 0 ? 15 : 85) + '%';
      spark.style.top = (group < 2 ? 48 : 29) + '%';
      spark.style.setProperty('--dx', -side * Math.cos(angle-.9) * (16+Math.random()*29) + 'vw');
      spark.style.setProperty('--dy', -(10 + Math.sin(angle) * 22) + 'vh');
      spark.style.setProperty('--spin', (side*(140+Math.random()*290))+'deg');
      spark.style.setProperty('--color', colors[i%colors.length]);
      spark.style.animationDelay = ((group < 2 ? 0 : .65) + Math.random()*.16)+'s';
      burst.append(spark);
    }
    $('celebration').append(burst);
  }

  // ---------- level flow ----------
  const pondLayer = document.createElement('canvas');
  const ponds = ['lotus', 'maple', 'lantern'];
  const windup = 0.24;

  let arrival = null;

  // ---------- water spray ----------
  // Positions are in cells; z is height above the water, so drops arc up and fall back.
  let drops = [], foam = [];
  function splashAt(x, y, count, power, size = 1) {
    if (reducedMotion.matches) count = Math.ceil(count / 3);
    for (let i = 0; i < count && drops.length < 450; i++) {
      const a = Math.random() * Math.PI * 2, v = power * (.45 + Math.random() * .7);
      drops.push({x, y, z: .02, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .75,
        vz: power * (1.6 + Math.random() * 1.6), r: size * (.03 + Math.random() * .035), age: 0});
    }
    foam.push({x, y, age: 0, life: .55, size: .32 * size});
  }
  // A running duck throws spray back and to both sides of its path.
  function sprayBehind(x, y, dx, dy, big) {
    for (let i = 0; i < (big ? 4 : 3) && drops.length < 450; i++) {
      const side = (Math.random() < .5 ? -1 : 1) * (.6 + Math.random() * 1.1);
      const back = .4 + Math.random() * 1.2;
      drops.push({x: x - dx * .25, y: y - dy * .25, z: .04,
        vx: -dx * back + dy * side, vy: (-dy * back + dx * side) * .8,
        vz: 1.2 + Math.random() * 1.6, r: (big ? .034 : .026) + Math.random() * .026, age: 0});
    }
    if (Math.random() < .35) foam.push({x: x - dx * .2, y: y - dy * .2, age: 0, life: .5, size: big ? .15 : .11});
  }
  // ---------- exit styles ----------
  // Each runner picks a random look: fire trail, jet, bouncing ball, flapping flight, rainbow comet.
  const EXITS = ['fire', 'jet', 'ball', 'flap', 'rainbow'];
  const EXIT_SPEED = { fire: 9, jet: 14, ball: 7.5, flap: 6.5, rainbow: 10 };
  const RAINBOW = ['#ff4d5e', '#ff9b2f', '#ffe24a', '#53e07a', '#43b4ff', '#a066ff'];
  let lastExitStyle = '', sparks = [];
  function pickExit() {
    let s;
    do s = EXITS[Math.floor(Math.random() * EXITS.length)]; while (s === lastExitStyle);
    return lastExitStyle = s;
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  // Soft glows, stars and feathers are drawn once and stamped: per-particle gradients stutter on phones.
  const fxCache = {};
  function fxSprite(key, paint) {
    if (fxCache[key]) return fxCache[key];
    const c = document.createElement('canvas'); c.width = c.height = 64;
    paint(c.getContext('2d'));
    return fxCache[key] = c;
  }
  function glowSprite(r, g, b) {
    return fxSprite('g' + r + ',' + g + ',' + b, c => {
      const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, `rgba(${r},${g},${b},1)`); grad.addColorStop(.38, `rgba(${r},${g},${b},.6)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      c.fillStyle = grad; c.fillRect(0, 0, 64, 64);
    });
  }
  // A flame tongue: hot core low down, licking upwards into a darker tip.
  function flameSprite(stage) {
    return fxSprite('fl' + stage, c => {
      const [edge, mid, core] = [['#ff7a1a', '#ffc23d', '#fff6c4'], ['#ff5a12', '#ff9a26', '#ffe07a'], ['#c8260e', '#f0561a', '#ff9a3a']][stage];
      c.shadowColor = edge; c.shadowBlur = 8;
      c.beginPath(); c.moveTo(32, 4);
      c.bezierCurveTo(40, 18, 54, 30, 52, 44); c.bezierCurveTo(50, 56, 40, 61, 32, 61);
      c.bezierCurveTo(24, 61, 14, 56, 12, 44); c.bezierCurveTo(10, 30, 24, 18, 32, 4);
      const g = c.createRadialGradient(32, 46, 2, 32, 40, 30);
      g.addColorStop(0, core); g.addColorStop(.45, mid); g.addColorStop(1, edge);
      c.fillStyle = g; c.fill();
      c.shadowBlur = 0; c.globalAlpha = .9;
      c.beginPath(); c.ellipse(32, 46, 8, 11, 0, 0, Math.PI * 2); c.fillStyle = core; c.fill();
    });
  }
  function starSprite(color) {
    return fxSprite('s' + color, c => {
      const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, color + '99'); grad.addColorStop(.35, color + '44'); grad.addColorStop(1, color + '00');
      c.fillStyle = grad; c.fillRect(0, 0, 64, 64);
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 9 : 22;
        c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
      }
      c.closePath(); c.fillStyle = color; c.fill();
      c.lineWidth = 2.5; c.strokeStyle = '#fff'; c.lineJoin = 'round'; c.stroke();
      c.beginPath(); c.arc(32, 32, 5, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
    });
  }
  function featherSprite(white) {
    return fxSprite('f' + white, c => {
      c.translate(32, 32); c.rotate(-.5);
      c.beginPath(); c.moveTo(0, -26);
      c.bezierCurveTo(13, -14, 11, 12, 0, 26); c.bezierCurveTo(-11, 12, -13, -14, 0, -26);
      const grad = c.createLinearGradient(-10, 0, 10, 0);
      grad.addColorStop(0, white ? '#dfe6ea' : '#ffbf2a'); grad.addColorStop(.5, white ? '#ffffff' : '#ffe680'); grad.addColorStop(1, white ? '#cfd8de' : '#f2a516');
      c.fillStyle = grad; c.fill();
      c.strokeStyle = white ? '#9aa8b2' : '#c98400'; c.lineWidth = 2; c.stroke();
      c.beginPath(); c.moveTo(0, -22); c.lineTo(0, 30); c.stroke();
    });
  }
  function spark(p) {
    if (sparks.length < 560) sparks.push(Object.assign({ z: 0, vx: 0, vy: 0, vz: 0, age: 0, rot: 0, vr: 0, g: 0, drag: 0, grow: 0 }, p));
  }
  function ringAt(x, y, size, color, life = .5, grow = 1.4) { spark({ kind: 'ring', x, y, size, color, life, grow }); }

  // A burst the moment the runner takes off, so each style reads at a glance.
  function launchExit(l, dx, dy) {
    const x = l.x + .5, y = l.y + .5, big = l.duck.mascot ? 1.3 : 1;
    if (l.fx === 'fire') {
      for (let i = 0; i < 18; i++) { const a = rnd(0, Math.PI * 2), v = rnd(.8, 2.4);
        spark({ kind: 'flame', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .8, vz: rnd(.4, 1.4), drag: 3, life: rnd(.35, .6), size: rnd(.4, .7) * big }); }
      ringAt(x, y, .3, '#ffb347', .45, 2.2);
      sample('water-run', .22, 1.6);
    } else if (l.fx === 'jet') {
      for (let i = 0; i < 22; i++) { const a = rnd(0, Math.PI * 2), v = rnd(1.5, 3.5);
        spark({ kind: 'smoke', x: x - dx * .3, y: y - dy * .3, vx: Math.cos(a) * v - dx * 1.5, vy: Math.sin(a) * v * .8 - dy * 1.5, vz: rnd(0, .4), drag: 3.2, life: rnd(.6, 1), size: rnd(.4, .7) * big, grow: 1.2 }); }
      ringAt(x, y, .25, '#fff2c4', .35, 3.2); ringAt(x, y, .2, '#ffd166', .5, 2);
      sample('water-run', .5, .55);
    } else if (l.fx === 'ball') {
      ringAt(x, y, .25, '#fff6c8', .4, 1.6);
    } else if (l.fx === 'flap') {
      for (let i = 0; i < 6; i++) spark({ kind: 'feather', white: !!l.duck.mascot, x: x + rnd(-.3, .3), y: y + rnd(-.3, .3), z: rnd(.2, .5), vx: rnd(-.8, .8), vy: rnd(-.6, .6), vz: rnd(.4, 1.1), g: 1.3, drag: 1.4, life: rnd(1.2, 1.7), size: rnd(.2, .28), rot: rnd(0, 6), vr: rnd(-5, 5), seed: rnd(0, 9) });
      sample('quack1', .3, 1.25);
    } else if (l.fx === 'rainbow') {
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2;
        spark({ kind: 'star', color: RAINBOW[i % 6], x, y, vx: Math.cos(a) * 2.2, vy: Math.sin(a) * 1.8, vz: rnd(.3, 1), g: .8, drag: 2.5, life: rnd(.6, .9), size: rnd(.25, .36), rot: rnd(0, 6), vr: rnd(-8, 8) }); }
      ringAt(x, y, .3, '#ffffff', .45, 2.4);
      sample('quack1', .26, 1.6);
    }
  }

  // Particles left along the way, emitted on a fixed clock so the trail stays even at any frame rate.
  function emitExit(l, px, py, dx, dy, dt) {
    const big = l.duck.mascot ? 1.25 : 1, qx = -dy, qy = dx;
    l.emit = (l.emit || 0) + dt * (reducedMotion.matches ? .4 : 1);
    // The jet glows while it charges; everything else starts once the runner moves.
    if (!l.d && l.fx !== 'jet') { l.emit = 0; return; }
    while (l.emit > .016) {
      l.emit -= .016; const n = l.tick = (l.tick || 0) + 1;
      if (l.fx === 'fire') {
        for (let i = 0; i < 2; i++) { const side = rnd(-.17, .17);
          spark({ kind: 'flame', x: px - dx * .3 + qx * side, y: py - dy * .3 + qy * side, vx: -dx * rnd(.1, .7) + qx * rnd(-.3, .3), vy: -dy * rnd(.1, .7) + qy * rnd(-.3, .3), vz: rnd(.5, 1.3), life: rnd(.45, .8), size: rnd(.42, .66) * big }); }
        // Flames that stay put make the burning track left on the water.
        if (n % 3 === 0) spark({ kind: 'flame', x: px - dx * .4 + qx * rnd(-.08, .08), y: py - dy * .4 + qy * rnd(-.08, .08), vz: .22, life: rnd(.95, 1.35), size: rnd(.42, .55) * big });
        if (n % 2 === 0) spark({ kind: 'ember', x: px - dx * .3, y: py - dy * .3, z: .2, vx: rnd(-.9, .9), vy: rnd(-.9, .9), vz: rnd(1.6, 2.7), g: 3.6, life: rnd(.6, 1), size: rnd(.06, .1) });
        if (n % 7 === 0) spark({ kind: 'smoke', x: px - dx * .6, y: py - dy * .6, z: .6, vz: .7, life: rnd(.9, 1.3), size: .35 * big, grow: .9, dark: true });
      } else if (l.fx === 'jet') {
        const charge = l.d ? 1 : Math.min(1, l.age / windup);
        const nx = px - dx * .42 * big, ny = py - dy * .42 * big;
        for (let i = 0; i < (l.d ? 3 : 1); i++)
          spark({ kind: 'flame', x: nx, y: ny, z: .05, vx: -dx * rnd(3, 7) * charge + qx * rnd(-.5, .5), vy: -dy * rnd(3, 7) * charge + qy * rnd(-.5, .5), vz: rnd(0, .3), life: rnd(.18, .32), size: rnd(.3, .46) * big * (.5 + charge * .5) });
        if (l.d && n % 2 === 0) spark({ kind: 'smoke', x: px - dx * .9, y: py - dy * .9, vx: -dx * rnd(.8, 1.8) + qx * rnd(-.5, .5), vy: -dy * rnd(.8, 1.8) + qy * rnd(-.5, .5), vz: rnd(.1, .4), drag: 1.8, life: rnd(.7, 1.1), size: rnd(.38, .5) * big, grow: 1.3 });
        if (l.d && n % 3 === 0) spark({ kind: 'ember', x: nx, y: ny, z: .1, vx: -dx * rnd(2, 4) + qx * rnd(-1.5, 1.5), vy: -dy * rnd(2, 4) + qy * rnd(-1.5, 1.5), vz: rnd(.6, 1.6), g: 3, life: rnd(.4, .7), size: rnd(.05, .09) });
      } else if (l.fx === 'flap') {
        if (n % 9 === 0) spark({ kind: 'feather', white: !!l.duck.mascot, x: px + rnd(-.25, .25), y: py + rnd(-.25, .25), z: .35, vx: -dx * rnd(.3, .9) + rnd(-.4, .4), vy: -dy * rnd(.3, .9) + rnd(-.4, .4), vz: rnd(.2, .7), g: 1.2, drag: 1.5, life: rnd(1.2, 1.6), size: rnd(.18, .26), rot: rnd(0, 6), vr: rnd(-6, 6), seed: rnd(0, 9) });
        if (n % 4 === 0) spark({ kind: 'twinkle', color: '#fffbe0', x: px - dx * rnd(.3, .9) + qx * rnd(-.4, .4), y: py - dy * rnd(.3, .9) + qy * rnd(-.4, .4), z: .3, life: .35, size: rnd(.1, .18) });
      } else if (l.fx === 'rainbow') {
        if (n % 3 === 0) spark({ kind: 'star', color: RAINBOW[Math.floor(Math.random() * 6)], x: px - dx * .3 + qx * rnd(-.25, .25), y: py - dy * .3 + qy * rnd(-.25, .25), z: .1, vx: -dx * rnd(.2, .8) + qx * rnd(-1, 1), vy: -dy * rnd(.2, .8) + qy * rnd(-1, 1), vz: rnd(.3, 1), g: .7, drag: 1, life: rnd(.6, 1), size: rnd(.2, .34), rot: rnd(0, 6), vr: rnd(-8, 8) });
        if (n % 2 === 0) spark({ kind: 'twinkle', color: '#ffffff', x: px - dx * rnd(.4, 2.6) + qx * rnd(-.35, .35), y: py - dy * rnd(.4, 2.6) + qy * rnd(-.35, .35), z: .05, life: rnd(.3, .5), size: rnd(.12, .24) });
      }
    }
    // Ball bounces and wing beats each touch the water once per cycle.
    if (l.fx === 'ball' && l.d) {
      const hop = Math.floor(l.d / BALL_HOP);
      if (hop !== (l.hop ?? 0)) {
        l.hop = hop;
        splashAt(px, py, 7, .6, .8); ringAt(px, py, .22, '#effffb', .45, 1.5);
        waterSound('land', .26, 50);
      }
    }
    if (l.fx === 'flap') {
      const beat = Math.floor(l.age * 28 / (Math.PI * 2));
      if (beat !== (l.beat ?? -1)) { l.beat = beat; if (l.age > .15) ringAt(px, py, .2, '#e6fff7', .5, 1.1); }
    }
  }
  const BALL_HOP = 1.25;
  function updateSparks(dt) {
    for (const p of sparks) {
      p.age += dt;
      if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; if (p.kind === 'feather') p.vz = Math.max(p.vz, -.5); }
      p.vz -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      if (p.kind === 'feather') { p.x += Math.sin(p.age * 5 + p.seed) * dt * .7; if (p.z < 0) { p.z = 0; p.vz = 0; p.vr *= .9; } }
      else if (p.kind === 'ember' && p.z < 0) p.age = p.life;
    }
    sparks = sparks.filter(p => p.age < p.life);
  }
  const FLAME_MID = [255, 140, 36], FLAME_COOL = [220, 54, 22];
  function drawSparks() {
    if (!sparks.length) return;
    ctx.save();
    // Smoke, rings and feathers sit on the water normally; fire and stars add light.
    for (const p of sparks) {
      const t = p.age / p.life, x = ox + p.x * cell, y = oy + p.y * cell - p.z * cell;
      if (p.kind === 'smoke') {
        const r = cell * p.size * (1 + p.grow * t);
        ctx.globalAlpha = (p.dark ? .32 : .42) * (1 - t) * Math.min(1, t * 6);
        const img = p.dark ? glowSprite(70, 60, 60) : glowSprite(236, 240, 245);
        ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
      } else if (p.kind === 'ring') {
        const r = cell * (p.size + p.grow * t);
        ctx.globalAlpha = (1 - t) * .85;
        ellipse(x, y, r, r * .78, null, p.color, Math.max(1.5, cell * .06 * (1 - t)));
      } else if (p.kind === 'flame') {
        const r = cell * p.size * (t < .12 ? .55 + t / .12 * .45 : 1 - (t - .12) * .6);
        const wob = Math.sin(p.age * 22 + p.x * 7) * .12;
        ctx.globalAlpha = Math.min(1, Math.pow(1 - t, .8) * 1.1);
        ctx.save(); ctx.translate(x, y); ctx.rotate(wob);
        ctx.drawImage(flameSprite(t < .3 ? 0 : t < .62 ? 1 : 2), -r * .8, -r * 1.5, r * 1.6, r * 1.9);
        ctx.restore();
      } else if (p.kind === 'feather') {
        const r = cell * p.size;
        ctx.globalAlpha = Math.min(1, (1 - t) * 3);
        if (p.z > .02) ellipse(ox + p.x * cell, oy + p.y * cell, r * .35, r * .2, 'rgba(0,0,0,.12)');
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.scale(1, .55 + .45 * Math.abs(Math.sin(p.age * 4 + p.seed)));
        ctx.drawImage(featherSprite(p.white), -r, -r, r * 2, r * 2); ctx.restore();
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const p of sparks) {
      const t = p.age / p.life, x = ox + p.x * cell, y = oy + p.y * cell - p.z * cell;
      if (p.kind === 'flame') {
        // A faint warm halo; the flame body itself is drawn above with normal blending so it stays orange.
        const c = t < .3 ? FLAME_MID : FLAME_COOL, r = cell * p.size * 1.1;
        ctx.globalAlpha = .16 * (1 - t);
        ctx.drawImage(glowSprite(c[0], c[1], c[2]), x - r, y - r * 1.1, r * 2, r * 2);
      } else if (p.kind === 'ember') {
        const r = cell * p.size * 2.2;
        ctx.globalAlpha = (1 - t) * (.7 + .3 * Math.sin(p.age * 40));
        ctx.drawImage(glowSprite(255, 190, 80), x - r, y - r, r * 2, r * 2);
      } else if (p.kind === 'star') {
        const r = cell * p.size * (t < .15 ? t / .15 : 1) * (1 + .15 * Math.sin(p.age * 18));
        ctx.globalAlpha = Math.min(1, (1 - t) * 1.8);
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.drawImage(starSprite(p.color), -r, -r, r * 2, r * 2); ctx.restore();
      } else if (p.kind === 'twinkle') {
        const r = cell * p.size * Math.sin(Math.PI * t);
        ctx.globalAlpha = .95; ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1, cell * .025); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
        const k = r * .7; ctx.drawImage(glowSprite(255, 255, 255), x - k, y - k, k * 2, k * 2);
      }
    }
    ctx.restore();
  }

  // A long flame from the tail, with a white-blue core and shock diamonds.
  function drawJetFlame(x, y, heading, l, time) {
    const big = l.duck.mascot ? 1.18 : 1;
    const charge = l.d ? 1 : Math.min(1, l.age / windup);
    const flick = 1 + .14 * Math.sin(time * 70) + .08 * Math.sin(time * 113);
    const L = cell * (l.d ? 1.9 : .5 * charge) * flick * big, w = cell * .19 * big, tail = -cell * .36 * big;
    ctx.save(); ctx.translate(x, y); ctx.rotate(heading);
    const outer = ctx.createLinearGradient(tail, 0, tail - L, 0);
    outer.addColorStop(0, 'rgba(255,190,60,.95)'); outer.addColorStop(.3, 'rgba(255,110,20,.85)'); outer.addColorStop(.7, 'rgba(225,50,15,.5)'); outer.addColorStop(1, 'rgba(180,30,10,0)');
    ctx.fillStyle = outer;
    ctx.beginPath(); ctx.moveTo(tail, -w);
    ctx.quadraticCurveTo(tail - L * .35, -w * 1.35, tail - L, 0);
    ctx.quadraticCurveTo(tail - L * .35, w * 1.35, tail, w); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    const core = ctx.createLinearGradient(tail, 0, tail - L * .62, 0);
    core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(.4, 'rgba(140,215,255,.85)'); core.addColorStop(1, 'rgba(80,140,255,0)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.moveTo(tail, -w * .5);
    ctx.quadraticCurveTo(tail - L * .25, -w * .55, tail - L * .62, 0);
    ctx.quadraticCurveTo(tail - L * .25, w * .55, tail, w * .5); ctx.closePath(); ctx.fill();
    if (l.d) for (let i = 1; i <= 3; i++) {
      const sx = tail - L * (.12 + i * .13), k = w * (.5 - i * .1);
      ctx.globalAlpha = .9 - i * .2;
      ctx.drawImage(glowSprite(255, 255, 255), sx - k * 1.4, -k, k * 2.8, k * 2);
    }
    ctx.globalAlpha = .55; const n = cell * .36 * big * (.6 + .4 * charge);
    ctx.drawImage(glowSprite(255, 230, 170), tail - n, -n, n * 2, n * 2);
    // Speed lines streaming past.
    if (l.d) {
      ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.2, cell * .03);
      for (let i = 0; i < 4; i++) {
        const lane = (i - 1.5) * cell * .26, off = ((time * 9 + i * .37) % 1) * cell * 1.2;
        ctx.globalAlpha = .55;
        ctx.beginPath(); ctx.moveTo(tail - cell * .2 - off, lane); ctx.lineTo(tail - cell * .75 - off, lane); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Six bands ripple out behind the duck and taper towards the tail.
  function drawRainbow(l, time) {
    if (!l.d) return;
    const [dx, dy] = R.DIRS[l.duck.dir], qx = -dy, qy = dx;
    const head = l.d - .2, tailD = Math.max(0, l.d - 3.4), steps = 16, band = .09 * (l.duck.mascot ? 1.2 : 1);
    if (head <= tailD) return;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = band * cell * 1.15;
    for (let b = 0; b < 6; b++) {
      ctx.strokeStyle = RAINBOW[b];
      let prev = null;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps, d = tailD + (head - tailD) * f;
        const wave = Math.sin(d * 3.2 - time * 10) * .09 * (1 - f * .8);
        const off = ((b - 2.5) * band) * (.35 + .65 * f) + wave;
        const px = ox + (l.x + .5 + dx * d + qx * off) * cell, py = oy + (l.y + .5 + dy * d + qy * off) * cell;
        if (prev) { ctx.globalAlpha = .9 * f; ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(px, py); ctx.stroke(); }
        prev = [px, py];
      }
    }
    // A white sheen down the middle.
    ctx.globalCompositeOperation = 'lighter';
    const hx = ox + (l.x + .5 + dx * l.d) * cell, hy = oy + (l.y + .5 + dy * l.d) * cell, r = cell * .7;
    ctx.globalAlpha = .4; ctx.drawImage(glowSprite(255, 250, 220), hx - r, hy - r, r * 2, r * 2);
    ctx.restore();
  }

  function drawRunner(l, time) {
    const [dx, dy] = R.DIRS[l.duck.dir], heading = ANGLE[l.duck.dir];
    const x = ox + (l.x + .5 + dx * l.d) * cell, y = oy + (l.y + .5 + dy * l.d) * cell;
    const p = Math.min(1, l.age / windup), squeeze = Math.sin(Math.PI * p);
    if (l.fx === 'ball' && l.d) { drawBall(l, x, y, time); return; }
    if (l.fx === 'jet') drawJetFlame(x, y, heading, l, time);
    if (l.fx === 'fire') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .3 + .12 * Math.sin(time * 30);
      const r = cell * .75; ctx.drawImage(glowSprite(255, 140, 40), x - r, y - r, r * 2, r * 2); ctx.restore();
    }
    let lift = 0, shadow = true;
    if (l.fx === 'flap') {
      const beat = Math.sin(l.age * 28);
      lift = Math.min(1, l.age / .35) * .34 + beat * .04;
      l.duck.flap = .5 + .5 * beat;
      shadow = false;
      ellipse(x, y + cell * .05, cell * .3 * (1 - lift * .5), cell * .22 * (1 - lift * .5), 'rgba(0,0,0,.16)');
    }
    ctx.save(); ctx.translate(x - dx * cell * .07 * squeeze, y - dy * cell * .07 * squeeze - lift * cell);
    ctx.rotate(Math.sin(p * Math.PI * 5) * squeeze * .22);
    const up = 1 + lift * .35;
    ctx.scale((1 + squeeze * (dy ? .13 : -.12)) * up, (1 + squeeze * (dx ? .13 : -.12)) * up);
    duckShape(l.duck, 0, 0, cell, time * 2, squeeze > .5 ? 1 : 0, undefined, shadow);
    ctx.restore();
  }

  // The duck curls into a glossy ball that rolls and bounces across the pond.
  function drawBall(l, x, y, time) {
    const [dx, dy] = R.DIRS[l.duck.dir], m = l.duck.mascot;
    const hop = Math.floor(l.d / BALL_HOP), u = (l.d % BALL_HOP) / BALL_HOP;
    const amp = hop === 0 ? .75 : .55, h = amp * Math.sin(Math.PI * u);
    const land = Math.max(0, 1 - Math.min(u, 1 - u) / .1), squash = land * .22;
    const r = cell * .44 * (m ? 1.18 : 1), sc = 1 + h * .45;
    ellipse(x, y + cell * .08, r * (1 - h * .45), r * .55 * (1 - h * .45), `rgba(0,0,0,${.2 - h * .12})`);
    const spin = (dx || -dy) * l.d / .42;
    // Motion arcs trailing the spin.
    ctx.save(); ctx.translate(x, y - h * cell); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.5, cell * .04);
    const back = Math.atan2(-dy, -dx);
    for (let i = 0; i < 3; i++) { const rr = r * sc * (1.18 + i * .16); ctx.globalAlpha = .6 - i * .17;
      ctx.beginPath(); ctx.arc(0, 0, rr, back - .55 + i * .08, back + .55 - i * .08); ctx.stroke(); }
    ctx.restore();
    ctx.save(); ctx.translate(x, y - h * cell);
    ctx.scale(sc * (1 + squash), sc * (1 - squash));
    const base = ctx.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r);
    base.addColorStop(0, m ? '#ffffff' : '#fff2a0'); base.addColorStop(1, m ? '#c9d3d8' : '#f1b400');
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = base; ctx.fill();
    ctx.save(); ctx.clip(); ctx.rotate(spin);
    duckShape(l.duck, 0, 0, cell * .98, time, 0, -Math.PI / 2, false);
    ctx.restore();
    const shine = ctx.createRadialGradient(-r * .35, -r * .42, 0, -r * .35, -r * .42, r * .62);
    shine.addColorStop(0, 'rgba(255,255,255,.85)'); shine.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shine; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    const rim = ctx.createRadialGradient(0, 0, r * .6, 0, 0, r);
    rim.addColorStop(0, 'rgba(120,70,0,0)'); rim.addColorStop(1, m ? 'rgba(60,80,90,.35)' : 'rgba(150,80,0,.45)');
    ctx.fillStyle = rim; ctx.fill();
    ctx.lineWidth = Math.max(1.5, cell * .035); ctx.strokeStyle = m ? '#8fa0aa' : '#c98400'; ctx.stroke();
    ctx.restore();
  }

  function updateSpray(dt) {
    for (const d of drops) {
      d.age += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.vz -= 9.5 * dt;
      if (d.z <= 0 && d.vz < 0 && !d.landed) {
        d.landed = true;
        if (d.r > .035 && foam.length < 160) foam.push({x: d.x, y: d.y, age: 0, life: .35, size: .07});
      }
    }
    drops = drops.filter(d => !d.landed && d.age < 1.4);
    for (const f of foam) f.age += dt;
    foam = foam.filter(f => f.age < f.life);
  }
  function drawFoam() {
    ctx.save();
    for (const f of foam) {
      const p = f.age / f.life, x = ox + f.x * cell, y = oy + f.y * cell;
      ctx.globalAlpha = (1 - p) * .75;
      ellipse(x, y, cell * f.size * (.5 + p), cell * f.size * (.36 + p * .7), null, '#e3fff6', Math.max(1, cell * .03 * (1 - p)));
    }
    ctx.restore();
  }
  // Two foam lines open out behind each runner, back towards where it started.
  function drawWakes() {
    ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = '#ecfffa';
    for (const l of leaving) {
      if (!l.d || l.fx === 'ball' || l.fx === 'flap') continue;
      const [dx, dy] = R.DIRS[l.duck.dir], len = Math.min(l.d, 2.6);
      // Fade as the runner leaves the pond edge.
      const hx0 = l.x + .5 + dx * l.d, hy0 = l.y + .5 + dy * l.d;
      const over = Math.max(-hx0, -hy0, hx0 - board.cols, hy0 - board.rows, 0);
      const fade = Math.max(0, 1 - over / 1.1);
      if (!fade) continue;
      const hx = ox + (l.x + .5 + dx * (l.d - .18)) * cell, hy = oy + (l.y + .5 + dy * (l.d - .18)) * cell;
      const spread = cell * (.12 + .2 * len / 2.6);
      ctx.globalAlpha = .6 * fade; ctx.lineWidth = Math.max(1.5, cell * .045);
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(hx, hy);
        ctx.quadraticCurveTo(hx - dx * len * cell * .5 + dy * spread * side * .7, hy - dy * len * cell * .5 + dx * spread * side * .7,
          hx - dx * len * cell + dy * spread * side, hy - dy * len * cell + dx * spread * side);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  // Spray is batched into a few paths: hundreds of separate fills per frame made busy moments stutter.
  function drawDrops() {
    if (!drops.length) return;
    ctx.save();
    const shadows = new Path2D(), bodies = new Path2D(), shines = new Path2D(), shells = [];
    for (const d of drops) {
      if (d.shell) { shells.push(d); continue; }
      const x = ox + d.x * cell, y = oy + d.y * cell, r = Math.max(1.2, d.r * cell), top = y - d.z * cell;
      shadows.moveTo(x + r * .9, y + 1); shadows.ellipse(x, y + 1, r * .9, r * .5, 0, 0, Math.PI * 2);
      bodies.moveTo(x + r, top); bodies.ellipse(x, top, r, r * 1.12, 0, 0, Math.PI * 2);
      shines.moveTo(x - r * .3 + r * .32, top - r * .35); shines.ellipse(x - r * .3, top - r * .35, r * .32, r * .26, 0, 0, Math.PI * 2);
    }
    ctx.globalAlpha = .28; ctx.fillStyle = '#0b4b55'; ctx.fill(shadows);
    ctx.globalAlpha = .95; ctx.fillStyle = '#dffbff'; ctx.fill(bodies);
    ctx.strokeStyle = 'rgba(90,190,210,.8)'; ctx.lineWidth = Math.max(.8, cell * .012); ctx.stroke(bodies);
    ctx.fillStyle = '#fff'; ctx.fill(shines);
    for (const d of shells) {
      const x = ox + d.x * cell, y = oy + d.y * cell, r = Math.max(1.2, d.r * cell);
      ctx.globalAlpha = Math.min(1, 1.6 - d.age) * .95;
      ctx.fillStyle = '#fff4dc'; ctx.strokeStyle = '#b99a62'; ctx.lineWidth = Math.max(.8, r * .3);
      ctx.beginPath(); ctx.moveTo(x - r, y - d.z * cell); ctx.lineTo(x + r * .2, y - d.z * cell - r * 1.2); ctx.lineTo(x + r, y - d.z * cell + r * .4); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  function beginArrival() {
    const flock = [];
    const middle = (board.cols-1)/2;
    let end = 0;
    board.grid.forEach((row,y) => row.forEach((duck,x) => {
      if (!duck) return;
      const landX = middle + (x-middle)*.68;
      const landY = y + .36;
      const delay = .52*y/board.rows + .17*((x+2*y)%3);
      const walk = .55 + .21*Math.hypot(x-landX, y-landY);
      end = Math.max(end, delay+.59+walk+.16);
      flock.push({duck,x,y,landX,landY,delay,walk});
    }));
    if (flock.length) waterSound('duck-drop', .32, 300);
    return {flock,age:0,end};
  }
  function finishArrival() {
    arrival = null;
    resetIdle(); coach();
  }
  function start(level, resume = false) {
    stopCelebration();
    const prior = resume && save.nest;
    const restoring = prior && prior.level === level && Array.isArray(prior.removed) &&
        Number.isInteger(prior.hearts) && prior.hearts >= 0 && prior.hearts <= 3 &&
        (level < 13 || prior.v === 2);
    board = R.generate(level, !restoring || prior.keyGates === true);
    if (account) {
      moves = restoring ? (account.state?.moves || []).slice() : [];
      if (!resume && account.state) account.record(level, moves);
    }
    const now = performance.now() / 1000;
    board.grid.forEach((row, y) => row.forEach((duck, x) => {
      if (duck) { duck.nextGlance = now + 1 + Math.random() * 7; duck.id = y * board.cols + x; }
    }));
    hearts = 3; bumps = 0;
    if (restoring) {
      for (const id of prior.removed) {
        const row = board.grid[Math.floor(id / board.cols)], x = id % board.cols;
        if (row && row[x] && !row[x].mascot) row[x] = null;
      }
      hearts = prior.hearts; bumps = prior.bumps;
      for (const row of board.grid) for (const duck of row) {
        if (!duck) continue;
        if (prior.awake?.includes(duck.id)) { duck.sleepy = false; duck.woke = true; }
        if (prior.turned?.includes(duck.id)) { duck.dir = R.CW[duck.dir]; duck.stubborn = false; duck.turned = true; }
      }
      hatchEggs(true);
    }
    combo = 0; lastExit = 0; cheered = false;
    leaving = []; effects = []; drops = []; foam = []; sparks = []; resetIdle(); done = false;
    $('level').textContent = level;
    document.body.dataset.pond = ponds[Math.floor((level - 1) / 3) % ponds.length];
    $('tip').textContent = board.locks?.length ? t('พาเป็ดที่มีกุญแจออก เพื่อเปิดประตูรูปเดียวกัน', "Free the key duck to open the matching gate.") : board.gates ? t('ปล่อยเป็ดผ่านช่องลูกศร · เคลียร์ตัวที่ขวางก่อน', "Guide the ducks through the arrows. Clear the path first.") : t('แตะลูกเป็ดให้เดินไปทางที่หันหน้า', "Tap a duckling to send it the way it faces.");
    $('tip').style.opacity = level <= 5 || board.locks?.some(gate => board.grid[gate.y][gate.x]) ? 1 : 0;
    tut = null;
    if (level === 1 && !save.tutorial) { const f = R.freeDuck(board); tut = { step: 1, x: f[0], y: f[1] }; }
    arrival = !restoring && !reducedMotion.matches ? beginArrival() : null;
    hud(); layout(); coach(); syncMusic();
    if (!resume) { delete save.nest; store(); }
    introduceNewDucks();
  }

  // ---------- special ducks ----------
  const NEW_DUCKS = [
    ['sleepy', t('เป็ดขี้เซา 💤', "Sleepy duck 💤"), t('เป็ดตัวที่มี Zz กำลังหลับอยู่\nแตะครั้งแรกเพื่อปลุก แล้วแตะอีกครั้งให้มันวิ่งออก\nการปลุกไม่เสียหัวใจ', "Tap a sleeping duck once to wake it, then again to let it run. Waking it costs no hearts.")],
    ['stubborn', t('เป็ดดื้อ ↻', "Stubborn duck ↻"), t('เป็ดที่มีลูกศรวงกลมสีส้ม จะหันขวาก่อน 1 ครั้งแล้วค่อยวิ่ง\nดูลูกศรให้ดี มันไม่ได้วิ่งไปทางที่หันหน้าอยู่!', "A duck with an orange arrow turns right once before running. Check its new direction!")],
    ['egg', t('ไข่เป็ด 🥚', "Duck egg 🥚"), t('ไข่จะขวางทางเหมือนเป็ด\nพาเป็ดที่อยู่รอบไข่ทั้ง 4 ทิศออกให้หมด ไข่จะฟักเป็นลูกเป็ด', "Eggs block the path. Clear the four neighboring spaces to hatch a duckling.")],
  ];
  function introduceNewDucks() {
    save.seen = save.seen || [];
    const present = new Set();
    for (const row of board.grid) for (const d of row) {
      if (d?.sleepy) present.add('sleepy'); if (d?.stubborn) present.add('stubborn'); if (d?.egg) present.add('egg');
    }
    const fresh = NEW_DUCKS.filter(([kind]) => present.has(kind) && !save.seen.includes(kind));
    if (!fresh.length) return;
    save.seen.push(...fresh.map(([kind]) => kind)); store();
    const show = i => {
      if (i >= fresh.length) return;
      const [, title, body] = fresh[i];
      dialog(t('เป็ดแบบใหม่! ', "Meet the ") + title, null, body, t('เข้าใจแล้ว', "Got it"), () => show(i + 1));
      $('dlgSound').hidden = true;
    };
    show(0);
  }
  function hatchEggs(silent) {
    board.grid.forEach((row, y) => row.forEach((duck, x) => {
      if (!duck?.egg || !R.hatchable(board, x, y)) return;
      duck.egg = false;
      if (silent) return;
      duck.popStart = performance.now() / 1000;
      for (let i = 0; i < 14 && drops.length < 450; i++) {
        const a = Math.random() * Math.PI * 2, v = .6 + Math.random() * .9;
        drops.push({x: x + .5, y: y + .5, z: .15, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .75,
          vz: 1.8 + Math.random() * 1.6, r: .03 + Math.random() * .03, age: 0, shell: true});
      }
      say(x, y, t('ฟักแล้ว!', "Hatched!"));
      sample('quack1', .4, 1.45);
    }));
  }
  function mascotAt() {
    for (let y = 0; y < board.rows; y++) for (let x = 0; x < board.cols; x++) if (board.grid[y][x]?.mascot) return [x, y];
    return null;
  }
  function mascotReact(text, hop) {
    const m = mascotAt(); if (!m) return;
    say(m[0], m[1], text);
    effects.push({ kind: hop ? 'hop' : 'shake', x: m[0], y: m[1], t: 0 });
  }

  // ---------- tutorial: dark screen, a spotlight and a pointing hand ----------
  const COACH = {
    1: t('แตะลูกเป็ดตัวนี้ 👆<small>ลูกเป็ดจะเดินออกไปทางที่หันหน้า</small>', "Tap this duckling 👆<small>It runs in the direction it faces.</small>"),
    2: t('ตัวนี้มีเพื่อนขวางทางอยู่ แตะแล้วจะชน<small>ต้องพาตัวที่ขวางออกก่อน · แตะที่ไหนก็ได้เพื่อไปต่อ</small>', "This duckling is blocked.<small>Free the duck in front first. Tap anywhere to continue.</small>"),
    3: t('เป็ดหัวหม้อจะออกเป็นตัวสุดท้าย<small>พาลูก ๆ ออกให้หมดนะ · แตะเพื่อเริ่มเล่น</small>', "Pot Duck leaves last.<small>Free all the ducklings first. Tap to play.</small>"),
  };
  function coach() {
    const el = $('coach');
    if (arrival || !tut) { el.hidden = true; return; }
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
    $('points').textContent = (account ? account.state?.points || 0 : Object.keys(save.stars).length * pointsPerLevel).toLocaleString(document.documentElement.lang);
    setMeter($('hearts'), hearts, t('หัวใจ', "Hearts"), '♥');
    setMeter($('starsNow'), R.stars(bumps), t('ดาว', "Stars"), '★');
  }

  function setMeter(meter, value, name, glyph) {
    meter.setAttribute('aria-label', name + ' ' + value + t(' จาก 3', " of 3"));
    if (!meter.childElementCount) {
      for (let i = 0; i < 3; i++) {
        const icon = document.createElement('span');
        icon.textContent = glyph;
        icon.setAttribute('aria-hidden', 'true');
        meter.appendChild(icon);
      }
    }
    Array.from(meter.children).forEach((icon, i) => icon.classList.toggle('empty', i >= value));
  }

  function checkpoint() {
    if (!save.tutorial && board.level === 1) return;
    const removed = [];
    board.grid.forEach((row,y) => row.forEach((duck,x) => {
      if (!duck) removed.push(y * board.cols + x);
    }));
    const awake = [], turned = [];
    for (const row of board.grid) for (const d of row) {
      if (d?.woke) awake.push(d.id); if (d?.turned) turned.push(d.id);
    }
    save.nest = {v: 2, level: board.level, keyGates: !!board.locks, hearts, bumps, removed, awake, turned}; store();
  }

  function loseHeart() {
    hearts--; bumps++; hud(); checkpoint();
    if (hearts === 0) showLoss();
  }

  let lossGuardTimer = 0;
  function unlockLossChoices() {
    if (!lossGuardTimer) return;
    clearTimeout(lossGuardTimer);
    lossGuardTimer = 0;
    $('overlay').classList.remove('loss-guard');
    $('dlgMain').disabled = $('reward').disabled = false;
  }
  function guardLossChoices() {
    clearTimeout(lossGuardTimer);
    $('overlay').classList.add('loss-guard');
    $('dlgMain').disabled = $('reward').disabled = true;
    lossGuardTimer = setTimeout(unlockLossChoices, 850);
  }
  for (const event of ['pointerdown','pointerup','pointercancel']) {
    document.addEventListener(event, () => { if (lossGuardTimer) guardLossChoices(); }, true);
  }

  function showLoss(message = t('เริ่มด่านนี้ใหม่ได้เลย', "Try this level again.")) {
    dialog(t('หัวใจหมด', "Out of hearts"), null, message, t('เริ่มด่านนี้ใหม่', "Restart level"), () => start(board.level));
    $('dlgSound').hidden = true;
    $('reward').hidden = !window.PotDuckAds?.showRewarded; $('reward').disabled = false;
    $('reward').textContent = t('ดูวิดีโอ  +2 ♥', "Watch video for +2 ♥");
    guardLossChoices();
  }

  $('reward').onclick = () => {
    if (hearts || pendingReward) return;
    const ads = window.PotDuckAds;
    if (!ads || !ads.showRewarded) { showLoss(t('อัปเดตแอปเป็นรุ่น 0.7-test ขึ้นไปเพื่อดูวิดีโอ', "Video unavailable")); return; }
    rewardKind = 'hearts'; pendingReward = ++rewardRequest;
    $('reward').disabled = true; $('dlgMain').disabled = true;
    $('dlgBody').textContent = t('กำลังเปิดวิดีโอ…', "Opening video…");
    try { ads.showRewarded(pendingReward); } catch (e) { window.__potduckRewardDone(pendingReward, 0); }
  };

  window.__potduckRewardDone = (request, status) => {
    if (!pendingReward || request !== pendingReward) return;
    pendingReward = 0; $('dlgMain').disabled = false;
    if (rewardKind === 'stars') {
      if (status === 2) { save.bonus = (save.bonus || 0) + VIDEO_STARS; save.vidCount = (save.vidCount || 0) + 1; store(); }
      openShop(status === 2 ? t('ได้ ★ ', "Earned ★ ") + VIDEO_STARS + t(' แล้ว! มี ★ ', "! Balance ★ ") + wallet() : status === 1 ? t('ดูวิดีโอจนจบเพื่อรับดาว', "Finish the video to collect stars.") : t('วิดีโอยังไม่พร้อม ลองใหม่อีกครั้ง', "Video unavailable. Try again later."));
      return;
    }
    if (status !== 2) {
      showLoss(status === 1 ? t('ดูวิดีโอจนจบเพื่อรับหัวใจ', "Finish the video to collect hearts.") : t('วิดีโอยังไม่พร้อม ลองอีกครั้งหรือเริ่มด่านใหม่', "Video unavailable. Try again or restart."));
      return;
    }
    if (account) {
      const current = account.state;
      if (current?.level !== board.level || current.moves.at(-1) !== -1) { location.reload(); return; }
      moves = current.moves.slice();
    }
    hearts = 2; hud(); checkpoint(); $('overlay').hidden = true; syncMusic();
  };

  function tap(x, y) {
    if (!$('overlay').hidden || !$('ad').hidden || !hearts) return;
    if (arrival) { finishArrival(); return; }
    if (tut) {
      if (tut.step !== 1) { tutorialNext(); return; }
      if (x !== tut.x || y !== tut.y) return;
    }
    if (done || x < 0 || y < 0 || x >= board.cols || y >= board.rows) return;
    const duck = board.grid[y][x];
    if (!duck) return;
    if (account && !duck.egg) {
      moves.push(y * board.cols + x);
      account.record(board.level, moves);
    }
    resetIdle(); tapTone(.025);
    if (window.PotDuckTouch) window.PotDuckTouch.tap();
    else if (navigator.vibrate) navigator.vibrate(24);
    effects.push({ kind: 'ripple', x, y, t: 0 });
    if (duck.mascot && R.ducklingsLeft(board) > 0) {
      say(x, y, t('รอลูก ๆ ออกก่อนนะ', "Ducklings first!")); effects.push({ kind: 'shake', x, y, t: 0 });
      combo = 0; loseHeart(); return;
    }
    if (duck.egg) {
      say(x, y, t('ยังไม่ฟัก', "Still an egg!")); effects.push({ kind: 'shake', x, y, t: 0 }); return;
    }
    if (duck.sleepy) {
      duck.sleepy = false; duck.woke = true; duck.nextGlance = performance.now() / 1000;
      say(x, y, t('ตื่นแล้ว!', "Awake!")); effects.push({ kind: 'hop', x, y, t: 0 });
      sample('quack1', .3, 1.2); checkpoint(); return;
    }
    if (duck.stubborn) {
      duck.stubborn = false; duck.turned = true;
      duck.dir = R.CW[duck.dir]; duck.turnStart = performance.now() / 1000;
    }
    const block = R.blocker(board, x, y);
    if (block) {
      const atGate = block[0] < 0 || block[0] >= board.cols || block[1] < 0 || block[1] >= board.rows;
      say(x, y, atGate ? t('ประตูยังล็อก', "Gate locked") : t('ก้าบ!', "Quack!"));
      effects.push({ kind: 'bump', x, y, t: 0 }, { kind: 'shake', x: block[0], y: block[1], t: 0 });
      combo = 0;
      if (!duck.mascot) mascotReact(t('โอ๊ะ!', "Oops!"), false);
      loseHeart(); return;
    }
    board.grid[y][x] = null;
    if (!duck.mascot) {
      const now = performance.now();
      combo = now - lastExit < 1100 ? combo + 1 : 1; lastExit = now;
      if (combo >= 3) {
        effects = effects.filter(e => e.kind !== 'combo');
        effects.push({ kind: 'combo', x, y, text: t('ก้าบ x', "Quack ×") + combo + '!', t: 0 });
        sample('quack1', .32, Math.min(1 + .07 * (combo - 3), 1.6));
      }
      hatchEggs(false);
      const left = R.ducklingsLeft(board);
      if (left === 0) { mascotReact(t('ตาฉันแล้ว!', "My turn!"), true); sample('quack1', .4, .9, .15); }
      else if (left === 3 && !cheered) { cheered = true; mascotReact(t('อีกนิด!', "Almost!"), true); }
    }
    if (duck.key !== undefined) {
      const lock = board.locks[duck.key];
      const [dx,dy] = R.DIRS[lock.dir];
      effects.push({kind:'ripple', x:dx ? (dx<0 ? -.5 : board.cols-.5) : lock.lane,
        y:dy ? (dy<0 ? -.5 : board.rows-.5) : lock.lane, t:0});
      paintPen(boardDpr());
      if (board.locks.every(gate => !board.grid[gate.y][gate.x])) $('tip').style.opacity = 0;
    }
    leaving.push({ duck, x, y, d: 0, age: 0, fx: pickExit() });
    hud();
    if (tut) tutorialNext();
    if (duck.mascot) done = true; else checkpoint();
  }
  function say(x, y, text) { effects.push({ kind: 'say', x, y, text, t: 0 }); }

  async function win() {
    const level = board.level, s = R.stars(bumps);
    if (account) {
      try {
        await account.flush();
        if (!account.state || account.state.level !== level + 1) throw Error();
      } catch {
        dialog(t('รอบันทึก POTD', 'Saving POTD'), null,
          t('เมื่อเชื่อมต่อแล้ว ให้ลองบันทึกอีกครั้ง', 'Reconnect and retry to save your clear.'),
          t('ลองอีกครั้ง','Retry'), win);
        return;
      }
    }
    const firstClear = !Object.hasOwn(save.stars, level);
    save.stars[level] = Math.max(save.stars[level] || 0, s);
    // adDue stays saved until the ad step runs, so closing the app offline can't skip it.
    delete save.nest; save.level = level + 1; save.adDue = true; store(); hud();
    if (adAfter(level)) window.PotDuckAds?.prepareBreak?.();
    dialog(t('ผ่านด่าน ', "Level cleared · ") + level, s, account ? '+2,000 POTD' : firstClear ? t('+2,000 POTD ทดลอง', '+2,000 demo POTD') : t('ด่านนี้รับ POTD แล้ว', 'POTD already earned for this level'), t('ด่านต่อไป', "Next level"), () => adThen(() => start(save.level), adAfter(level)), true);
    celebrate();
  }

  // The next level needs an internet connection, so the level ads can load.
  // The installed shell answers every outside request from the page with 404,
  // so the page can only read the phone's own network state.
  const online = () => navigator.onLine !== false;
  function offlineGate(next, withAd) {
    dialog(t('ไม่มีอินเทอร์เน็ต', "Offline"), null,
      t('เชื่อมต่ออินเทอร์เน็ตก่อน\nจึงจะไปด่านต่อไปได้', "Connect to the internet to continue."), t('ลองอีกครั้ง', "Try again"), () => adThen(next, withAd));
    $('dlgSound').hidden = true;
  }
  const wait = ms => new Promise(done => setTimeout(done, ms));
  // Resolves true if an ad actually played. An instant answer means none was loaded yet.
  function playAd(ads) {
    return new Promise(resolve => {
      const asked = performance.now();
      const finish = () => {
        if (window.__potduckAdDone !== finish) return;
        window.__potduckAdDone = null;
        resolve(performance.now() - asked > 700);
      };
      window.__potduckAdDone = finish;
      try { ads.showInterstitial(); } catch (e) { finish(); }
    });
  }
  // Levels 1-3 run without ads. The internet check still applies to every level.
  const adAfter = clearedLevel => clearedLevel >= 3;
  async function adThen(next, withAd = true) {
    const ads = window.PotDuckAds;
    const go = () => { $('ad').hidden = true; delete save.adDue; store(); next(); };
    if (ads?.showLevelBreak && withAd) {
      $('ad').hidden = false; syncMusic();
      try { await ads.showLevelBreak(); }
      catch { /* No inventory or a network error should still lead into the level. */ }
      go(); return;
    }
    if (!ads || !ads.showInterstitial) { go(); return; }
    if (!online()) { offlineGate(next, withAd); return; }
    if (!withAd) { go(); return; }
    $('ad').hidden = false; syncMusic();
    // A missed ad starts a new load in the shell, so give it a couple of short chances.
    for (let attempt = 0; attempt < 3; attempt++) {
      if (await playAd(ads)) break;
      if (!online()) { $('ad').hidden = true; offlineGate(next, withAd); return; }
      if (attempt < 2) await wait(2000);
    }
    go();
  }

  // ---------- dialog ----------
  let onMain = null;
  const victorySkit = createVictorySkit($('wai'), $('waiSkit'));
  function dialog(title, starCount, body, mainText, action, bowing) {
    unlockLossChoices();
    $('walletExtras').hidden = true;
    $('reward').hidden = true; $('rules').hidden = true; $('credits').hidden = true;
    $('shop').hidden = true; $('shopBtn').hidden = true; $('starVideo').hidden = true;
    $('overlay').classList.toggle('victory', !!bowing);
    $('wardrobe').hidden = !bowing;
    if (bowing) openWardrobe(); else victorySkit.stop();
    $('wai').hidden = !bowing; $('dlgSound').hidden = !!bowing;
    $('dlgTitle').textContent = title;
    $('dlgStars').innerHTML = starCount == null ? '' : [0, 1, 2].map(i => '<span class="' + (i < starCount ? '' : 'off') + '">★</span>').join('');
    $('dlgBody').textContent = body;
    $('dlgMain').textContent = mainText; onMain = action;
    $('dlgSound').textContent = save.sound ? t('🔊 เสียง: เปิด', "🔊 Sound on") : t('🔇 เสียง: ปิด', "🔇 Sound off");
    $('overlay').hidden = false; syncMusic();
  }
  $('dlgMain').onclick = () => { stopCelebration(); $('overlay').hidden = true; const action = onMain; onMain = null; if (action) action(); syncMusic(); };
  $('dlgSound').onclick = () => { save.sound = !save.sound; store(); syncMusic(); $('dlgSound').textContent = save.sound ? t('🔊 เสียง: เปิด', "🔊 Sound on") : t('🔇 เสียง: ปิด', "🔇 Sound off"); };
  function menu() {
    dialog(t('พักก่อน', "Paused"), null, t('ดาวที่ใช้ได้ ★ ', "Stars ★ ") + wallet(), t('เล่นต่อ', "Resume"), null);
    $('shopBtn').hidden = false; $('rules').hidden = false; $('credits').hidden = false;
  }

  // ---------- pot shop ----------
  // Spendable stars: best stars per level, plus video and daily bonuses, minus what was spent.
  const wallet = () => Object.values(save.stars).reduce((a, b) => a + b, 0) + (save.bonus || 0) - (save.spent || 0);
  let previewOutfit = plain;
  let boardOutfitRow = OUTFITS.findIndex(item => item.id === save.outfit);
  function equipOutfit(item) {
    save.outfit = item.id;
    boardOutfitRow = OUTFITS.indexOf(item);
  }
  function portrait(item) {
    if (item !== plain) return 'outfit-' + item.id + '.webp';
    return save.pot && save.pot !== 'silver' ? 'wai-' + save.pot + '.webp' : 'pot-duck-wai.webp';
  }
  function preview(item) {
    previewOutfit = item;
    const wearing = save.outfit === item.id;
    const owned = item === plain || save.outfits.includes(item.id);
    const balance = wallet();
    if (victorySkit.stop()) {
      celebrationId++;
      if (fanfare) { fanfare.stop(); fanfare = null; }
    }
    $('waiPortrait').src = portrait(item);
    $('waiPortrait').alt = t('เป็ดหัวหม้อสวม', "Pot Duck wearing ") + item.name + t(' ยกปีกไหว้', " and bowing");
    $('outfitName').textContent = item.name;
    $('outfitWallet').textContent = t('ดาวสะสม ★ ', "Stars ★ ") + balance;
    $('outfitStatus').textContent = wearing ? t('กำลังสวมใส่', "Equipped") : owned ? t('มีชุดนี้แล้ว', "Owned") :
      balance < item.price ? t('ขาดอีก ', "Need ") + (item.price - balance) + t(' ดาว', " stars") : t('กำลังลองชุด', "Trying on");
    const action = $('outfitAction');
    action.textContent = wearing ? t('✓ ใส่อยู่', "✓ Equipped") : owned ? t('สวมชุดนี้', "Wear this") : t('แลก ★ ', "Unlock ★ ") + item.price;
    action.disabled = wearing || (!owned && balance < item.price);
    for (const button of $('outfitChoices').children) {
      button.setAttribute('aria-pressed', String(button.dataset.outfit === item.id));
    }
  }
  function openWardrobe() {
    const choices = $('outfitChoices');
    choices.replaceChildren();
    for (const item of [plain, ...OUTFITS]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.outfit = item.id;
      button.setAttribute('aria-label', item.name);
      const thumb = document.createElement('img');
      thumb.alt = '';
      thumb.src = portrait(item);
      button.append(thumb);
      button.onclick = () => preview(item);
      choices.append(button);
    }
    preview(OUTFITS[boardOutfitRow] || plain);
  }
  $('outfitAction').onclick = () => {
    const item = previewOutfit;
    if (save.outfit === item.id) return;
    if (item !== plain && !save.outfits.includes(item.id)) {
      if (wallet() < item.price) return;
      save.spent += item.price;
      save.outfits.push(item.id);
    }
    equipOutfit(item);
    store();
    preview(item);
    sample('quack1', .45, 1.1);
  };
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const VIDEO_STARS = 3, VIDEOS_PER_DAY = 5;
  function videosLeft() {
    if (save.vidDay !== today()) { save.vidDay = today(); save.vidCount = 0; }
    return VIDEOS_PER_DAY - (save.vidCount || 0);
  }
  function openShop(note) {
    save.pots = save.pots || ['silver'];
    dialog(t('แต่งหม้อเป็ดหัวหม้อ', "Pot shop"), null, note || t('ดาวที่ใช้ได้ ★ ', "Stars ★ ") + wallet(), t('กลับ', "Back"), menu);
    $('dlgSound').hidden = true;
    const shop = $('shop'); shop.replaceChildren(); shop.hidden = false;
    POTS.forEach(([id, name, price], row) => {
      const owned = save.pots.includes(id), card = document.createElement('button');
      card.type = 'button';
      card.className = 'potCard' + (save.outfit === 'plain' && save.pot === id ? ' on' : '') + (owned ? '' : ' locked');
      const thumb = document.createElement('canvas'); thumb.width = thumb.height = 128;
      const draw = () => thumb.getContext('2d').drawImage(potSprites, 2 * spriteSize, row * spriteSize, spriteSize, spriteSize, 0, 0, 128, 128);
      if (potSprites.complete) draw(); else potSprites.addEventListener('load', draw, { once: true });
      const label = document.createElement('b'); label.textContent = name;
      const tag = document.createElement('span');
      tag.textContent = save.outfit === 'plain' && save.pot === id ? t('✓ ใช้อยู่', "✓ Equipped") : owned ? t('เลือกใช้', "Equip") : id === 'royal' ? '★ ' + price + t(' / เข้าเกม 7 วัน', " / Visit 7 days") : '★ ' + price;
      card.append(thumb, label, tag);
      card.onclick = () => {
        if (owned) { save.pot = id; equipOutfit(plain); store(); openShop(t('ใส่', "Equipped ") + name + t('แล้ว!', "!")); return; }
        if (wallet() < price) { openShop(t('ดาวยังไม่พอ ต้องใช้ ★ ', "Need ★ ") + price + t(' (มี ★ ', " (balance ★ ") + wallet() + ')'); return; }
        save.spent = (save.spent || 0) + price; save.pots.push(id); save.pot = id; equipOutfit(plain); store();
        sample('quack1', .45, 1.1);
        openShop(t('ได้', "Unlocked ") + name + t('แล้ว! ใส่ให้เลย', " and equipped it!"));
      };
      shop.append(card);
    });
    const left = videosLeft(), video = $('starVideo');
    video.hidden = !!account || !window.PotDuckAds?.showRewarded; video.disabled = left <= 0;
    video.textContent = left > 0 ? t('🎬 ดูวิดีโอ +', "🎬 Watch video +") + VIDEO_STARS + t(' ★ (เหลือ ', " ★ (") + left + t(' ครั้งวันนี้)', " left today)") : t('วันนี้ดูวิดีโอครบแล้ว พรุ่งนี้มาใหม่นะ', "Daily limit reached. Come back tomorrow.");
  }
  $('shopBtn').onclick = () => openShop();
  $('starVideo').onclick = () => {
    const ads = window.PotDuckAds;
    if (pendingReward || videosLeft() <= 0) return;
    if (!ads || !ads.showRewarded) { openShop(t('วิดีโอใช้ได้ในแอปบนมือถือเท่านั้น', "Video unavailable")); return; }
    rewardKind = 'stars'; pendingReward = ++rewardRequest;
    $('starVideo').disabled = true; $('dlgMain').disabled = true;
    $('dlgBody').textContent = t('กำลังเปิดวิดีโอ…', "Opening video…");
    try { ads.showRewarded(pendingReward); } catch (e) { window.__potduckRewardDone(pendingReward, 0); }
  };

  // ---------- daily visit reward ----------
  const DAILY = [1, 1, 2, 2, 3, 3, 'royal'];
  function dailyVisit(then) {
    const day = today();
    if (save.lastDay === day) { then(); return; }
    const y = new Date(); y.setDate(y.getDate() - 1);
    const yesterday = y.getFullYear() + '-' + (y.getMonth() + 1) + '-' + y.getDate();
    const firstEver = !save.lastDay && save.level === 1 && !save.tutorial;
    save.streak = save.lastDay === yesterday ? (save.streak || 0) % 7 + 1 : 1;
    save.lastDay = day;
    if (firstEver) { store(); then(); return; }
    const prize = DAILY[save.streak - 1];
    let text;
    save.pots = save.pots || ['silver'];
    if (prize === 'royal' && !save.pots.includes('royal')) { save.pots.push('royal'); text = t('ได้หม้อราชา! ไปใส่ได้ที่เมนู → แต่งหม้อ', "Royal Pot unlocked! Equip it in the pot shop."); }
    else { const n = prize === 'royal' ? 5 : prize; save.bonus = (save.bonus || 0) + n; text = t('ได้ ★ ', "Earned ★ ") + n + t(' ไว้แลกหม้อใหม่', " toward a new pot"); }
    store();
    dialog(t('รางวัลเข้าเกม วันที่ ', "Daily gift · Day ") + save.streak, null, text + t('\nเข้าเกมทุกวัน ครบ 7 วันรับหม้อราชา', "\nVisit seven days in a row to earn the Royal Pot."), t('รับรางวัล', "Collect"), then);
    $('dlgSound').hidden = true;
    $('dlgStars').innerHTML = '<div class="streak">' + DAILY.map((p, i) =>
      '<span class="' + (i < save.streak ? 'got' : '') + (i === save.streak - 1 ? ' today' : '') + '"><small>' + (i + 1) + '</small>' + (p === 'royal' ? '🍲' : '★' + p) + '</span>').join('') + '</div>';
    sample('quack1', .35, 1.15);
  }
  $('credits').onclick = () => {
    dialog(t('เครดิตเสียง', "Sound credits"), null,
      t('Victory Bell Success Fanfare — emand_edroff (Pixabay Content License)\nเพลงระหว่างเล่น · Funny Funny Music — MFCC', "Victory Bell Success Fanfare — emand_edroff (Pixabay Content License)\nMusic · Funny Funny Music — MFCC"),
      t('กลับ', "Back"), menu);
    $('dlgSound').hidden = true;
  };
  $('rules').onclick = () => {
    dialog(t('วิธีพาเป็ดออกจากคอก', "How to play"), null,
      t('ดูว่าเป็ดหันปากไปทางไหน แล้วแตะตัวที่ทางข้างหน้าว่าง\nด่านที่มีรั้ว ให้ออกทางช่องลูกศร', "Tap a duck with a clear path ahead of its beak.\nUse the arrow exits in fenced levels.") + (board.locks?.length ? t('\nพาเป็ดที่มีกุญแจออกก่อน เพื่อเปิดประตูรูปเดียวกัน', "\nFree the key duck to unlock its matching gate.") : '') + t('\nเป็ดขี้เซา 💤 แตะปลุกก่อน · เป็ดดื้อ ↻ จะหันขวาก่อนวิ่ง · ไข่ 🥚 ฟักเมื่อรอบตัวว่าง', "\n💤 Wake sleeping ducks. ↻ Stubborn ducks turn right first. 🥚 Clear the spaces around an egg to hatch it.") +
      t('\nพาลูกเป็ดออกให้ครบ แล้วแตะเป็ดหัวหม้อเป็นตัวสุดท้าย', "\nFree every duckling, then tap Pot Duck last."),
      t('กลับไปเล่น', "Back to game"), null);
    $('dlgSound').hidden = true;
  };
  document.addEventListener('click', e => {
    if (e.target.closest('button') && e.target.id !== 'dlgSound') tapTone();
  }, true);
  window.addEventListener('gamebackground', stopCelebration);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopCelebration(); });
  let channelRequest = 0;
  async function updateChannelQuest(claim) {
    const sequence = ++channelRequest;
    const panel = $('channelQuest'), join = $('channelJoin'), button = $('channelClaim'), message = $('channelMessage');
    button.disabled = true;
    if (!claim) { panel.hidden = true; join.hidden = button.hidden = true; }
    else message.textContent = t('กำลังตรวจสมาชิก…','Checking membership…');
    try {
      const reward = await account.channelReward(claim);
      if (sequence !== channelRequest || $('walletExtras').hidden || $('overlay').hidden) return;
      panel.hidden = reward.status === 'unavailable';
      if (!claim) {
        $('botHelp').hidden = !reward.discussionLink;
        if (reward.discussionLink) $('botHelp').href = reward.discussionLink;
        else $('botHelp').removeAttribute('href');
      }
      $('botHelp').onclick = e => { e.preventDefault(); window.Telegram.WebApp.openTelegramLink($('botHelp').href); };
      $('botHelp').textContent = t('ถามในกลุ่ม Pot Duck','Ask in the Pot Duck group');
      if (panel.hidden) return;
      $('dlgTitle').textContent = $('points').textContent + ' POTD';
      const claimed = reward.status === 'claimed';
      join.hidden = button.hidden = claimed;
      if (reward.link) {
        join.href = reward.link;
        join.onclick = e => { e.preventDefault(); window.Telegram.WebApp.openTelegramLink(reward.link); };
      }
      join.textContent = t('เข้าช่อง Pot Duck Community','Join Pot Duck Community');
      button.textContent = t('ตรวจสมาชิกและรับรางวัล','Check membership & claim');
      message.textContent = claimed ? t('รับ 20,000 POTD แล้ว','20,000 POTD claimed')
        : reward.status === 'not_member' ? t('ยังไม่พบสมาชิก กรุณาเข้าช่องแล้วกดตรวจอีกครั้ง','Join the channel, then check again.')
        : t('รับได้ครั้งเดียวต่อบัญชี','One reward per account');
    } catch {
      if (sequence === channelRequest && claim) message.textContent = t('ตรวจไม่สำเร็จ กรุณาลองใหม่','Could not verify. Please retry.');
    } finally {
      if (sequence === channelRequest) button.disabled = false;
    }
  }
  $('channelClaim').onclick = () => updateChannelQuest(true);
  $('potdBalance').onclick = () => {
    if (!$('overlay').hidden || !$('ad').hidden) return;
    const balance = $('points').textContent + ' POTD';
    const details = account
      ? t('ยอดรางวัลในเกมของคุณ · รอเปิดถอนบน TON', 'Your in-game rewards · TON withdrawals are not open yet.')
      : t('ยอดทดลอง · เปิดใน Telegram เพื่อรับ POTD ในเกม', 'Demo balance · Play in Telegram to earn in-game POTD.');
    dialog(balance, null, details, t('กลับไปเล่น','Back to game'), () => $('potdBalance').focus());
    $('dlgSound').hidden = true;
    $('walletExtras').hidden = false;
    $('channelQuest').hidden = true;
    if (account) updateChannelQuest(false);
    $('invitePanel').hidden = !account?.inviteCode;
    if (account?.inviteCode) {
      $('inviteTotal').textContent = '';
      account.referralSummary().then(summary => {
        if ($('walletExtras').hidden || $('overlay').hidden) return;
        $('dlgTitle').textContent = $('points').textContent + ' POTD';
        $('inviteTotal').textContent = t('เพื่อนที่ผ่านด่านแรก: ', 'Friends who cleared Level 1: ') + summary.invited;
      }).catch(() => {});
    }
    $('dlgMain').focus();
  };
  $('menu').onclick = menu;
  $('restart').onclick = () => { if (board && $('overlay').hidden) start(board.level); };
  document.addEventListener('pointerdown', resetIdle, true);
  document.addEventListener('visibilitychange', resetIdle);
  window.addEventListener('gamebackground', resetIdle);
  window.addEventListener('gamebackground', store);
  window.addEventListener('gamebackground', stopCelebration);
  document.addEventListener('pointerdown', e => { if ($('overlay').hidden && tut && tut.step !== 1 && e.target !== canvas) tutorialNext(); });

  // ---------- layout & input ----------
  function layout() {
    const main = canvas.parentElement.getBoundingClientRect();
    const dpr = boardDpr();
    cell = Math.floor(Math.min(main.width / (board.cols + 0.8), main.height / (board.rows + 0.8), 92));
    W = main.width; H = Math.min(main.height, cell * (board.rows + 0.8));
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    shrunk.clear();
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

  function drawEgg(duck, cx, cy, s, time) {
    const crack = duck.cracks || 0;
    ctx.save(); ctx.translate(cx, cy);
    // An occasional wobble, stronger as the neighbours clear.
    const w = Math.sin(time * 2.1 + cx) > .93 ? Math.sin(time * 40) * (.06 + crack * .05) : 0;
    ellipse(0, s * .2, s * .24, s * .08, 'rgba(0,0,0,.16)');
    ctx.rotate(w);
    const g = ctx.createRadialGradient(-s * .08, -s * .12, s * .02, 0, 0, s * .32);
    g.addColorStop(0, '#fffdf4'); g.addColorStop(.7, '#f6e8c6'); g.addColorStop(1, '#dcc391');
    ctx.beginPath(); ctx.ellipse(0, 0, s * .22, s * .29, 0, 0, Math.PI * 2);
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#b99a62'; ctx.lineWidth = Math.max(1, s * .025); ctx.stroke();
    ctx.fillStyle = 'rgba(190,150,95,.55)';
    for (const [sx, sy, sr] of [[-.09, -.12, .025], [.07, -.03, .02], [-.03, .1, .03], [.1, .13, .018], [.02, -.19, .017]]) {
      ellipse(sx * s, sy * s, sr * s, sr * s * .8, 'rgba(190,150,95,.55)');
    }
    if (crack > 0) {
      ctx.strokeStyle = '#7a5a32'; ctx.lineWidth = Math.max(1, s * .02); ctx.beginPath();
      const zig = [[-.2, -.02], [-.12, -.08], [-.05, 0], [.03, -.09], [.1, -.01], [.2, -.07]];
      const n = Math.ceil(zig.length * crack);
      zig.slice(0, n).forEach(([zx, zy], i) => i ? ctx.lineTo(zx * s, zy * s) : ctx.moveTo(zx * s, zy * s));
      ctx.stroke();
    }
    ctx.restore();
  }
  // In duck-local coordinates the bill points right. The sprite covers the wing roots.
  function drawHintWings(size, mascot, phase, forced) {
    const beats = reducedMotion.matches ? 1 : 9;
    const spread = forced ?? Math.sin(Math.PI * beats * phase) ** 2;
    if (spread < .01) return;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(size, side * size);
      ctx.translate(-.025, .12);
      ctx.rotate(.65 * (1 - spread));
      ctx.scale(1, .24 + .76 * spread);
      const plumage = ctx.createLinearGradient(0, 0, -.05, .43);
      plumage.addColorStop(0, mascot ? '#abb9c3' : '#d89321');
      plumage.addColorStop(.48, mascot ? '#f3eee2' : '#ffcf53');
      plumage.addColorStop(1, mascot ? '#fffdfa' : '#ffe996');
      ctx.fillStyle = plumage;
      ctx.strokeStyle = mascot ? '#adab9e' : '#d49838';
      ctx.lineWidth = .008;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(.08, 0);
      ctx.bezierCurveTo(.14, .14, .11, .33, -.07, .45);
      ctx.quadraticCurveTo(-.10, .46, -.076, .36);
      ctx.quadraticCurveTo(-.22, .48, -.17, .315);
      ctx.quadraticCurveTo(-.29, .39, -.23, .245);
      ctx.bezierCurveTo(-.33, .27, -.24, .10, -.17, .05);
      ctx.quadraticCurveTo(-.055, -.035, .08, 0);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-.17, .315); ctx.quadraticCurveTo(-.10, .25, -.07, .18);
      ctx.moveTo(-.076, .36); ctx.quadraticCurveTo(-.012, .29, .01, .21);
      ctx.globalAlpha *= .6;
      ctx.stroke();
      ctx.restore();
    }
  }
  function duckShape(duck, cx, cy, s, time, pose = 0, heading, shadow = true) {
    if (duck.egg) { drawEgg(duck, cx, cy, s, time); return; }
    const clock = performance.now() / 1000;
    if (heading === undefined) {
      heading = ANGLE[duck.dir];
      // A stubborn duck swings a quarter turn clockwise into its new heading.
      if (duck.turnStart !== undefined) heading -= Math.PI / 2 * (1 - Math.min(1, (clock - duck.turnStart) / .22));
    }
    if (duck.sleepy) pose = 0;
    const m = duck.mascot;
    let k = m ? 1.18 : 1;
    if (duck.popStart !== undefined) {
      const p = Math.min(1, (clock - duck.popStart) / .35);
      k *= p < 1 ? .3 + .85 * Math.sin(p * Math.PI * .62) / Math.sin(Math.PI * .62) * (1 + .12 * Math.sin(p * Math.PI)) : 1;
    }
    ctx.save(); ctx.translate(cx, cy);
    const hinting = duck === hintDuck;
    ctx.rotate(heading + (hinting ? 0 : Math.sin(time * 9 + cx) * .05));
    ctx.scale(k, k);
    if (shadow) ellipse(-s * 0.02, s * 0.04, s * 0.36, s * 0.3, 'rgba(0,0,0,.15)');
    if (hinting) {
      const phase = (idleSeconds - idleWait) / hintDuration;
      drawHintWings(s, m, phase);
    } else if (duck.flap !== undefined) drawHintWings(s * 1.25, m, 0, duck.flap);
    if (duckSprites.naturalWidth && duckSprites.complete) {
      // The atlas faces down. Align its bill with the puzzle's movement vector.
      ctx.rotate(-Math.PI / 2);
      const size = s * 0.86;
      const skin = Math.max(0, POTS.findIndex(([id]) => id === save.pot));
      let img = duckSprites, row = m ? 1 : 0;
      if (duck.sleepy && !m && sleepySprites) { img = sleepySprites; row = 0; }
      else if (m && boardOutfitRow >= 0 && outfitSprites.naturalWidth && outfitSprites.complete) { img = outfitSprites; row = boardOutfitRow; }
      else if (m && potSprites.complete && potSprites.naturalWidth) { img = potSprites; row = skin; }
      const sheet = spriteRow(img, row, size * k), px = sheet.height;
      ctx.drawImage(sheet, pose * px, 0, px, px, -size / 2, -size / 2, size, size);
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

  function drawArrival(time) {
    for (const {duck,x,y,landX,landY,delay,walk} of arrival.flock) {
      const age = arrival.age-delay;
      if (age < 0) continue;
      const fall = Math.min(1,age/.41);
      const stride = Math.max(0,Math.min(1,(age-.59)/walk));
      const travel = stride*stride*(3-2*stride);
      const gx = ox+(landX+.5+(x-landX)*travel)*cell;
      const gy = oy+(landY+.5+(y-landY)*travel)*cell;
      const landing = (age-.41)/.18;
      const squash = landing > 0 && landing < 1 ? Math.sin(landing*Math.PI) : 0;
      const ring = (age-.41)/.36;
      if (ring >= 0 && ring < 1) {
        ctx.save(); ctx.globalAlpha = .75*(1-ring);
        ellipse(ox+(landX+.5)*cell,oy+(landY+.52)*cell,cell*(.15+ring*.38),cell*(.07+ring*.20),null,'#d5ffeb',2);
        ctx.restore();
      }
      const beat = Math.sin(stride*Math.PI*6);
      const height = (1-fall*fall)*(duck.mascot ? 1.95 : 1.7)*cell + Math.abs(beat)*cell*.09;
      ellipse(gx,gy+cell*.11,cell*(.18+.12*fall),cell*(.07+.05*fall),'rgba(13,44,43,.23)');
      const walkAngle = Math.atan2(y-landY,x-landX);
      const turn = Math.max(0,Math.min(1,(age-.59-walk)/.16));
      const delta = ANGLE[duck.dir]-walkAngle;
      const heading = walkAngle + turn*Math.atan2(Math.sin(delta),Math.cos(delta));
      if (stride > 0 && stride < 1) {
        ctx.save(); ctx.translate(gx,gy); ctx.rotate(walkAngle);
        for (const side of [-1,1]) {
          ellipse(cell*(.12+side*beat*.16),cell*side*.20,cell*.092,cell*.055,'#ed9b39');
        }
        ctx.restore();
      }
      ctx.save(); ctx.translate(gx,gy-height); ctx.rotate(beat*.16);
      ctx.scale(1+squash*.22,1-squash*.23);
      duckShape(duck,0,0,cell,time,fall<1 ? 1 : 0,heading,false);
      ctx.restore();
    }
  }

  // Both the exit and its carrier wear the same seal, distinguishable by silhouette.
  function keyBadge(c, x, y, radius, id) {
    c.save(); c.translate(x,y); c.scale(radius,radius);
    c.lineWidth = .13; c.strokeStyle = '#493827'; c.fillStyle = id === 0 ? '#ffcf59' : '#91dcff';
    c.beginPath();
    if (id === 0) c.arc(0,0,.94,0,2*Math.PI);
    else { c.moveTo(0,-1.14); c.lineTo(1.12,0); c.lineTo(0,1.14); c.lineTo(-1.12,0); c.closePath(); }
    c.fill(); c.stroke();
    c.rotate(-.65); c.lineWidth = .18; c.lineCap = 'round'; c.beginPath();
    c.arc(-.29,0,.23,0,Math.PI*2); c.moveTo(-.06,0); c.lineTo(.56,0);
    c.lineTo(.56,.23); c.moveTo(.29,0); c.lineTo(.29,.18); c.stroke(); c.restore();
  }

  // A curved orange arrow from where the duck faces to where it will actually run.
  function turnArrow(x, y, dir, time) {
    const r = cell * .4, a0 = ANGLE[dir] + .35, a1 = ANGLE[dir] + Math.PI / 2 - .05;
    const pulse = 1 + Math.sin(time * 4) * .04;
    ctx.save(); ctx.translate(x, y); ctx.scale(pulse, pulse); ctx.lineCap = 'round';
    for (const [w, c] of [[cell * .13, '#6b2d06'], [cell * .085, '#ff9b3d']]) {
      ctx.strokeStyle = c; ctx.lineWidth = w;
      ctx.beginPath(); ctx.arc(0, 0, r, a0, a1); ctx.stroke();
    }
    const hx = Math.cos(a1) * r, hy = Math.sin(a1) * r, t = a1 + Math.PI / 2, n = a1;
    const head = cell * .16;
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(t) * head, hy + Math.sin(t) * head);
    ctx.lineTo(hx - Math.cos(t) * head * .25 + Math.cos(n) * head * .75, hy - Math.sin(t) * head * .25 + Math.sin(n) * head * .75);
    ctx.lineTo(hx - Math.cos(t) * head * .25 - Math.cos(n) * head * .75, hy - Math.sin(t) * head * .25 - Math.sin(n) * head * .75);
    ctx.closePath(); ctx.fillStyle = '#ff9b3d'; ctx.strokeStyle = '#6b2d06'; ctx.lineWidth = cell * .03; ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function snore(x, y, t) {
    ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#f4f8ff'; ctx.strokeStyle = '#2a4a8a';
    for (let i = 0; i < 2; i++) {
      const p = ((t * .55 + i * .5) % 1);
      ctx.globalAlpha = Math.sin(p * Math.PI);
      ctx.font = '900 ' + Math.round(cell * (.24 + i * .08 + p * .06)) + 'px system-ui,sans-serif';
      ctx.lineWidth = Math.max(2, cell * .05); ctx.lineJoin = 'round';
      const tx = x + i * cell * .14 + p * cell * .1, ty = y - p * cell * .25 - i * cell * .1;
      ctx.strokeText('z', tx, ty); ctx.fillText('z', tx, ty);
    }
    ctx.restore();
  }

  function paintPen(dpr) {
    pondLayer.width = canvas.width; pondLayer.height = canvas.height;
    const c = pondLayer.getContext('2d');
    c.setTransform(dpr * cell, 0, 0, dpr * cell, dpr * ox, dpr * oy);
    const { cols, rows } = board;
    // Paint one reusable water tile into the cached board layer at layout time.
    const tile = document.createElement('canvas');
    tile.width = tile.height = Math.max(1, Math.ceil(cell * dpr));
    const ink = tile.getContext('2d');
    ink.scale(tile.width, tile.height);
    const surface = ink.createLinearGradient(0, 0, 1, 1);
    surface.addColorStop(0, 'rgba(212,255,238,.35)');
    surface.addColorStop(.14, 'rgba(65,185,178,.22)');
    surface.addColorStop(1, 'rgba(6,96,111,.28)');
    ink.fillStyle = surface;
    ink.strokeStyle = 'rgba(193,250,224,.58)';
    ink.lineWidth = .018;
    ink.beginPath();
    ink.moveTo(.15, .025); ink.lineTo(.85, .025);
    ink.quadraticCurveTo(.975, .025, .975, .15); ink.lineTo(.975, .85);
    ink.quadraticCurveTo(.975, .975, .85, .975); ink.lineTo(.15, .975);
    ink.quadraticCurveTo(.025, .975, .025, .85); ink.lineTo(.025, .15);
    ink.quadraticCurveTo(.025, .025, .15, .025);
    ink.fill(); ink.stroke();
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) c.drawImage(tile, x, y, 1, 1);
    }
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
          const lock = R.closedLock(board,dir,lane);
          if (lock) {
            c.lineWidth = .12; c.strokeStyle = '#594029'; c.beginPath();
            c.moveTo(-.42,0); c.lineTo(.42,0); c.stroke();
            c.lineWidth = .055; c.strokeStyle = lock.id === 0 ? '#ffcf59' : '#91dcff'; c.stroke();
            c.rotate(-ANGLE[dir]-Math.PI/2); keyBadge(c,0,0,.23,lock.id);
          }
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

  function resetIdle() {
    idleSeconds = 0;
    hintDuck = null; hintQuacks = 0;
  }

  function updateIdle(dt) {
    if (arrival || tut || done || !hearts || document.hidden || !$('overlay').hidden || !$('ad').hidden) {
      resetIdle();
      return;
    }
    idleSeconds += dt;
    if (idleSeconds < idleWait) return;
    if (idleSeconds >= idleWait + hintDuration) { resetIdle(); return; }
    if (!hintDuck) {
      const free = R.freeDuck(board);
      if (free) hintDuck = board.grid[free[1]][free[0]];
    }
    // Rapid quacks while it hops: "I'm over here!"
    const due = Math.floor((idleSeconds - idleWait) / .17) + 1;
    if (hintDuck && hintQuacks < Math.min(due, 8)) {
      hintQuacks++;
      sample('quack1', .3, 1.3 + Math.random() * .25 + (hintQuacks % 2) * .12);
    }
  }

  function draw(time) {
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(pondLayer, 0, 0, W, H);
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
    drawFoam(); drawWakes();
    if (arrival) { drawArrival(time); drawDrops(); drawCoach(time); return; }
    const offset = {};
    for (const e of effects) {
      const p = Math.sin(Math.PI * Math.min(e.t / 0.3, 1));
      if (e.kind === 'bump') { const d = board.grid[e.y][e.x]; if (d) { const [dx, dy] = R.DIRS[d.dir]; offset[e.x + ',' + e.y] = [dx * p * cell * 0.22, dy * p * cell * 0.22]; } }
      if (e.kind === 'shake') offset[e.x + ',' + e.y] = [Math.sin(e.t * 60) * cell * 0.05 * (1 - Math.min(e.t / 0.35, 1)), 0];
      if (e.kind === 'hop') offset[e.x + ',' + e.y] = [0, -Math.sin(Math.PI * Math.min(e.t / .4, 1)) * cell * .22];
    }
    for (let y = 0; y < board.rows; y++) for (let x = 0; x < board.cols; x++) {
      const d = board.grid[y][x]; if (!d) continue;
      if (d.egg) d.cracks = [[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dy]) => !board.grid[y+dy]?.[x+dx]).length / 4;
      const positionKey = x + ',' + y;
      const pose = offset[positionKey] ? 0 : glancePose(d, time);
      const o = offset[positionKey] || [0, 0];
      if (d === hintDuck && !reducedMotion.matches) {
        // Quick hops, each a little lower, so the hint reads from across the board.
        const ph = Math.min(1, (idleSeconds - idleWait) / hintDuration), hops = 5;
        o[1] = o[1] - Math.abs(Math.sin(ph * Math.PI * hops)) * cell * .3 * (1 - ph * .4);
        ellipse(ox + (x + .5) * cell, oy + (y + .56) * cell, cell * .28, cell * .2, 'rgba(0,0,0,.16)');
      }
      duckShape(d, ox + (x + 0.5) * cell + o[0], oy + (y + 0.5) * cell + o[1], cell, time, pose);
      if (d.key !== undefined) keyBadge(ctx,ox+(x+.78)*cell+o[0],oy+(y+.23)*cell+o[1],cell*.20,d.key);
      if (d.stubborn) turnArrow(ox + (x + .5) * cell + o[0], oy + (y + .5) * cell + o[1], d.dir, time);
      if (d.sleepy) snore(ox + (x + .66) * cell + o[0], oy + (y + .3) * cell + o[1], time + d.id);
    }
    for (const l of leaving) if (l.fx === 'rainbow') drawRainbow(l, time);
    drawSparks();
    for (const l of leaving) drawRunner(l, time);
    drawDrops();
    for (const e of effects) if (e.kind === 'combo') {
      const p = Math.min(1, e.t / .18), a = 1 - Math.max(0, (e.t - .6) / .4);
      const tx = Math.min(Math.max(ox + (e.x + .5) * cell, 80), W - 80), ty = oy + (e.y + .2) * cell - e.t * 34;
      ctx.save(); ctx.globalAlpha = Math.max(0, a); ctx.translate(tx, ty); ctx.scale(.6 + .5 * p - .1 * p * p, .6 + .5 * p - .1 * p * p);
      ctx.font = '900 ' + Math.round(Math.max(20, cell * .4)) + 'px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, cell * .09); ctx.strokeStyle = '#7a3d00'; ctx.strokeText(e.text, 0, 0);
      const g = ctx.createLinearGradient(0, -cell * .3, 0, 0); g.addColorStop(0, '#fff6b8'); g.addColorStop(1, '#ffb52e');
      ctx.fillStyle = g; ctx.fillText(e.text, 0, 0); ctx.restore();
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
    const coaching = !!tut && !arrival;
    shade.hidden = !coaching; document.body.classList.toggle('tutorial', coaching);
    if (!coaching) return;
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
      const before = l.d;
      l.d = Math.max(0, l.age - windup) * (EXIT_SPEED[l.fx] || 9);
      const [dx, dy] = R.DIRS[l.duck.dir];
      if (!before && l.d) {
        splashAt(l.x + .5, l.y + .5, l.duck.mascot ? 16 : 9, .8, l.duck.mascot ? 1.3 : 1);
        waterSound('water-run', l.duck.mascot ? .5 : .34, 60);
        launchExit(l, dx, dy);
      }
      // Spray only while the runner is still over the pond (plus a little past the edge).
      const px = l.x + .5 + dx * l.d, py = l.y + .5 + dy * l.d;
      const onPond = px > -.6 && py > -.6 && px < board.cols + .6 && py < board.rows + .6;
      if (l.d && onPond && l.fx !== 'ball' && l.fx !== 'flap') {
        l.sprayed = (l.sprayed || 0) + dt;
        const gap = l.fx === 'jet' ? .02 : l.fx === 'fire' ? .05 : .028;
        while (l.sprayed > gap) { l.sprayed -= gap; sprayBehind(px, py, dx, dy, l.duck.mascot || l.fx === 'jet'); }
      }
      if (px > -1.6 && py > -1.6 && px < board.cols + 1.6 && py < board.rows + 1.6) emitExit(l, px, py, dx, dy, dt);
      if (l.duck.mascot && l.d >= (R.path(board.cols, board.rows, l.x, l.y, l.duck.dir).length + 1)) {
        l.d = far;
        win();
      }
    }
    leaving = leaving.filter(l => l.d < far + (l.fx === 'rainbow' && !l.duck.mascot ? 3.5 : 0));
    effects.forEach(e => e.t += dt); effects = effects.filter(e => e.t < (e.kind === 'say' || e.kind === 'combo' ? 1 : 0.4));
    if (!document.hidden && $('overlay').hidden && $('ad').hidden && arrival) {
      arrival.age += dt;
      for (const f of arrival.flock) {
        if (f.splashed || arrival.age - f.delay < .41) continue;
        f.splashed = true;
        splashAt(f.landX + .5, f.landY + .52, f.duck.mascot ? 22 : 12, f.duck.mascot ? 1.25 : .9, f.duck.mascot ? 1.4 : 1);
        waterSound('land', f.duck.mascot ? .55 : .3, f.duck.mascot ? 0 : 75);
      }
      if (arrival.age >= arrival.end) finishArrival();
    }
    if (!document.hidden) {
      drawSalutes(dt);
      if (!$('overlay').hidden) victorySkit.update(now);
    }
    if (!document.hidden) { updateSpray(dt); updateSparks(dt); }
    updateIdle(dt);
    draw(now / 1000);
    requestAnimationFrame(frame);
  }

  if (!account && (save.level > 1 || save.nest)) $('enterNest').textContent = t('เล่นต่อ · ด่าน ', "Continue · Level ") + save.level;
  async function connectPlayer() {
    const button = $('enterNest');
    button.disabled = true;
    button.textContent = t('กำลังโหลดข้อมูลผู้เล่น…','Loading your progress…');
    try {
      const state = await account.load();
      save.level = state.level;
      save.nest = state.moves.length ? replayPotDuck(R,state.level,state.moves).nest : null;
      if (state.level > 1 || state.moves.length) save.tutorial = true;
      store();
      $('pointsCaption').textContent = 'POTD';
      window.potDuckInvite(account.inviteCode);
      button.textContent = state.level > 1 || save.nest ? t('เล่นต่อ · ด่าน ','Continue · Level ') + state.level : t('เริ่มเล่น','Play');
      button.onclick = enterGame;
      if (sessionStorage.getItem('potduck.break.return') === '1') {
        sessionStorage.removeItem('potduck.break.return');
        enterGame();
      }
    } catch (e) {
      button.textContent = t('โหลดไม่สำเร็จ · ลองอีกครั้ง','Could not load · Retry');
      button.title = e.message;
      button.onclick = connectPlayer;
    } finally { button.disabled = false; }
  }
  function enterGame() {
    if ($('welcome').hidden) return;
    $('welcome').hidden = true;
    document.body.classList.remove('atWelcome');
    document.body.dataset.ready = '1';
    const enter = () => {
      start(save.level, true);
      if (!hearts) showLoss();
      last = performance.now();
      requestAnimationFrame(frame);
    };
    // A level won before the app closed still owes its ad step.
    $('level').textContent = save.level;
    dailyVisit(() => { if (save.adDue) adThen(enter, adAfter(save.level - 1)); else enter(); });
  };
  if (account) connectPlayer(); else $('enterNest').onclick = enterGame;
  window.PotDuck = { tap, get board() { return board; }, start, menu };
})();
