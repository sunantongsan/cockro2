'use strict';
const D=RiftDefense, $=id=>document.getElementById(id), storeKey='joi.rift-defense.v1';
let s=D.fresh(),restored=false;
try{
  const old=JSON.parse(localStorage.getItem(storeKey));
  if((old?.version===1||old?.version===2)&&old.towers?.length===8&&old.hero&&Array.isArray(old.enemies)&&Number.isFinite(old.baseLevel)&&['prep','wave','won','lost'].includes(old.phase)){s=old;if(s.version===1){s.version=2;s.walls=s.towers.map(t=>t?D.wallHP:0);s.order=null}restored=old.phase==='wave'}
}catch{}
let practiceBase=null;
function save(){if(practiceBase)return;try{localStorage.setItem(storeKey,JSON.stringify(s))}catch{}}
const art={};for(const [key,file] of Object.entries({ground:'frontier',cast:'frontier-cast',tower:'frontier-defense'})){art[key]=new Image();art[key].src='art/'+file+'.webp'}
const canvas=$('world'),g=canvas.getContext('2d'),field=canvas.parentElement;
let paused=restored,selected=0,chosenPad=null,fx=[],prev=0,lastHud='',saveTime=0,clock=0;
let layout={w:660,h:720,z:1,x:0,y:0},noticeUntil=0;
const keys=new Set();
const directions=['เหนือ','ตะวันออกเฉียงเหนือ','ตะวันออก','ตะวันออกเฉียงใต้','ใต้','ตะวันตกเฉียงใต้','ตะวันตก','ตะวันตกเฉียงเหนือ'];
let installedRevision=0, shopOpen=false, audio, muted=false;
try{muted=localStorage.getItem('joi.sound')==='off'}catch{}
function unlockAudio(){
  if(muted)return;
  try{if(!audio)audio=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}
}
document.addEventListener('pointerdown',unlockAudio,{passive:true});
let lastSound=0;
function sound(kind){
  if(!audio||audio.state!=='running'||muted)return;
  const now=audio.currentTime, shot=kind==='shot';
  if(shot&&now-lastSound<.12)return;if(shot)lastSound=now;
  const tones={shot:[105,39,.075,.055],wall:[180,82,.13,.1],build:[280,560,.22,.08],bite:[94,52,.13,.09],pop:[620,940,.12,.05],clear:[410,820,.35,.10],breach:[130,55,.32,.1]};
  const t=tones[kind];if(!t)return;
  const osc=audio.createOscillator(),env=audio.createGain();osc.type=shot||kind==='bite'?'triangle':'sine';
  osc.frequency.setValueAtTime(t[0],now);osc.frequency.exponentialRampToValueAtTime(t[1],now+t[2]);
  env.gain.setValueAtTime(.001,now);env.gain.exponentialRampToValueAtTime(t[3],now+.008);env.gain.exponentialRampToValueAtTime(.001,now+t[2]);
  osc.connect(env);env.connect(audio.destination);osc.start(now);osc.stop(now+t[2]+.01);
}
function lesson(){
  if(s.phase!=='prep'||s.wave!==0)return '';
  if(!s.walls[0]&&s.scrap>=D.wallPrice)return 'wall';
  if(s.walls[0]&&!s.towers[0]&&s.scrap>=D.kits[0].cost)return 'gun';
  return 'ready';
}
function guideAction(){
  if(paused||s.order)return;
  const step=lesson();
  if(step==='wall'||step==='gun'){job(0,0);return}
  if(step==='ready')$('launch').click();
}
$('lessonAction').onclick=guideAction;
$('shopToggle').onclick=()=>{shopOpen=!shopOpen;chosenPad=null;lastHud='';refresh()};
$('sound').onclick=()=>{muted=!muted;if(!muted)unlockAudio();try{localStorage.setItem('joi.sound',muted?'off':'on')}catch{}dialog()};

fetch('patch.json',{cache:'no-store'}).then(r=>r.json()).then(m=>{installedRevision=m.revision;if(paused)dialog()}).catch(()=>{});
function speak(str){$('notice').textContent=str;$('notice').classList.add('on');noticeUntil=performance.now()+2300}
function ongoing(){return ['prep','wave'].includes(s.phase)}
function refresh(){
  const step=lesson();
  const stamp=[shopOpen,step,s.phase,s.wave,s.hp,s.scrap,s.walls.join(','),s.spawned,s.enemies.length,s.order?.pad,selected,chosenPad,s.baseLevel,s.gunLevel,s.towers.map(t=>t?t.type+'-'+t.level:'_').join(),paused].join('/');
  if(stamp===lastHud)return;lastHud=stamp;
  $('hp').textContent=s.hp+'/'+D.shieldMax(s);$('shield').style.width=(100*s.hp/D.shieldMax(s))+'%';$('wallet').textContent=s.scrap;
  const live=s.phase==='wave',ready=s.phase==='prep',w=Math.min(D.waves,s.wave+(ready?1:0)),rem=s.count-s.spawned+s.enemies.length;
  $('tag').textContent=(s.wave===0||s.wave===1&&live)?'ทางเหนือ · ฝูงมดยักษ์':live?'แมลงกำลังบุกทั้ง 4 ทิศ':'ระลอกต่อไป · ทั้ง 4 ทิศ';$('wavetag').classList.toggle('live',live);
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
  const guided=!!step, open=shopOpen||chosenPad!==null;
  document.querySelector('main').classList.toggle('guided',guided);
  document.querySelector('main').classList.toggle('shop-open',!guided&&open);
  $('lesson').hidden=!guided;$('shopToggle').hidden=guided;
  $('shopToggle').textContent=open?'ปิดโรงช่าง':'โรงช่าง · สร้างและอัปเกรด';
  $('shopToggle').setAttribute('aria-expanded',String(open));
  if(guided){
    const wall=step==='wall',gun=step==='gun';
    $('lessonTitle').textContent=wall?'กั้นทางเข้าบ้านจ่อย':gun?'ติดป้อมบนกำแพง':'เตรียมรับฝูงแรก';
    $('lessonHint').textContent=s.order?'จ่อยกำลังไปสร้างที่จุดปักธง':wall?'ฝูงมดจะมาจากทางเหนือ แตะธงที่ลานหน้าบ้าน':gun?'ป้อมปืนกลจะยิงแมลงที่เดินเข้ามาเอง':'มดยักษ์ 5 ตัวจะเข้าทางเหนือ จ่อยและป้อมยิงอัตโนมัติ';
    $('lessonAction').disabled=!!s.order;
    $('lessonAction').textContent=s.order?'กำลังก่อสร้าง…':wall?'สร้างกำแพง · 12 เหรียญ':gun?'ติดป้อมปืนกล · 30 เหรียญ':'เริ่มรับฝูงมด';
  }
  [...$('padTargets').children].forEach((b,i)=>{b.hidden=guided?(i!==0||step==='ready'):(!s.walls[i]&&s.phase==='wave'&&!shopOpen);if(guided&&i===0)b.setAttribute('aria-label',step==='wall'?'สร้างกำแพงเหนือ 12 เหรียญ':'ติดป้อมปืนกล 30 เหรียญ')});
  $('pause').disabled=!ongoing();
}
function job(i,type){const msg=D.order(s,i,type);if(msg)speak(msg);else{chosenPad=null;save()}refresh()}
function usePad(i){if(paused||!ongoing())return;if(lesson()){if(i===0)guideAction();return;}if(s.walls[i]){chosenPad=i;refresh()}else job(i,selected)}
for(const [i,k] of D.kits.entries()){
  const b=document.createElement('button');b.className='kit';b.setAttribute('aria-label',k.name+' ราคา '+k.cost);
  const img=document.createElement('span');img.className='model';img.style.backgroundPosition=(i%2*100)+'% '+(Math.floor(i/2)*100)+'%';
  const words=document.createElement('div'),title=document.createElement('b'),desc=document.createElement('small'),price=document.createElement('span');
  title.textContent=k.name;desc.textContent=k.desc;words.append(title,desc);price.className='price';price.textContent='◉ '+k.cost;b.append(img,words,price);
  b.onclick=()=>{selected=i;if(chosenPad!==null&&s.walls[chosenPad]&&!s.towers[chosenPad]){job(chosenPad,i);return} speak(k.name+' · '+k.desc+' · แตะบนกำแพงเพื่อติดตั้ง');refresh()};$('kits').append(b);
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
  $('practice').hidden=!practiceBase&&!!lesson();$('practice').textContent=practiceBase?'กลับฐานเดิม':'ฝึกสร้างกำแพงและป้อม';
  if(practiceBase&&s.phase==='prep'&&s.wave===1){$('dialogTitle').textContent='ป้องกันฝูงแรกสำเร็จ';$('dialogBody').textContent='คุณสร้างกำแพงและป้อมได้แล้ว กลับไปเล่นฐานเดิมได้เลย'}
  $('sound').textContent=muted?'เปิดเสียงเอฟเฟกต์':'ปิดเสียงเอฟเฟกต์';
  $('resume').textContent=practiceBase&&s.phase==='prep'&&s.wave===1?'กลับไปเล่นฐานเดิม':end?'ตั้งฐานใหม่':'กลับเข้าสนาม';
}
function leavePractice(){
  s=practiceBase;practiceBase=null;paused=false;chosenPad=null;shopOpen=false;fx=[];keys.clear();prev=0;lastHud='';dialog();refresh();
}
$('practice').onclick=()=>{
  if(practiceBase){leavePractice();return;}
  practiceBase=s;s=D.fresh();selected=0;chosenPad=null;shopOpen=false;paused=false;fx=[];keys.clear();prev=0;lastHud='';dialog();refresh();
};
$('pause').onclick=()=>{if(ongoing()){paused=true;save();keys.clear();dialog()}};
$('resume').onclick=()=>{if(practiceBase&&s.wave===1&&s.phase==='prep'){leavePractice();return}if(!ongoing()){s=D.fresh();fx=[];selected=0;chosenPad=null;shopOpen=false;save()}paused=false;prev=0;dialog();refresh()};
$('launch').onclick=()=>{if(!paused&&D.begin(s)){chosenPad=null;shopOpen=false;speak('ระลอก '+s.wave+' • แมลงกำลังเข้าประชิด');save();refresh()}};
function fit(){
  const {width:w,height:h}=field.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const z=Math.min(w/540,h/565);
  const x=w/2-330*z,y=h*.52-360*z;
  layout={w,h,z,x,y,dpr};
  [...$('padTargets').children].forEach((b,i)=>{
    const p=D.pads[i];b.style.left=x+p.x*z+'px';b.style.top=y+(p.y-3)*z+'px';b.style.width=Math.max(42,62*z)+'px';b.style.height=Math.max(42,51*z)+'px';
  });
}
new ResizeObserver(fit).observe(field);
function loc(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left-layout.x)/layout.z,y:(e.clientY-r.top-layout.y)/layout.z}}
let held=null,dragged=false,down=null;
field.addEventListener('pointerdown',e=>{
  if(!ongoing()||paused||!e.isPrimary)return;down={x:e.clientX,y:e.clientY};dragged=false;held=e.pointerId;
  if(e.target===canvas&&!lesson()){const p=loc(e);D.move(s,p.x,p.y);chosenPad=null;field.setPointerCapture(e.pointerId);refresh()}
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
function buildFlag(p){
  const pulse=(Math.sin(clock*3)+1)/2;
  ellipse(p.x,p.y,24+pulse*8,10+pulse*4,null,'rgba(255,231,145,'+(.85-pulse*.55)+')',2);
  line(p.x,p.y,p.x,p.y-37,'#402d20',4);
  g.fillStyle='#f6bf4c';g.beginPath();g.moveTo(p.x,p.y-39);g.lineTo(p.x+29,p.y-37);g.lineTo(p.x+21,p.y-28);g.lineTo(p.x+27,p.y-21);g.lineTo(p.x,p.y-22);g.fill();
}
function tile(i){
  const a=D.corners[i],b=D.corners[(i+1)%8],p=D.pads[i],t=s.towers[i],hp=s.walls[i],step=lesson();
  if(!hp){
    if(step){if(i===0&&step==='wall')buildFlag(p);return;}
    if(s.phase==='prep'||shopOpen){ellipse(p.x,p.y-2,15,10,'#392b21c9','#ebd39b',1.5);text('+',p.x,p.y+3,'#fff0c4',16)}
    return;
  }
  const left=a.x<b.x?a:b,right=a.x<b.x?b:a;
  const height=hp<D.wallHP*.4?18:30,dx=right.x-left.x,dy=right.y-left.y;
  if(art.tower.naturalWidth){
    g.save();g.transform(dx/348,dy/348,-.07,1,left.x,left.y);
    g.fillStyle='#4c372666';g.fillRect(0,0,348,5);
    // Crop the continuous timber face from the lower-right atlas cell.
    g.drawImage(art.tower,395,518,362,124,-2,-height,352,height+2);g.restore();
  }
  if(t){const sz=68+t.level*3,aim=t.aim||0,recoil=Math.max(0,Math.min(.13,(t.fired||-1)-clock+.13))*22;
    ellipse(p.x+4,p.y-height+4,18,7,'#382b2866');g.save();g.translate(p.x,p.y-height+5);g.scale(Math.cos(aim)<0?-1:1,1);g.rotate(Math.sin(aim)*.21);
    sprite(art.tower,t.type,2,2,-sz/2-recoil,-sz+8,sz,sz);g.restore()}
  else if(step==='gun'&&i===0)buildFlag({x:p.x,y:p.y-height+4});
  else if(!step&&s.phase==='prep')text('+',p.x,p.y-height+4,'#fff5d2',15);
  if(hp<D.wallHP){line(p.x-17,p.y+5,p.x+17,p.y+5,'#3f211c',4);line(p.x-17,p.y+5,p.x-17+34*hp/D.wallHP,p.y+5,'#eaa051',3)}
}
function drawHero(){
  const h=s.hero,walk=h.target?Math.sin(clock*15):0;
  ellipse(h.x+3,h.y+1,14,5,'#342d2959');g.save();g.translate(h.x,h.y-Math.abs(walk)*2);g.scale(h.face,1);g.rotate(walk*.035);
  sprite(art.cast,3,2,2,-25,-48,50,50);g.restore();
}
function drawEnemy(e){
  const f=e.boss?119:e.type===2?88:e.type===1?79:72;
  const gait=Math.sin(clock*(e.type===2?9:16)+e.seed),hop=e.type===1?Math.max(0,gait)*6:Math.abs(gait)*1.6;
  ellipse(e.x+4,e.y+4,f*.31,f*.11,'#3e2f2666');
  g.save();g.translate(e.x,e.y-hop);g.scale(Math.cos(e.angle)<0?-1:1,1);
  g.rotate(.67*Math.sin(e.angle)+.035*gait);g.transform(1,.009*gait,.033*gait,1,0,0);
  sprite(art.cast,e.type,2,2,-f/2,-f*.60,f,f);
  g.restore();if(e.flash>0)glow(e.x,e.y-6,11,'#fff2bbad');
  if(e.hp<e.max){line(e.x-11,e.y-f*.38,e.x+11,e.y-f*.38,'#382a24',3);line(e.x-11,e.y-f*.38,e.x-11+22*e.hp/e.max,e.y-f*.38,'#fe9e4d',2)}
}
function approaches(){
  if(s.phase!=='wave'||s.spawned>=s.count)return;
  const {x,y,z,w,h}=layout, side=D.nextSide(s,s.spawned);
  const p=[[330,Math.max(24,(30-y)/z)],[Math.min(633,(w-x-18)/z),360],[330,Math.min(693,(h-y-20)/z)],[Math.max(25,(20-x)/z),360]][side];
  g.save();g.translate(...p);g.rotate(side*Math.PI/2);
  for(let i=0;i<2;i++){g.beginPath();g.moveTo(-8,i*7);g.lineTo(0,i*7+6);g.lineTo(8,i*7);g.strokeStyle='#fff0bc';g.lineWidth=3;g.stroke()}g.restore();
}
const land={x:65,y:20,w:530,h:706.67};
function base(){
  if(!art.ground.naturalWidth)return;
  // Redraw the house above people and bugs that have walked behind its roof.
  const profile=[[.237,.492],[.277,.465],[.302,.414],[.391,.334],[.589,.364],[.69,.410],[.766,.451],[.771,.539],[.651,.579],[.478,.574],[.267,.533]];
  g.save();g.beginPath();profile.forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](land.x+x*land.w,land.y+y*land.h));g.closePath();g.clip();g.drawImage(art.ground,land.x,land.y,land.w,land.h);g.restore();
}
let groundCache=null;
function landscape(){
  if(!art.ground.naturalWidth)return;
  const {x,y,w,h}=land;
  if(groundCache&&groundCache.width===canvas.width&&groundCache.height===canvas.height){
    g.drawImage(groundCache,-layout.x/layout.z,-layout.y/layout.z,layout.w/layout.z,layout.h/layout.z);return;
  }
  const layer=document.createElement('canvas');layer.width=canvas.width;layer.height=canvas.height;
  const ctx=layer.getContext('2d');ctx.setTransform(layout.z*layout.dpr,0,0,layout.z*layout.dpr,layout.x*layout.dpr,layout.y*layout.dpr);
  const left=Math.min(x,-layout.x/layout.z), top=Math.min(y,-layout.y/layout.z);
  const right=Math.max(x+w,(layout.w-layout.x)/layout.z), bottom=Math.max(y+h,(layout.h-layout.y)/layout.z);
  const cols=[0,.22,.79,1], rows=[0,.32,.60,1];
  const dx=[left,x+w*cols[1],x+w*cols[2],right],dy=[top,y+h*rows[1],y+h*rows[2],bottom];
  const sw=art.ground.naturalWidth,sh=art.ground.naturalHeight;
  for(let j=0;j<3;j++)for(let i=0;i<3;i++){
    ctx.drawImage(art.ground,cols[i]*sw,rows[j]*sh,(cols[i+1]-cols[i])*sw,(rows[j+1]-rows[j])*sh,
      dx[i],dy[j],dx[i+1]-dx[i]+.12,dy[j+1]-dy[j]+.12);
  }
  groundCache=layer;g.drawImage(layer,-layout.x/layout.z,-layout.y/layout.z,layout.w/layout.z,layout.h/layout.z);
}
function paintFx(f){
  const a=f.life/f.max;g.save();g.globalAlpha=Math.min(1,a*1.45);
  if(f.kind==='shot'){
    const color=f.type<0?'#fff0aa':D.kits[f.type].color;
    const u=1-a,dx=f.tx-f.x,dy=f.ty-(f.y-19),v=Math.min(1,u+.24);
    line(f.x+u*dx,f.y-19+u*dy,f.x+v*dx,f.y-19+v*dy,color,f.type===2?4:2.8);

    glow(f.x,f.y-19,7*a,'#fff5b9dc');if(a<.5)glow(f.tx,f.ty-4,11*a,'#ffce82d9');
  }else if(f.kind==='construction'||f.kind==='bite'){
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3,spread=(1-a)*20;
      ellipse(f.x+Math.cos(angle)*spread,f.y+Math.sin(angle)*spread-12*(1-a),6*a+1,3*a+1,'#d2b389c4');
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
  g.translate(x,y);g.scale(z,z);landscape();
  approaches();
  if(chosenPad!==null&&s.towers[chosenPad]){
    const pos=D.pads[chosenPad],t=s.towers[chosenPad],rad=D.kits[t.type].range+9*(t.level-1);
    g.setLineDash([5,6]);ellipse(pos.x,pos.y,rad,rad,'#58e0b60a','#93f6d69c',1.5);g.setLineDash([]);
  }
  if(s.hero.target){g.save();g.setLineDash([3,8]);line(s.hero.x,s.hero.y,s.hero.target.x,s.hero.target.y,'#f3e3979c',1.6);g.restore();ellipse(s.hero.target.x,s.hero.target.y,8,4,null,'#f3e397',2)}
  const objects=D.pads.map((p,i)=>({y:p.y,draw:()=>tile(i)}));
  objects.push({y:land.y+land.h*.55,draw:base},{y:s.hero.y,draw:drawHero});
  for(const e of s.enemies)objects.push({y:e.y,draw:()=>drawEnemy(e)});
  objects.sort((a,b)=>a.y-b.y);for(const o of objects)o.draw();
  for(const f of fx)paintFx(f);
}
function ingest(events){
  for(const e of events){
    sound(e.kind);
    if(e.kind==='shot'){
      const aim=Math.atan2(e.ty-e.y,e.tx-e.x);
      if(e.type>=0){
        const index=D.pads.findIndex(p=>p.x===e.x&&p.y===e.y),tower=s.towers[index];
        if(tower){tower.aim=aim;tower.fired=clock;}
        e.x+=Math.cos(aim)*24;e.y+=Math.sin(aim)*7-30;
      }else if(!s.hero.target){s.hero.face=Math.cos(aim)<0?-1:1;e.x+=s.hero.face*13;}
    }
    if(e.kind==='wall'){fx.push({kind:'construction',...D.pads[e.pad],life:.52,max:.52});speak('สร้างกำแพงด้าน '+(e.pad+1)+' แล้ว');save()}
    else if(e.kind==='build'){const p=D.pads[e.pad],t=s.towers[e.pad];fx.push({kind:'ring',...p,life:.6,max:.6});speak(D.kits[t.type].name+' · ระดับ '+t.level);save()}
    else if(e.kind==='bite'){
      fx.push({...e,life:.38,max:.38});
      if(e.broken){speak('กำแพงด้าน'+directions[e.pad]+'พังแล้ว');save()}
    }
    else if(e.kind==='clear'){if(practiceBase&&s.wave===1)paused=true;speak('ผ่านระลอก '+s.wave+' • โบนัส '+(14+s.wave*2)+' เหรียญ');save();dialog()}
    else if(e.kind==='end'){save();dialog()}
    else{const life=e.kind==='shot'?.17:e.kind==='pop'?.65:.4;fx.push({...e,life,max:life})}
  }
}
function frame(ts){
  const dt=prev?Math.min((ts-prev)/1000,.32):0;prev=ts;
  if(!paused&&!document.hidden&&ongoing()){
    clock+=dt;
    if(keys.size){
      let dx=Number(keys.has('ArrowRight')||keys.has('d'))-Number(keys.has('ArrowLeft')||keys.has('a'));
      let dy=Number(keys.has('ArrowDown')||keys.has('s'))-Number(keys.has('ArrowUp')||keys.has('w'));
      if(dx||dy){const norm=Math.hypot(dx,dy);D.move(s,s.hero.x+dx/norm*230*dt,s.hero.y+dy/norm*230*dt)}
    }
    const events=[];let remaining=dt;while(remaining>0){const sub=Math.min(remaining,1/30);events.push(...D.step(s,sub));remaining-=sub}for(const item of fx)item.life-=dt;fx=fx.filter(f=>f.life>0);ingest(events);
    if(s.phase==='wave'&&ts-saveTime>1600){save();saveTime=ts}
    refresh();
  }
  if(ts>noticeUntil)$('notice').classList.remove('on');draw();requestAnimationFrame(frame);
}
window.addEventListener('gamebackground',()=>{keys.clear();if(s.phase==='wave'){paused=true;dialog()}save()});
fit();refresh();dialog();requestAnimationFrame(frame);
