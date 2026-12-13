'use strict';
const D=RiftDefense, $=id=>document.getElementById(id), storeKey='joi.rift-defense.v1';
let s=D.fresh(),restored=false;
try{
  const old=JSON.parse(localStorage.getItem(storeKey));
  if((old?.version===1||old?.version===2)&&old.towers?.length===8&&old.hero&&Array.isArray(old.enemies)&&Number.isFinite(old.baseLevel)&&['prep','wave','won','lost'].includes(old.phase)){s=old;if(s.version===1){s.version=2;s.walls=s.towers.map(t=>t?D.wallHP:0);s.order=null}restored=old.phase==='wave'}
}catch{}
function save(){try{localStorage.setItem(storeKey,JSON.stringify(s))}catch{}}
const art={};for(const [key,file] of Object.entries({ground:'desert-ground',bugs:'giant-insects',tower:'homestead-defense',hero:'joi'})){art[key]=new Image();art[key].src='art/'+file+'.webp'}
const canvas=$('world'),g=canvas.getContext('2d'),field=canvas.parentElement;
let paused=restored,selected=0,chosenPad=null,fx=[],prev=0,lastHud='',saveTime=0,clock=0;
let layout={w:660,h:720,z:1,x:0,y:0},noticeUntil=0;
const keys=new Set();
const directions=['เหนือ','ตะวันออกเฉียงเหนือ','ตะวันออก','ตะวันออกเฉียงใต้','ใต้','ตะวันตกเฉียงใต้','ตะวันตก','ตะวันตกเฉียงเหนือ'];
let installedRevision=0;
fetch('patch.json',{cache:'no-store'}).then(r=>r.json()).then(m=>{installedRevision=m.revision;if(paused)dialog()}).catch(()=>{});
function speak(str){$('notice').textContent=str;$('notice').classList.add('on');noticeUntil=performance.now()+2300}
function ongoing(){return ['prep','wave'].includes(s.phase)}
function refresh(){
  const stamp=[s.phase,s.wave,s.hp,s.scrap,s.walls.join(','),s.spawned,s.enemies.length,s.order?.pad,selected,chosenPad,s.baseLevel,s.gunLevel,s.towers.map(t=>t?t.type+'-'+t.level:'_').join(),paused].join('/');
  if(stamp===lastHud)return;lastHud=stamp;
  $('hp').textContent=s.hp+'/'+D.shieldMax(s);$('shield').style.width=(100*s.hp/D.shieldMax(s))+'%';$('wallet').textContent=s.scrap;
  const live=s.phase==='wave',ready=s.phase==='prep',w=Math.min(D.waves,s.wave+(ready?1:0)),rem=s.count-s.spawned+s.enemies.length;
  $('tag').textContent=live?'ตรวจพบแมลงทั้ง 4 ทิศ':'ฐานจ่อย • แนวป้องกัน';$('wavetag').classList.toggle('live',live);
  $('phaseLabel').textContent=live?'กำลังป้องกัน':ready?'เตรียมตั้งรับ':'จบการป้องกัน';
  $('waveTitle').textContent='ระลอก '+w+' / '+D.waves;
  $('counter').textContent=live?'เหลือ '+rem+' ตัว':ready?'ตรวจพบ '+D.total(w)+' ตัว':'กำจัด '+s.kills+' ตัว';
  $('progress').firstElementChild.style.width=(live?100*(1-rem/s.count):100*s.wave/D.waves)+'%';
  $('towerCount').textContent='กำแพง '+s.walls.filter(Boolean).length+'/8 · ป้อม '+s.towers.filter(Boolean).length;
  for(const [i,b] of [...$('kits').children].entries()){b.setAttribute('aria-pressed',String(i===selected));b.disabled=!ongoing()}
  for(const [i,b] of [...$('padTargets').children].entries()){
    const t=s.towers[i];b.setAttribute('aria-label','ด้าน '+(i+1)+' · '+(!s.walls[i]?'สร้างกำแพง 12 เหรียญ':t?D.kits[t.type].name+' ระดับ '+t.level:'ติดตั้ง'+D.kits[selected].name));b.disabled=!ongoing();
  }
  $('launch').disabled=!ready||!!s.order;$('launch').textContent=live?'อยู่ระหว่างการบุก':s.order?'กำลังประกอบ…':'เริ่มระลอก '+w;
  $('hint').textContent=s.order?'จ่อยกำลังไปก่อสร้างด้าน '+(s.order.pad+1):live?'ลากเพื่อเดิน จ่อยยิงแมลงใกล้ตัวอัตโนมัติ':'แตะ + เพื่อสร้างกำแพง 12 เหรียญ แล้วแตะกำแพงเพื่อติดป้อม';
  for(const [id,key,n] of [['baseUp','baseLevel','ตัวบ้าน'],['gunUp','gunLevel','ปืนจ่อย']]){
    const b=$(id),level=s[key],cost=D.improveCost(s,key);
    b.textContent=n+' Lv.'+level;const sm=document.createElement('small');sm.textContent=level>=4?'ระดับสูงสุด':'อัปเกรด ◉ '+cost;b.append(sm);b.disabled=!ongoing()||s.scrap<cost||level>=4;
    b.title=key==='baseLevel'?'เพิ่มความทนทานบ้าน 35 และซ่อมบ้านได้สูงสุด 60':'เพิ่มพลัง ระยะ และความถี่การยิงของจ่อย';
  }
  const i=chosenPad;
  $('choice').hidden=i===null||!s.walls[i];
  if(!$('choice').hidden){
    const t=s.towers[i];$('choice').textContent='กำแพง '+s.walls[i]+'/'+D.wallHP;
    const add=(label,disabled,fn)=>{const b=document.createElement('button');b.textContent=label;b.disabled=disabled;b.onclick=fn;$('choice').append(b)};
    const estimate=D.estimate(s,i,selected);
    add(t?(t.level===4?'สูงสุด':'อัปป้อม Lv.'+(t.level+1)+' ◉ '+D.upgrade(t)):D.kits[selected].name+' ◉ '+D.kits[selected].cost,!!estimate.why||!!s.order,()=>job(i,t?t.type:selected));
    if(s.walls[i]<D.wallHP)add('ซ่อม ◉ 8',s.scrap<8,()=>{if(D.repair(s,i)){save();refresh()}});
  }
  $('pause').disabled=!ongoing();
}
function job(i,type){const msg=D.order(s,i,type);if(msg)speak(msg);else{chosenPad=null;save()}refresh()}
function usePad(i){if(paused||!ongoing())return;if(s.walls[i]){chosenPad=i;refresh()}else job(i,selected)}
for(const [i,k] of D.kits.entries()){
  const b=document.createElement('button');b.className='kit';b.setAttribute('aria-label',k.name+' ราคา '+k.cost);
  const img=document.createElement('span');img.className='model';img.style.backgroundPosition=(i%2*100)+'% '+(Math.floor(i/2)*100)+'%';
  const words=document.createElement('div'),title=document.createElement('b'),desc=document.createElement('small'),price=document.createElement('span');
  title.textContent=k.name;desc.textContent=k.desc;words.append(title,desc);price.className='price';price.textContent='◉ '+k.cost;b.append(img,words,price);
  b.onclick=()=>{selected=i;speak(k.name+' · '+k.desc+' · แตะบนกำแพงเพื่อติดตั้ง');refresh()};$('kits').append(b);
}
for(let i=0;i<8;i++){const b=document.createElement('button');b.className='pad';b.onclick=()=>usePad(i);$('padTargets').append(b)}
for(const [id,key] of [['baseUp','baseLevel'],['gunUp','gunLevel']])$(id).onclick=()=>{
  if(!paused&&D.improve(s,key)){save();speak(key==='baseLevel'?'ซ่อมและเสริมบ้านแล้ว':'ปืนจ่อยแรงขึ้นแล้ว');fx.push({kind:'ring',x:D.base.x,y:D.base.y,life:.65,max:.65});refresh()}
};
function dialog(){
  const end=!ongoing();$('overlay').hidden=!paused&&!end;if($('overlay').hidden)return;
  $('dialogTag').textContent='ฐานจ่อย • ระลอก '+s.wave+' / '+D.waves+(installedRevision?' · แพตช์ '+installedRevision:'');
  $('dialogTitle').textContent=end?(s.phase==='won'?'รักษาฐานสำเร็จ':'แนวป้องกันแตก'):'พักการป้องกัน';
  $('dialogBody').textContent=end?'จ่อยและป้อมกำจัดแมลงยักษ์ได้ '+s.kills+' ตัว':('บ้าน '+s.hp+' / '+D.shieldMax(s)+' · เงิน '+s.scrap+' เหรียญ');
  $('resume').textContent=end?'ตั้งฐานใหม่':'กลับเข้าสนาม';
}
$('pause').onclick=()=>{if(ongoing()){paused=true;save();keys.clear();dialog()}};
$('resume').onclick=()=>{if(!ongoing()){s=D.fresh();fx=[];selected=0;chosenPad=null;save()}paused=false;prev=0;dialog();refresh()};
$('launch').onclick=()=>{if(!paused&&D.begin(s)){chosenPad=null;speak('ระลอก '+s.wave+' • แมลงกำลังเข้าประชิด');save();refresh()}};
function fit(){
  const {width:w,height:h}=field.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  // Keep the entire battlefield reachable, including the four entry lanes.
  const bounds=field.getBoundingClientRect(),vertical=innerHeight>innerWidth;
  const centerY=vertical?Math.min(h*.68,Math.max(h/2,innerHeight/2-bounds.top)):h/2;
  const z=Math.min(w/660,2*Math.min(centerY,h-centerY)/720);
  const x=(w-660*z)/2,y=centerY-360*z;
  layout={w,h,z,x,y,dpr};
  [...$('padTargets').children].forEach((b,i)=>{
    const p=D.pads[i];b.style.left=x+p.x*z+'px';b.style.top=y+(p.y-3)*z+'px';b.style.width=62*z+'px';b.style.height=51*z+'px';
  });
}
new ResizeObserver(fit).observe(field);
function loc(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left-layout.x)/layout.z,y:(e.clientY-r.top-layout.y)/layout.z}}
let held=null,dragged=false,down=null;
field.addEventListener('pointerdown',e=>{
  if(!ongoing()||paused||!e.isPrimary)return;down={x:e.clientX,y:e.clientY};dragged=false;held=e.pointerId;
  if(e.target===canvas){const p=loc(e);D.move(s,p.x,p.y);chosenPad=null;field.setPointerCapture(e.pointerId);refresh()}
});
field.addEventListener('pointermove',e=>{
  if(held!==e.pointerId||paused||!ongoing())return;
  if(!dragged&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<6)return;
  dragged=true;field.setPointerCapture(e.pointerId);const p=loc(e);D.move(s,p.x,p.y);chosenPad=null;
});
field.addEventListener('pointerup',e=>{
  if(e.pointerId!==held)return;held=null;
  if(dragged&&!paused){const p=loc(e),i=D.pads.findIndex(q=>D.dist(q,p)<28);if(i>=0)usePad(i);dragged=false}save()
});
field.addEventListener('pointercancel',()=>{held=null;dragged=false});
window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(e.key)&&ongoing()&&!paused){e.preventDefault();keys.add(e.key)}});
window.addEventListener('keyup',e=>keys.delete(e.key));
document.addEventListener('visibilitychange',()=>{if(document.hidden){keys.clear();if(s.phase==='wave'){paused=true;dialog()}save()}prev=0});window.addEventListener('pagehide',save);
function glow(x,y,r,color){const grad=g.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,color);grad.addColorStop(1,'transparent');g.fillStyle=grad;g.fillRect(x-r,y-r,r*2,r*2)}
function ellipse(x,y,rx,ry,fill,stroke,line=1){g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=line;g.stroke()}}
function line(x,y,tx,ty,color,w){g.beginPath();g.moveTo(x,y);g.lineTo(tx,ty);g.strokeStyle=color;g.lineWidth=w;g.stroke()}
function sprite(img,index,cols,rows,x,y,w,h){
  if(!img.naturalWidth)return;
  const a=img.naturalWidth/cols,b=img.naturalHeight/rows;g.drawImage(img,index%cols*a,Math.floor(index/cols)*b,a,b,x,y,w,h);
}
function text(str,x,y,color='#f8f4d4',size=15){
  g.textAlign='center';g.font='bold '+size+'px system-ui,sans-serif';g.lineJoin='round';g.lineWidth=3.4;g.strokeStyle='#192a30';g.strokeText(str,x,y);g.fillStyle=color;g.fillText(str,x,y);
}
function tile(i){
  const a=D.corners[i],b=D.corners[(i+1)%8],p=D.pads[i],t=s.towers[i],hp=s.walls[i];
  if(!hp){
    g.save();g.setLineDash([5,5]);line(a.x,a.y,b.x,b.y,'#6b4b2f99',3);g.restore();
    ellipse(p.x,p.y-2,17,12,'#5f432bc9','#ead09a',1.5);
    text('+',p.x,p.y+4,'#fff0c4',21);
  }else{
    const n=12,height=hp<D.wallHP*.4?15:24;
    for(let k=0;k<n;k++){const f=(k+.5)/n,x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f;
      const h=height+Math.sin(i*13+k*9)*2;
      line(x+3,y+4,x+8,y,'#6c503788',8);
      line(x,y,x,y-h,'#583d28',10);line(x-1,y-1,x-1,y-h,'#ab7b46',7);line(x-2,y-3,x-2,y-h+2,'#dba964',2);
    }
    for(const offset of [7,16])line(a.x,a.y-offset,b.x,b.y-offset,'#795332',3);
    if(t){const sz=72+t.level*4;sprite(art.tower,t.type,2,2,p.x-sz/2,p.y-sz-7,sz,sz);text('•'.repeat(t.level),p.x,p.y-9,'#ffe093',12)}
    else{text('+',p.x,p.y-19,'#fff5d2',18)}
    if(hp<D.wallHP){line(p.x-15,p.y+5,p.x+15,p.y+5,'#56372b',3);line(p.x-15,p.y+5,p.x-15+30*hp/D.wallHP,p.y+5,'#eeb657',3)}
  }
  if(s.order?.pad===i)ellipse(p.x,p.y,21,10,null,'#ffedab',3);

}
function drawHero(){
  const h=s.hero;ellipse(h.x,h.y,14,5,'#14202baa');g.save();g.translate(h.x,h.y);g.scale(h.face,1);
  const col=Math.floor(clock*(h.target?10:3))%8;sprite(art.hero,(h.target?8:0)+col,8,art.hero.naturalHeight?art.hero.naturalHeight/200:4,-24,-46,48,54);g.restore();
  if(!art.hero.naturalWidth)ellipse(h.x,h.y-9,10,13,'#e8bd85');
}
function drawEnemy(e){
  const f=e.boss?121:e.type===2?85:e.type===1?76:69;g.save();g.translate(e.x,e.y);g.rotate(e.angle);
  g.scale(1+Math.sin(clock*13+e.seed)*.04,1-Math.sin(clock*13+e.seed)*.035);
  sprite(art.bugs,e.type,3,1,-f/2,-f/2,f,f);
  if(!art.bugs.naturalWidth)ellipse(0,0,f*.4,f*.23,'#9edea7');
  g.restore();if(e.flash>0)glow(e.x,e.y,13,'#fff5caaa');
  if(e.hp<e.max){line(e.x-10,e.y-f*.43,e.x+10,e.y-f*.43,'#182328',3);line(e.x-10,e.y-f*.43,e.x-10+20*e.hp/e.max,e.y-f*.43,'#ffad79',2)}
}
function approaches(){
  if(s.phase!=='wave'||s.spawned>=s.count)return;
  const n=D.nextSide(s,s.spawned),pos=[[330,22],[634,360],[330,692],[26,360]],p=pos[n];
  g.save();g.translate(...p);g.rotate(n*Math.PI/2);g.fillStyle='#92532e';g.beginPath();g.moveTo(-8,0);g.lineTo(0,11);g.lineTo(8,0);g.fill();g.restore();
}
function base(){
  const {x,y}=D.base,size=172+3*(s.baseLevel-1);
  ellipse(x,y+10,64,22,'#84603448');
  sprite(art.tower,3,2,2,x-size/2,y-size*.70,size,size);
  text('บ้านจ่อย',x,y+42,'#ffebbc',14);
}
function paintFx(f){
  const a=f.life/f.max;g.save();g.globalAlpha=Math.min(1,a*1.45);
  if(f.kind==='shot'){
    const color=f.type<0?'#fff0aa':D.kits[f.type].color;
    const u=1-a,dx=f.tx-f.x,dy=f.ty-(f.y-19),v=Math.min(1,u+.24);
    line(f.x+u*dx,f.y-19+u*dy,f.x+v*dx,f.y-19+v*dy,color,f.type===2?4:2.8);

  }else if(f.kind==='bite'){
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3,spread=(1-a)*20;
      ellipse(f.x+Math.cos(angle)*spread,f.y+Math.sin(angle)*spread-8*(1-a),3*a+1,2*a+1,'#d7ac75');
    }
  }else if(f.kind==='pop'){
    const r=5+21*(1-a);for(let i=0;i<5;i++){const an=i*2*Math.PI/5;ellipse(f.x+Math.cos(an)*r,f.y+Math.sin(an)*r,2*a+1,2*a+1,'#d4ed92')}
    text('+'+f.value,f.x,f.y-8-(1-a)*24,'#ffdb70',15);
  }else ellipse(f.x,f.y,7+(1-a)*55,5+(1-a)*35,null,f.kind==='breach'?'#ff826a':f.kind==='blast'?'#ffbd71':'#8df2da',2+a*2);
  g.restore();
}
function draw(){
  const {w,h,z,x,y,dpr}=layout;if(!z)return;
  g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#24363c';g.fillRect(0,0,w,h);
  if(art.ground.naturalWidth)g.drawImage(art.ground,0,0,w,h);
  g.translate(x,y);g.scale(z,z);
  approaches();
  if(chosenPad!==null&&s.towers[chosenPad]){
    const pos=D.pads[chosenPad],t=s.towers[chosenPad],rad=D.kits[t.type].range+9*(t.level-1);
    g.setLineDash([5,6]);ellipse(pos.x,pos.y,rad,rad,'#58e0b60a','#93f6d69c',1.5);g.setLineDash([]);
  }
  if(s.hero.target){g.save();g.setLineDash([3,8]);line(s.hero.x,s.hero.y,s.hero.target.x,s.hero.target.y,'#f3e3979c',1.6);g.restore();ellipse(s.hero.target.x,s.hero.target.y,8,4,null,'#f3e397',2)}
  const objects=D.pads.map((p,i)=>({y:p.y,draw:()=>tile(i)}));
  objects.push({y:D.base.y,draw:base},{y:s.hero.y,draw:drawHero});
  for(const e of s.enemies)objects.push({y:e.y,draw:()=>drawEnemy(e)});
  objects.sort((a,b)=>a.y-b.y);for(const o of objects)o.draw();
  for(const f of fx)paintFx(f);
}
function ingest(events){
  for(const e of events){
    if(e.kind==='wall'){speak('สร้างกำแพงด้าน '+(e.pad+1)+' แล้ว');save()}
    else if(e.kind==='build'){const p=D.pads[e.pad],t=s.towers[e.pad];fx.push({kind:'ring',...p,life:.6,max:.6});speak(D.kits[t.type].name+' · ระดับ '+t.level);save()}
    else if(e.kind==='bite'){
      fx.push({...e,life:.38,max:.38});
      if(e.broken){speak('กำแพงด้าน'+directions[e.pad]+'พังแล้ว');save()}
    }
    else if(e.kind==='clear'){speak('ผ่านระลอก '+s.wave+' • โบนัส '+(14+s.wave*2)+' เหรียญ');save();dialog()}
    else if(e.kind==='end'){save();dialog()}
    else{const life=e.kind==='shot'?.17:e.kind==='pop'?.65:.4;fx.push({...e,life,max:life})}
  }
}
function frame(ts){
  const dt=prev?Math.min((ts-prev)/1000,.07):0;prev=ts;
  if(!paused&&!document.hidden&&ongoing()){
    clock+=dt;
    if(keys.size){
      let dx=Number(keys.has('ArrowRight')||keys.has('d'))-Number(keys.has('ArrowLeft')||keys.has('a'));
      let dy=Number(keys.has('ArrowDown')||keys.has('s'))-Number(keys.has('ArrowUp')||keys.has('w'));
      if(dx||dy){const norm=Math.hypot(dx,dy);D.move(s,s.hero.x+dx/norm*230*dt,s.hero.y+dy/norm*230*dt)}
    }
    const events=D.step(s,dt);for(const item of fx)item.life-=dt;fx=fx.filter(f=>f.life>0);ingest(events);
    if(s.phase==='wave'&&ts-saveTime>1600){save();saveTime=ts}
    refresh();
  }
  if(ts>noticeUntil)$('notice').classList.remove('on');draw();requestAnimationFrame(frame);
}
window.addEventListener('gamebackground',()=>{keys.clear();if(s.phase==='wave'){paused=true;dialog()}save()});
fit();refresh();dialog();requestAnimationFrame(frame);
