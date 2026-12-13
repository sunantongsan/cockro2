'use strict';
const D=RiftDefense, $=id=>document.getElementById(id), storeKey='joi.rift-defense.v1';
let s=D.fresh(),restored=false;
try{
  const old=JSON.parse(localStorage.getItem(storeKey));
  if(old?.version===1&&old.towers?.length===8&&old.hero&&Array.isArray(old.enemies)&&Number.isFinite(old.baseLevel)&&['prep','wave','won','lost'].includes(old.phase)){s=old;restored=old.phase==='wave'}
}catch{}
function save(){try{localStorage.setItem(storeKey,JSON.stringify(s))}catch{}}
const art={};for(const [key,file] of Object.entries({ground:'rift-ground',bugs:'swarm',tower:'sentinels',hero:'joi'})){art[key]=new Image();art[key].src='art/'+file+'.webp'}
const canvas=$('world'),g=canvas.getContext('2d'),field=canvas.parentElement;
let paused=restored,selected=0,chosenPad=null,fx=[],prev=0,lastHud='',saveTime=0,clock=0;
let layout={w:660,h:720,z:1,x:0,y:0},noticeUntil=0;
const keys=new Set();
function speak(str){$('notice').textContent=str;$('notice').classList.add('on');noticeUntil=performance.now()+2300}
function ongoing(){return ['prep','wave'].includes(s.phase)}
function refresh(){
  const stamp=[s.phase,s.wave,s.hp,s.scrap,s.spawned,s.enemies.length,s.order?.pad,selected,chosenPad,s.baseLevel,s.gunLevel,s.towers.map(t=>t?t.type+'-'+t.level:'_').join(),paused].join('/');
  if(stamp===lastHud)return;lastHud=stamp;
  $('hp').textContent=s.hp+'/'+D.shieldMax(s);$('shield').style.width=(100*s.hp/D.shieldMax(s))+'%';$('wallet').textContent=s.scrap;
  const live=s.phase==='wave',ready=s.phase==='prep',w=Math.min(D.waves,s.wave+(ready?1:0)),rem=s.count-s.spawned+s.enemies.length;
  $('tag').textContent=live?'ตรวจพบแมลงทั้ง 4 ทิศ':'ฐานจ่อย • แนวป้องกัน';$('wavetag').classList.toggle('live',live);
  $('phaseLabel').textContent=live?'กำลังป้องกัน':ready?'เตรียมตั้งรับ':'จบการป้องกัน';
  $('waveTitle').textContent='ระลอก '+w+' / '+D.waves;
  $('counter').textContent=live?'เหลือ '+rem+' ตัว':ready?'ตรวจพบ '+D.total(w)+' ตัว':'กำจัด '+s.kills+' ตัว';
  $('progress').firstElementChild.style.width=(live?100*(1-rem/s.count):100*s.wave/D.waves)+'%';
  $('towerCount').textContent=s.towers.filter(Boolean).length+' / 8 แท่น';
  for(const [i,b] of [...$('kits').children].entries()){b.setAttribute('aria-pressed',String(i===selected));b.disabled=!ongoing()}
  for(const [i,b] of [...$('padTargets').children].entries()){
    const t=s.towers[i];b.setAttribute('aria-label','แท่น '+(i+1)+' · '+(t?D.kits[t.type].name+' ระดับ '+t.level:'สร้าง'+D.kits[selected].name));b.disabled=!ongoing();
  }
  $('launch').disabled=!ready||!!s.order;$('launch').textContent=live?'อยู่ระหว่างการบุก':s.order?'กำลังประกอบ…':'เริ่มระลอก '+w;
  $('hint').textContent=s.order?'จ่อยกำลังไปประกอบที่แท่น '+(s.order.pad+1):live?'ลากเพื่อเดิน จ่อยยิงแมลงใกล้ตัวอัตโนมัติ':'เลือกอาวุธแล้วแตะ + บนสนามให้จ่อยไปสร้าง';
  for(const [id,key,n] of [['baseUp','baseLevel','โล่ฐาน'],['gunUp','gunLevel','ปืนจ่อย']]){
    const b=$(id),level=s[key],cost=D.improveCost(s,key);
    b.textContent=n+' Lv.'+level;const sm=document.createElement('small');sm.textContent=level>=4?'ระดับสูงสุด':'อัปเกรด ◉ '+cost;b.append(sm);b.disabled=!ongoing()||s.scrap<cost||level>=4;
    b.title=key==='baseLevel'?'เพิ่มความจุโล่ 35 และฟื้นโล่ได้สูงสุด 60':'เพิ่มพลัง ระยะ และความถี่การยิงของจ่อย';
  }
  const t=chosenPad===null?null:s.towers[chosenPad];$('choice').hidden=!t;
  if(t){
    $('choice').textContent=D.kits[t.type].name+' · แท่น '+(chosenPad+1)+' · Lv.'+t.level;
    const b=document.createElement('button');b.textContent=t.level===4?'ระดับสูงสุด':'อัปเกรดป้อม ◉ '+D.upgrade(t);b.disabled=!!D.estimate(s,chosenPad,t.type).why||!!s.order;
    b.onclick=()=>job(chosenPad,t.type);$('choice').append(b);
  }
  $('pause').disabled=!ongoing();
}
function job(i,type){const msg=D.order(s,i,type);if(msg)speak(msg);else{chosenPad=null;save()}refresh()}
function usePad(i){if(paused||!ongoing())return;if(s.towers[i]){chosenPad=i;refresh()}else job(i,selected)}
for(const [i,k] of D.kits.entries()){
  const b=document.createElement('button');b.className='kit';b.setAttribute('aria-label',k.name+' ราคา '+k.cost);
  const img=document.createElement('span');img.className='model';img.style.backgroundPosition=(i%2*100)+'% '+(Math.floor(i/2)*100)+'%';
  const words=document.createElement('div'),title=document.createElement('b'),desc=document.createElement('small'),price=document.createElement('span');
  title.textContent=k.name;desc.textContent=k.desc;words.append(title,desc);price.className='price';price.textContent='◉ '+k.cost;b.append(img,words,price);
  b.onclick=()=>{selected=i;chosenPad=null;speak(k.name+' · '+k.desc+' · แตะแท่นเพื่อสร้าง');refresh()};$('kits').append(b);
}
for(let i=0;i<8;i++){const b=document.createElement('button');b.className='pad';b.onclick=()=>usePad(i);$('padTargets').append(b)}
for(const [id,key] of [['baseUp','baseLevel'],['gunUp','gunLevel']])$(id).onclick=()=>{
  if(!paused&&D.improve(s,key)){save();speak(key==='baseLevel'?'เสริมฐานและฟื้นโล่แล้ว':'ปืนจ่อยแรงขึ้นแล้ว');fx.push({kind:'ring',x:D.base.x,y:D.base.y,life:.65,max:.65});refresh()}
};
function dialog(){
  const end=!ongoing();$('overlay').hidden=!paused&&!end;if($('overlay').hidden)return;
  $('dialogTag').textContent='ฐานจ่อย • ระลอก '+s.wave+' / '+D.waves;
  $('dialogTitle').textContent=end?(s.phase==='won'?'รักษาฐานสำเร็จ':'แนวป้องกันแตก'):'พักการป้องกัน';
  $('dialogBody').textContent=end?'จ่อยและป้อมกำจัดแมลงต่างดาวได้ '+s.kills+' ตัว':('โล่ '+s.hp+' / '+D.shieldMax(s)+' · เงิน '+s.scrap+' เหรียญ');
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
  const p=D.pads[i],t=s.towers[i],now=clock;
  const active=s.order?.pad===i||chosenPad===i;
  ellipse(p.x,p.y+4,34,17,'#14262bc9',active?'#ffe19a':t?'#8eaea0':'#5fa99e',2);
  ellipse(p.x,p.y+1,28,13,t?'#3b5355':'#385b58',t?'#7eaea5':'#8de6c8',1.7);
  if(!t){text('+',p.x,p.y+7,'#a8f5d7',25);if(s.order?.pad===i){g.strokeStyle='#ffe49b';g.lineWidth=4;g.beginPath();g.arc(p.x,p.y,31,-Math.PI/2,-Math.PI/2+Math.max(.06,s.order.time/.55)*2*Math.PI);g.stroke()}return}
  const size=77+(t.level-1)*5;sprite(art.tower,t.type,2,2,p.x-size/2,p.y-size*.82,size,size);
  const k=D.kits[t.type];glow(p.x,p.y-size*.49,11+Math.sin(now*4+i)*2,k.color+'66');
  for(let n=0;n<t.level;n++)ellipse(p.x+(n-(t.level-1)/2)*8,p.y+12,2.8,2.8,k.color);
}
function drawHero(){
  const h=s.hero;ellipse(h.x,h.y,14,5,'#14202baa');g.save();g.translate(h.x,h.y);g.scale(h.face,1);
  const col=Math.floor(clock*(h.target?10:3))%8;sprite(art.hero,(h.target?8:0)+col,8,art.hero.naturalHeight?art.hero.naturalHeight/200:4,-24,-46,48,54);g.restore();
  if(!art.hero.naturalWidth)ellipse(h.x,h.y-9,10,13,'#e8bd85');
}
function drawEnemy(e){
  const f=e.boss?66:e.type===2?44:e.type===1?35:32;g.save();g.translate(e.x,e.y);g.rotate(e.angle);
  g.scale(1+Math.sin(clock*13+e.seed)*.04,1-Math.sin(clock*13+e.seed)*.035);
  sprite(art.bugs,e.type,3,1,-f/2,-f/2,f,f);
  if(!art.bugs.naturalWidth)ellipse(0,0,f*.4,f*.23,'#9edea7');
  g.restore();if(e.flash>0)glow(e.x,e.y,13,'#fff5caaa');
  if(e.hp<e.max){line(e.x-10,e.y-f*.43,e.x+10,e.y-f*.43,'#182328',3);line(e.x-10,e.y-f*.43,e.x-10+20*e.hp/e.max,e.y-f*.43,'#ffad79',2)}
}
function drawPortals(){
  const pos=[[330,25],[632,360],[330,692],[28,360]],live=s.phase==='wave';
  for(let i=0;i<4;i++){
    const [x,y]=pos[i],hot=live&&s.spawned<s.count&&i===D.nextSide(s,s.spawned),t=clock*2+i;
    g.save();g.translate(x,y);g.rotate(i*Math.PI/2);
    glow(0,0,hot?38:29,hot?'#ff746988':'#b277f050');
    ellipse(0,0,19+Math.sin(t)*3,8,'#30203c99',hot?'#ffa18f':'#ca94df',2);
    for(let n=0;n<2;n++){const by=12+n*7+(live?Math.sin(t)*2:0);line(-6,by,0,by+4,hot?'#ffb08e':'#d1a7ce',2);line(0,by+4,6,by,hot?'#ffb08e':'#d1a7ce',2)}
    g.restore();
  }
}
function base(){
  const {x,y}=D.base;
  glow(x,y-10,67,'#60eff039');ellipse(x,y+9,53,22,'#1329329e','#89d9d487',2);
  const size=105+(s.baseLevel-1)*4;sprite(art.tower,3,2,2,x-size/2,y-size*.72,size,size);
  g.save();g.setLineDash([7,9]);g.lineDashOffset=-clock*6;ellipse(x,y+8,60,27,null,'#8bebd580',1.5);g.restore();
  text('ฐานจ่อย  '+s.baseLevel,x,y+36,'#dbffe8',13);
}
function paintFx(f){
  const a=f.life/f.max;g.save();g.globalAlpha=Math.min(1,a*1.45);
  if(f.kind==='shot'){
    const color=f.type<0?'#fff0aa':D.kits[f.type].color;
    if(f.type===1){const mx=(f.x+f.tx)/2+8,my=(f.y+f.ty)/2-11;line(f.x,f.y-19,mx,my,color,3);line(mx,my,f.tx,f.ty,color,2)}
    else {line(f.x,f.y-19,f.tx,f.ty,color,f.type===2?4:2.3);glow(f.tx,f.ty,9,color+'aa')}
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
  drawPortals();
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
    if(e.kind==='build'){const p=D.pads[e.pad],t=s.towers[e.pad];fx.push({kind:'ring',...p,life:.6,max:.6});speak(D.kits[t.type].name+' · ระดับ '+t.level);save()}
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
