// The costume portraits share one of two silhouettes. Cut the existing artwork
// into articulated pieces once per fitting, in a common 400 × 400 art space.
function createVictoryDance(stage, portrait, canvas) {
  const size = 400, rad = Math.PI / 180;
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let parts, elapsed = 0, frame = -1, selected = '';
  const atlas = new Image();
  const cell = 256;
  const costumeIndex = ['plain', 'chef', 'monarch', 'pilot', 'sailor', 'wizard'];
  function tile(c, index, x, y, width, height) {
    c.drawImage(atlas, (index % 4)*cell, Math.floor(index/4)*cell, cell, cell, x,y,width,height);
  }

  // Each phrase arrives at its key pose early enough for the silhouette to read.
  // Columns: seconds, left/right wing opening, shoulder tilt, head tilt, lateral
  // weight shift, knee bend, left/right foot lift, head turn, bow.
  const poses = [
    [0,    0,   0,  0,  0,   0, 0,  0,  0,  0,  0],
    [.55,  0,   0,  0,  0,   0, 5,  0,  0,  0, 13], // wai and bow
    [.93,  0,   0,  0,  0,   0, 5,  0,  0,  0, 13],
    [1.25, 0,   0,  0,  0,   0, 0,  0,  0,  0,  0],
    [1.44, 0,   0,  0, -4,   0, 0,  0,  0, -9,  0],
    [1.70, 0,   0,  0,  5,   0, 0,  0,  0, 10,  0],
    [1.94, 0,   0,  0, -3,   0, 0,  0,  0, -6,  0],
    [2.16, 0,   0,  0,  0,   0, 1,  0,  0,  0,  0],
    [2.91,65,   8, -4,  8,  -9, 3,  0,  7,  3,  0], // one high circle, one folded wing
    [3.20,69,  12, -4,  7,  -9, 2,  0,  5,  3,  0],
    [4.00,12,  83,  5, -8,  11, 4,  9,  0, -4,  0], // transfer weight to the other side
    [4.30,10,  78,  5, -7,  12, 2,  6,  0, -4,  0],
    [5.12,76,  76,  0,  0,   1, 7,  0,  0,  0,  3], // open both wings into a lotus
    [5.42,71,  71,  0,  0,   0, 3,  0,  0,  0,  2],
    [6.22,116, 35,  5, -8,  13, 4, 12,  0, -5,  0], // sweep low and point the lifted foot
    [6.48,112, 31,  5, -7,  14, 2, 10,  0, -4,  0],
    [7.32,41, 101, -6,  9, -13, 3,  0, 13,  5,  0], // diagonal finish with the other foot
    [7.70,38,  98, -5,  8, -12, 2,  0, 10,  4,  0],
    [8.55, 0,   0,  0,  0,   0, 1,  0,  0,  0,  3],
    [8.95, 0,   0,  0,  0,   0, 0,  0,  0,  0,  0]
  ];
  const lastTime = poses[poses.length - 1][0];
  const fullWing = 'M199 185 Q194 179 186 193 Q174 209 157 211 Q136 204 120 211 Q99 220 95 242 Q90 256 98 265 Q94 280 111 285 Q115 296 132 289 Q159 290 180 269 Q200 250 201 220 Z';
  const sleeve = 'M201 158 Q197 153 191 163 Q177 180 166 184 Q146 176 133 185 Q119 197 119 212 Q118 232 130 242 Q144 252 162 238 Q181 233 194 213 Q203 195 204 178 Z';

  function layer(draw) {
    const surface = document.createElement('canvas');
    surface.width = surface.height = size;
    const c = surface.getContext('2d');
    draw(c);
    return surface;
  }
  function build(source, costume) {
    const dressed = costume > 0;
    const middle = dressed ? 203 : 200;
    const ankle = dressed ? 343 : 350;
    const neck = dressed ? 163 : 193;
    const shoulderX = dressed ? 150 : 133, shoulderY = dressed ? 211 : 239;
    const original = c => c.drawImage(source, 0, 0, size, size);
    const outline = new Path2D();
    outline.moveTo(0,0); outline.lineTo(size,0); outline.lineTo(size,neck-20);
    outline.lineTo(middle+71,neck-20);
    outline.bezierCurveTo(middle+49,neck+12,middle-48,neck+12,middle-70,neck-20);
    outline.lineTo(0,neck-20); outline.closePath();
    const head = layer(c => {
      c.clip(outline); original(c);
      // The tips of the folded wings overlap the underside of the chin in
      // the photograph. Carry clean down from either side across that join.
      const top = dressed ? 157 : 185;
      const h = neck+8-top;
      c.drawImage(c.canvas,middle-18,top,6,h,middle-9,top,10,h);
      c.drawImage(c.canvas,middle+12,top,6,h,middle+1,top,10,h);
    });
    // The new torso sits underneath the original head and folded wings. Its
    // collar and hem overlap the joints even on a deep bow or a lifted step.
    const widths = [195, 183, 213, 187, 186, 225];
    const torso = layer(c => {
      const w = widths[costume];
      tile(c, costume, middle-w/2, neck-18, w, ankle-neck+23);
    });
    const folded = layer(c => {
      original(c);
      c.globalCompositeOperation = 'destination-out'; c.fill(outline);
      c.clearRect(0,ankle,size,size-ankle);
    });
    const wings = [false, true].map(right => layer(c => {
      c.save();
      if (right) { c.translate(middle * 2, 0); c.scale(-1, 1); }
      const path = new Path2D(dressed ? sleeve : fullWing);
      c.clip(path);
      if (right) { c.scale(-1, 1); c.translate(-middle * 2, 0); }
      original(c); c.restore();
    }));
    const feet = [false, true].map(right => layer(c => {
      c.beginPath(); const split = dressed ? 202 : 187;
      c.rect(right ? split : 0, ankle, right ? size-split : split, size-ankle);
      c.clip(); original(c);
    }));
    return {head, torso, folded, wings, feet, ankle, neck, middle, shoulderX, shoulderY};
  }

  function pivot(image, x, y, angle, dx = 0, dy = 0, sx = 1, sy = 1) {
    ctx.save(); ctx.translate(x+dx, y+dy); ctx.rotate(angle*rad); ctx.scale(sx, sy);
    ctx.drawImage(image,-x,-y); ctx.restore();
  }
  function wing(side, opening, time) {
    const {wings, middle, shoulderX, shoulderY} = parts;
    const sign = side ? 1 : -1;
    const root = side ? 2*middle-shoulderX : shoulderX;
    const blend = Math.min(1,Math.max(0,(opening-7)/29));
    if (blend < 1) {
      ctx.globalAlpha=1-blend;
      pivot(wings[side],root,shoulderY,sign*opening);
    }
    if (blend > 0) {
      ctx.globalAlpha=blend;
      ctx.save(); ctx.translate(root,shoulderY-5); ctx.scale(sign,1);
      ctx.rotate((opening*1.38-138)*rad);
      const length = 85 + 26*blend;
      const height = 57 + 10*blend;
      // Bend the primaries progressively, leaving the shoulder planted. Each
      // texture strip shares its boundary position with the neighbouring one.
      const curl = -6 - 9*Math.sin(time*2.3 + side*.8);
      const strips = 8;
      for (let i=0;i<strips;i++) {
        const u=i/strips, v=(i+1)/strips;
        const bend=curl*u*u, slope=curl*(v+u)/length;
        ctx.save(); ctx.translate(-12+u*length,bend); ctx.transform(1,slope,0,1,0,0);
        ctx.drawImage(atlas, 2*cell+i*cell/strips,cell,cell/strips,cell,
          0,-height*.62,length/strips+.35,height);
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.globalAlpha=1;
  }
  function render(time) {
    const end = poses.findIndex(p => p[0] >= time);
    const b = poses[Math.max(0,end)], a = poses[Math.max(0,end-1)];
    const t = b === a ? 0 : (time-a[0])/(b[0]-a[0]);
    const mix = t*t*(3-2*t);
    const [, left,right,lean,tilt,shift,bend,lf,rf,turn,bow] = a.map((v,i)=>v+(b[i]-v)*mix);
    const {head,torso,folded,feet,ankle,neck,middle} = parts;
    ctx.setTransform(canvas.width/size,0,0,canvas.height/size,0,0);
    ctx.clearRect(0,0,size,size);
    const unfold = Math.min(1,Math.max(left,right)/32);
    const shadow = ctx.createRadialGradient(200,382,0,200,382,75);
    shadow.addColorStop(0,'rgba(2,16,20,.36)'); shadow.addColorStop(1,'rgba(2,16,20,0)');
    ctx.save(); ctx.translate(0,382); ctx.scale(1,.1); ctx.translate(0,-382);
    ctx.fillStyle=shadow; ctx.fillRect(120,302,160,160); ctx.restore();
    for (const [side,lift] of [lf,rf].entries()) {
      const sign = side ? 1 : -1;
      pivot(feet[side],middle+sign*44,ankle,-sign*lift*1.5,shift*.6+sign*lift*.32,bend*.12-lift,1,1+lift*.004);
    }
    ctx.save(); ctx.translate(middle+shift,ankle+bend*.14);
    ctx.rotate(lean*rad); ctx.scale(1,1-bend*.004); ctx.translate(-middle,-ankle);
    ctx.drawImage(torso,0,0);
    if (unfold < 1) {
      ctx.globalAlpha=1-unfold; ctx.drawImage(folded,0,0); ctx.globalAlpha=1;
    }
    pivot(head,middle,neck,tilt,turn*.6,bow*.77,1-Math.abs(turn)*.006,1-bow*.008);
    wing(0,left,time); wing(1,right,time);
    ctx.restore();
    // Start and settle on the exact original wai; blend its joins into the moving rig.
    const cover = Math.max(0,1-time/.32,(time-8.42)/.53);
    if (cover > 0) {
      ctx.globalAlpha = Math.min(1,cover); ctx.drawImage(portrait,0,0,size,size); ctx.globalAlpha=1;
    }
  }
  function prepare() {
    if (!selected || !portrait.complete || !portrait.naturalWidth || !atlas.complete || !atlas.naturalWidth || reduced.matches) return;
    const outfit = selected.match(/^outfit-(.+)\.webp$/);
    parts = build(portrait, outfit ? Math.max(0,costumeIndex.indexOf(outfit[1])) : 0);
    elapsed = 0; frame = 0; render(0); stage.classList.add('dancing');
  }
  portrait.addEventListener('load', prepare);
  atlas.addEventListener('load', prepare);
  function stop() { selected=''; parts=null; stage.classList.remove('dancing'); }
  return {
    show(file, name) {
      stop(); selected=file;
      if (!atlas.getAttribute('src') && !reduced.matches) atlas.src='dance-costumes.webp';
      portrait.alt='เป็ดหัวหม้อสวม'+name+' ไหว้ สั่นหัว และรำไทย';
      if (portrait.getAttribute('src') !== file) portrait.src=file;
      else prepare();
    },
    stop,
    update(dt) {
      if (!parts) return;
      if (reduced.matches || elapsed + dt >= lastTime) { stop(); return; }
      elapsed += dt;
      const nextFrame = Math.floor(elapsed*30);
      if (nextFrame !== frame) { frame=nextFrame; render(elapsed); }
    }
  };
}
