'use strict';
const R=Region, $=id=>document.getElementById(id), key='joi.region.4x.v2';
let s=R.fresh();try{const v=JSON.parse(localStorage.getItem(key));if(v?.version===2&&v.land?.home==='home')s=v}catch{}
let selected='home',popup='',working=false,timer,anim=0;const save=()=>{try{localStorage.setItem(key,JSON.stringify(s))}catch{}};
let view='home';
const valley=new Image(),structures=new Image();
valley.onload=paint;structures.onload=paint;
valley.src='art/valley.webp';structures.src='art/improvements.webp';
const structureIndex={farm:0,sawmill:1,foundry:2,watch:3,cottage:4,home:5};
const joiImage=new Image();joiImage.src='art/joi.webp';const linImage=new Image();linImage.src='art/lin.webp';
const kindNames={field:'พื้นที่เพาะปลูก',forest:'แหล่งไม้',market:'ย่านการค้าร้าง',yard:'แหล่งเศษเหล็ก',camp:'ฐานศัตรู',home:'ศูนย์กลางชุมชน'};
const des={field:'ที่ดินเหมาะกับการปลูกอาหารเลี้ยงคนในชุมชน',forest:'ตั้งโรงเลื่อยที่นี่เพื่อผลิตไม้ทุกวัน',yard:'ค้นซากได้ทุกวัน หรือตั้งลานแยกเหล็กเพื่อผลิตระยะยาว',market:'ส่งจ่อยเข้าไปเลือกจุดค้นของในซากตึก หรือขยายเขตมาตั้งลานแยกเหล็ก'};
function say(v){$('toast').textContent=v;$('toast').classList.add('on');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.remove('on'),2200)}
function center(t){return [366+(t.q+t.r/2)*132,224+t.r*69]}
function warp(x,y){return [x+Math.max(-52,Math.min(122,(219-y)*.91)),y+9]}
function polygon(t){const [x,y]=center(t);return [[0,-46],[66,-23],[66,23],[0,46],[-66,23],[-66,-23]].map(([dx,dy])=>warp(x+dx,y+dy))}
function paint(){
 const canvas=$('terrain');if(!canvas||view!=='map')return;const g=canvas.getContext('2d');g.setTransform(2,0,0,2,0,0);
 g.clearRect(0,0,732,452);if(valley.naturalWidth)g.drawImage(valley,0,0,732,452);
 const path=t=>{g.beginPath();polygon(t).forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath()};
 const badge=(x,y,text,colour)=>{g.fillStyle=colour;g.beginPath();g.arc(x,y,12,0,2*Math.PI);g.fill();g.strokeStyle='#f9ebc3';g.lineWidth=1.5;g.stroke();g.fillStyle='#fff7d5';g.font='bold 15px system-ui';g.textAlign='center';g.fillText(text,x,y+5)};
 for(const t of Object.values(R.tiles)){
  const seen=R.visible(s,t.id),land=s.land[t.id];path(t);
  g.fillStyle=land?'#3bac7424':seen?'#243b3225':'#243d4b88';g.fill();
  g.strokeStyle=land?'#a2efbb':seen?'#fff6d592':'#cfdfca60';g.lineWidth=land?2.6:1;g.stroke();
 }
 for(const t of Object.values(R.tiles)){
  const [x,y]=warp(...center(t)),land=s.land[t.id],si=structureIndex[land];
  if(si!==undefined&&structures.naturalWidth){g.drawImage(structures,si%3*192,Math.floor(si/3)*192,192,192,x-41,y-64,82,82)}
  if(!R.visible(s,t.id)&&R.linked(s,t.id))badge(x,y,'?','#735c2a');
  if(R.visible(s,t.id)&&t.id==='camp'&&!s.campCleared)badge(x,y,'⚑','#963c30');
  if(land&&land!=='lot'&&land!=='home'&&land!=='cleared')badge(x+25,y+9,s.staff[t.id]?'✓':'•',s.staff[t.id]?'#356149':'#716246');
 }
 const t=R.tiles[selected];path(t);g.lineWidth=4;g.strokeStyle='#ffe6a0';g.shadowColor='#6d471e';g.shadowBlur=4;g.stroke();g.shadowBlur=0;
 const [x,y]=warp(...center(t)),label=R.visible(s,selected)?t.name:'พื้นที่ยังไม่สำรวจ';g.font='bold 15px Tahoma,sans-serif';const w=g.measureText(label).width+20;
 g.fillStyle='#1c3533eb';g.beginPath();g.roundRect(x-w/2,y+17,w,23,7);g.fill();g.textAlign='center';g.fillStyle='#ffefd0';g.fillText(label,x,y+33)
}
function mapButtons(){
 const root=$('cells');root.replaceChildren();if(view!=='map')return;
 for(const t of Object.values(R.tiles)){const ps=polygon(t),xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1]),left=Math.min(...xs),top=Math.min(...ys),w=Math.max(...xs)-left,h=Math.max(...ys)-top;
  const p=document.createElement('button');p.className='cell';p.style.cssText='left:'+left/732*100+'%;top:'+top/452*100+'%;width:'+w/732*100+'%;height:'+h/452*100+'%;clip-path:polygon('+ps.map(([x,y])=>((x-left)/w*100)+'% '+((y-top)/h*100)+'%').join(',')+')';
  p.setAttribute('aria-label',R.visible(s,t.id)?t.name:'พื้นที่ยังไม่สำรวจ '+(t.q+3)+'-'+(t.r+3));p.setAttribute('aria-pressed',String(selected===t.id));p.onclick=()=>{selected=t.id;draw()};root.append(p)
 }
}
function notifyOp(op,id,b){const e=R.doIt(s,op,id,b);if(e){say(e);return false}save();return true}
function clickOp(op,id=selected,b){
 const before=s.won;if(!notifyOp(op,id,b))return;
 if(op==='loot'){draw();openExpedition();return}
 if(op==='endDay'){if(popup)closeModal();say('เริ่มวันที่ '+s.day)}
 if(op==='secure')say('เปิดสะพานเหนือสำเร็จ');else if(op==='build')say('สร้าง'+R.buildings[b].name+'แล้ว');else if(op==='claim')say('ขยายอาณาเขตแล้ว');else if(op==='scout')say('พบ'+R.tiles[id].name);
 draw();if(!before&&s.won)showWin()
}
function command(label,cost,fn,disabled='',alt=false){const b=document.createElement('button');b.className='cmd'+(alt?' alt':'');b.disabled=!!disabled;b.innerHTML='<span>'+label+'</span><small>'+(disabled||cost||'')+'</small>';b.onclick=fn;$('actions').append(b);return b}
function action(label,cost,op,id=selected,b){return command(label,cost,()=>clickOp(op,id,b),R.reason(s,op,id,b))}
function draw(){
 const t=R.tiles[selected],land=s.land[selected],known=R.visible(s,selected),g=R.income(s);syncView();
 $('day').textContent='วันที่ '+s.day;$('ap').innerHTML=[0,1,2].map(i=>'<i class="pip '+(i<s.ap?'':'empty')+'"></i>').join('')+'<span>'+s.ap+'/3</span>';
 $('status').innerHTML=Object.entries(R.resNames).map(([k,n])=>'<div class="res" aria-label="'+n+' '+s.res[k]+'"><span class="symbol">'+icons[k]+'</span><small>'+n+'</small><b>'+s.res[k]+'</b><em>'+(k==='food'?(g[k]-s.pop>=0?'+':'')+(g[k]-s.pop):'+'+g[k])+'/วัน</em></div>').join('')+'<div class="res" aria-label="ประชากร '+s.pop+'">'+icons.people+'<small>คน</small><b>'+s.pop+'/'+R.capacity(s)+'</b></div>';
 $('progress').firstElementChild.style.width=Math.min(100,(Math.min(5,Object.keys(s.land).length)+(s.campCleared?1:0))/6*100)+'%';$('objective').textContent=(s.won?'สำเร็จ · ':'')+'ครอง '+Object.keys(s.land).length+'/5 เขต · '+(s.campCleared?'เปิดสะพานแล้ว':'เปิดสะพานเหนือ');
 $('tip').textContent=!s.ap?'จบวันเพื่อรับผลผลิตและฟื้นคำสั่ง':(s.day%4===0&&!s.campCleared?'โจรจะบุกคืนนี้ · กำลังคุ้มกัน '+R.strength(s)+'/2':s.news[0]);
 $('placeTag').textContent=!known?'นอกแผนที่':land?'อาณาเขตของเรา':t.kind==='camp'?'ฝ่ายโจร':'นอกอาณาเขต';$('name').textContent=known?t.name:'พื้นที่ยังไม่สำรวจ';
 $('detail').textContent='';$('actions').replaceChildren();mapButtons();paint();
 if(!known){$('detail').textContent=R.linked(s,selected)?'ส่งหน่วยสำรวจไปเปิดพื้นที่ และดูว่าจะตั้งเมืองตรงไหนต่อ':'ขยายอาณาเขตเข้ามาใกล้เพื่อเปิดแผนที่ช่องนี้';action('ส่งจ่อยสำรวจ','1 คำสั่ง','scout');return}
 if(selected==='home'){
  $('detail').textContent='คนว่าง '+R.free(s)+' คน · กำลังคุ้มกัน '+R.strength(s)+' · '+(s.lin?'หลินอยู่ในชุมชน':'ผู้เดินทางผ่านบ้านก่อนเข้าเมือง');
  const available=Object.keys(R.tiles).filter(id=>R.visible(s,id)&&['market','yard'].includes(R.tiles[id].kind)&&(R.linked(s,id)||s.land[id]));
  const target=available.find(id=>s.searched[id]!==s.day)||'market';
  action('ส่งจ่อยค้นซาก'+R.tiles[target].name.replace(/^ซาก/,''),'1 คำสั่ง','loot',target);
  command('จัดคนในชุมชน','ประชากร '+s.pop+' คน',()=>city(),'',true);
  if(s.lin)action('รับคนเข้าชุมชน','เสบียง 2 · 1 คำสั่ง','recruit');
  return;
 }
 if(selected==='camp'){if(s.campCleared){$('detail').textContent='สะพานเปิดแล้ว ค่ายโจรหยุดออกปล้นเสบียง';return}
  $('detail').textContent='ค่ายส่งโจรออกปล้นทุก 4 วัน ยึดพื้นที่ให้ติดค่าย เตรียมกำลังคุ้มกัน 4 และเสบียงก่อนเปิดสะพาน ตอนนี้มีกำลัง '+R.strength(s);
  action('ส่งกองคุ้มกันเปิดสะพาน','เสบียง 2 · เหล็ก 1','secure');return}
 $('detail').textContent=des[t.kind]||'';
 if(!land){action('ขยายอาณาเขต','เสบียง 1 · 1 คำสั่ง','claim')}
 if(land==='lot'){for(const [b,def] of Object.entries(R.buildings)){if(def.kinds.includes(t.kind))action('สร้าง'+def.name,R.affordText(def.cost)+' · 1 คำสั่ง','build',selected,b)}}
 if(R.buildings[land]){const def=R.buildings[land];$('detail').textContent=def.name+' · '+(def.yield?'ผลิต '+R.affordText(def.yield)+' ต่อวันเมื่อมีคนทำงาน':land==='watch'?'เพิ่มกำลังคุ้มกัน 2 เมื่อมีคนประจำหอ':'เพิ่มที่พัก 2 ที่');
  if(land!=='cottage')action(s.staff[selected]?'ถอนคนประจำเขต':'มอบหมายคนประจำเขต',s.staff[selected]?'คืนคนว่าง 1':'ใช้คนว่าง 1','staff')}
 if(['market','yard'].includes(t.kind))action('ส่งจ่อยค้นซาก','1 คำสั่ง','loot')
}
function modal(title,body,mode){popup=mode;$('cover').hidden=false;$('modal').innerHTML=body;$('modal').querySelector('h2').id='modalTitle';$('cover').setAttribute('aria-label',title)}
function closeModal(){if(working)return;popup='';$('cover').hidden=true;cancelAnimationFrame(anim);draw()}
function button(label,fn,cl='primary',target='btns'){const b=document.createElement('button');b.textContent=label;b.className=cl;b.onclick=fn;$(target).append(b);return b}
function city(arrived=false){
 const lines=Object.entries(s.land).filter(([,b])=>R.buildings[b]);modal('บ้านจ่อย','<div class="excursion house"><canvas id="actor" class="sceneactor" width="172" height="200" style="left:43%;top:60%"></canvas>'+(s.lin?'<canvas id="lin" class="sceneactor" width="120" height="160" style="left:65%;top:62%"></canvas>':'')+'</div><div class="pad"><span class="kicker">ศูนย์กลางชุมชน</span><h2>'+(arrived?'หลินมาถึงบ้านจ่อย':'บ้านชานเมือง')+'</h2><p>'+(arrived?'หลินขอพักที่ชายคา เธอพร้อมช่วยงานในเมืองแล้ว':('คนว่าง '+R.free(s)+' จาก '+s.pop+' คน · คนว่างช่วยคุ้มกันคนละ 1 กำลัง'))+'</p><div id="worklist"></div><div id="btns" class="buttons"></div></div>','city');
 for(const [id,b] of lines){
  const row=document.createElement('div');row.className='ledger';row.textContent=R.tiles[id].name+' · '+R.buildings[b].name;
  if(b!=='cottage'){const ctl=document.createElement('button');ctl.className='light';ctl.textContent=s.staff[id]?'ถอนคน':'ส่งคนทำงาน';ctl.disabled=!!R.reason(s,'staff',id);ctl.onclick=()=>{if(notifyOp('staff',id))city()};row.append(ctl)}
  $('worklist').append(row)
 }
 if(!lines.length)$('worklist').textContent='ขยายเขตแล้วสร้างอาคาร เพื่อเปิดตำแหน่งงาน';
 fitModalScene();button(view==='home'?'กลับหน้าบ้าน':'กลับแผนที่',closeModal);runActors(false)
}
const spotInfo={tool:['ลิ้นชักเคาน์เตอร์',25,67,34,76],shelf:['ตู้เหล็ก',57,51,55,65],crate:['ลังไม้',85,65,75,74]};
function openExpedition(){
 if(!s.trip)return;const trip=s.trip;const found=Object.entries(trip.found);
 modal('สำรวจซากตึก','<div class="excursion" id="ruin"><canvas id="actor" class="sceneactor" width="172" height="200" style="left:50%;top:82%"></canvas></div><div class="pad"><span class="kicker">การสำรวจ · '+R.tiles[trip.id].name+'</span><h2>จ่อยเข้าค้นซากตึก</h2><p id="findtip">'+(found.length?'ค้นแล้ว '+found.length+'/3 จุด · เลือกสำรวจต่อหรือขนของกลับ':'แตะจุดในฉากให้จ่อยเดินไปค้น ของที่พบจะสุ่มทุกเที่ยว')+'</p><div id="found"></div><div class="buttons" id="btns"></div></div>','trip');
 for(const [b,[label,x,y,tx,ty]] of Object.entries(spotInfo)){const p=document.createElement('button');p.className='spot';p.textContent=(trip.found[b]?'✓ ':'⌕ ')+label;p.style.cssText='left:'+x+'%;top:'+y+'%';p.disabled=!!trip.found[b];p.onclick=async()=>{
  if(working)return;working=true;document.querySelectorAll('#ruin button,#btns button').forEach(c=>c.disabled=true);$('actor').style.left=tx+'%';$('actor').style.top=ty+'%';$('findtip').textContent='จ่อยกำลังค้น'+label+'…';await new Promise(r=>setTimeout(r,1060));if(notifyOp('search',trip.id,b)){working=false;openExpedition();$('actor').style.transition='none';$('actor').style.left=tx+'%';$('actor').style.top=ty+'%';say('พบ'+R.resNames[trip.found[b].k]+' '+trip.found[b].n)}else working=false
 };$('ruin').append(p)}
 const sum={};for(const [,v] of found)sum[v.k]=(sum[v.k]||0)+v.n;if(found.length)$('found').innerHTML='<div class="ledger">กระเป๋าจ่อย <strong>'+R.affordText(sum)+'</strong></div>';
 const b=button('ขนของกลับบ้าน',()=>{if(working)return;const first=!s.lin;if(!notifyOp('return',trip.id))return;selected='home';view='home';closeModal();if(first){startArrival();say('หลินมาถึงหน้ารั้ว · ชุมชนมีคนช่วยงานเพิ่ม 1 คน')}else say('เก็บของเข้าคลังเมืองแล้ว')});b.disabled=!found.length;fitModalScene();runActors(true)
}
function runActors(inTrip){cancelAnimationFrame(anim);let last=0;function frame(now){if(!['city','trip'].includes(popup))return;
 if(now-last>95){last=now;const c=$('actor');if(c&&joiImage.complete&&joiImage.naturalWidth){const g=c.getContext('2d'),col=working?Math.floor(now/110)%8:0;g.clearRect(0,0,172,200);g.drawImage(joiImage,col*172,(working?3:0)*200,172,200,0,0,172,200)}
 const l=$('lin');if(l&&linImage.complete&&linImage.naturalWidth){const g=l.getContext('2d');g.clearRect(0,0,120,160);g.drawImage(linImage,(Math.floor(now/180)%8)*120,0,120,160,0,0,120,160)}}anim=requestAnimationFrame(frame)}frame(performance.now())}
function turn(){const income=R.income(s);modal('จบวัน','<div class="pad"><span class="kicker">ก่อนค่ำ · วันที่ '+s.day+'</span><h2>สรุปก่อนจบวัน</h2>'+Object.entries(R.resNames).map(([k,n])=>'<div class="ledger"><span>'+icons[k]+' '+n+'</span><strong>'+s.res[k]+' + '+income[k]+(k==='food'?' − '+s.pop:'')+' → '+Math.max(0,s.res[k]+income[k]-(k==='food'?s.pop:0))+'</strong></div>').join('')+'<p>'+(s.day%4===0&&!s.campCleared?'โจรจะมาถึงคืนนี้ กำลังคุ้มกัน '+R.strength(s)+'/2 หากป้องกันไม่พอจะเสียไม้สูงสุด 2 ชิ้น':'คนในชุมชนกินเสบียงคนละ 1 ต่อวัน')+'</p><div id="btns" class="buttons"></div></div>','turn');button('จัดการต่อ',closeModal,'light');button('เริ่มวันถัดไป',()=>clickOp('endDay','home'))}
function help(){modal('วิธีเล่น','<div class="pad"><span class="kicker">คู่มือชุมชน</span><h2>จากบ้านหนึ่งหลังสู่เมือง</h2><p>แตะแปลงบนแผนที่เพื่อสั่งงาน ช่องที่มี ? อยู่ติดพรมแดนและส่งคนไปสำรวจได้</p><p>ยึดพื้นที่ติดเมืองแล้วสร้างไร่ โรงเลื่อย หรือลานแยกเหล็ก มอบหมายคนให้อาคารก่อนจบวันจึงจะได้ผลผลิต</p><p>หอเฝ้าระวังที่มีคนให้กำลังคุ้มกัน 2 ส่วนคนว่างให้คนละ 1 ขยายให้ถึงค่ายและมีกำลัง 4 เพื่อเปิดสะพานเหนือ</p><div class="buttons" id="btns"></div></div>','help');button('กลับแผนที่',closeModal)}
function log(){modal('บันทึกเมือง','<div class="pad"><span class="kicker">วันที่ '+s.day+'</span><h2>บันทึกเมือง</h2>'+s.news.map(n=>'<div class="ledger">'+n+'</div>').join('')+'<div id="btns" class="buttons"></div></div>','log');button('เริ่มเมืองใหม่',resetDialog,'light');button('กลับแผนที่',closeModal)}
function resetDialog(){modal('เริ่มเมืองใหม่','<div class="pad"><h2>เริ่มเมืองใหม่?</h2><p>แผนที่และคลังของเมืองนี้จะถูกล้าง</p><div class="buttons" id="btns"></div></div>','reset');button('เก็บเมืองเดิม',closeModal,'light');button('เริ่มใหม่',()=>{s=R.fresh();save();selected='home';view='home';closeModal()})}
function showWin(){modal('เปิดสะพานเหนือ','<div class="pad"><span class="kicker">ชัยชนะ · วันที่ '+s.day+'</span><h2>สะพานเหนือเป็นของชุมชนแล้ว</h2><p>จ่อยและหลินเชื่อมพื้นที่ '+Object.keys(s.land).length+' เขต คนเดินทางผ่านเข้าเมืองได้อย่างปลอดภัย คุณยังขยายเมืองต่อได้</p><div class="buttons" id="btns"></div></div>','win');button('ดูเมืองของเรา',closeModal)}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
let homeFrame=0,homeLast=0,walk=null,joiPos=[.475,.662],linEntry=0,restUntil=performance.now()+3300,patrol=0;
const stops=[[.445,.652],[.535,.62],[.577,.59],[.48,.65]];
function coverPlane(el){
 const parent=el.parentElement,w=parent.clientWidth,h=parent.clientHeight;if(!w||!h)return;
 const width=Math.max(w,h*.8);el.style.width=width+'px';el.style.height=width/.8+'px';
}
function fitModalScene(){const box=$('modal').querySelector('.excursion');if(!box)return;const plane=document.createElement('div');plane.className='scenePlane modalPlane';plane.style.backgroundImage='url(art/'+(box.classList.contains('house')?'homestead':'salvage')+'.webp)';while(box.firstChild)plane.append(box.firstChild);box.append(plane);coverPlane(plane)}
function fitScenes(){coverPlane($('homePlane'));const plane=$('modal').querySelector('.modalPlane');if(plane)coverPlane(plane)}
function startArrival(){linEntry=performance.now();syncView()}
function gotoPanel(v){view=v;selected='home';draw();if(v==='home')fitScenes()}
function syncView(){
 const home=view==='home';$('settlement').hidden=!home;$('region').hidden=home;
 $('homeTab').setAttribute('aria-pressed',String(home));$('mapTab').setAttribute('aria-pressed',String(!home));
 $('linWrap').hidden=!s.lin;$('housePin').style.cssText='left:40%;top:39%';$('gatePin').style.cssText='left:80%;top:38%';
 if(home){fitScenes();if(!homeFrame)homeFrame=requestAnimationFrame(tickHome)}
 else if(homeFrame){cancelAnimationFrame(homeFrame);homeFrame=0}
}
function moveJoi(target,now){const dx=target[0]-joiPos[0],dy=target[1]-joiPos[1];walk={start:[...joiPos],end:target,time:now,duration:Math.max(380,Math.hypot(dx,dy)*9000),row:Math.abs(dx)>Math.abs(dy)*.85?1:dy<0?2:0,mirror:dx>0};}
function tickHome(now){
 homeFrame=0;if(view!=='home'||document.hidden)return;
 if(now-homeLast>65&&!popup){homeLast=now;
  if(!walk&&!reducedMotion&&now>restUntil){moveJoi(stops[++patrol%stops.length],now)}
  let col=0,row=0,mirror=false;
  if(walk){const t=Math.min(1,(now-walk.time)/walk.duration);joiPos=walk.start.map((v,i)=>v+(walk.end[i]-v)*t);col=Math.floor(now/125)%8;row=walk.row;mirror=walk.mirror;if(t===1){walk=null;restUntil=now+4600}}
  drawUnit('joiWrap','homeJoi',joiImage,joiPos,col,row,mirror,false);
  if(s.lin){const t=linEntry?Math.min(1,(now-linEntry)/2200):1;const at=[.82-.13*t,.41+.20*t];drawUnit('linWrap','homeLin',linImage,at,Math.floor(now/(t<1?105:205))%8,t<1?1:0,t<1,true);if(t===1)linEntry=0}
 }
 homeFrame=requestAnimationFrame(tickHome)
}
function drawUnit(holder,id,img,point,col,row,flip,isLin){
 const el=$(holder);el.style.left=point[0]*100+'%';el.style.top=point[1]*100+'%';el.style.width=((isLin?15.3:17.4)*(.70+.53*point[1]))+'%';el.style.zIndex=point[1]>.6?'3':'2';
 if(!img.naturalWidth)return;const cv=$(id),ctx=cv.getContext('2d'),w=cv.width,h=cv.height;ctx.clearRect(0,0,w,h);ctx.save();if(flip){ctx.translate(w,0);ctx.scale(-1,1)}ctx.drawImage(img,col*w,row*h,w,h,0,0,w,h);ctx.restore()
}
$('settlement').addEventListener('click',e=>{if(e.target.closest('button'))return;const rect=$('homePlane').getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;
 if(y<.48||y>.87||x<.22||x>.77||(x<.40&&y>.69)||(x>.68&&y<.54))return;
 const mark=$('groundMark');mark.style.left=x*100+'%';mark.style.top=y*100+'%';mark.classList.remove('flash');void mark.offsetWidth;mark.classList.add('flash');moveJoi([x,y],performance.now())
});
$('homeTab').innerHTML=icons.home+'บ้านจ่อย';$('mapTab').innerHTML=icons.map+'แผนที่ 4X';$('housePin').innerHTML=icons.home+'จัดคน';$('gatePin').innerHTML=icons.gate+'เข้าเมือง';$('log').innerHTML=icons.log;$('next').innerHTML=icons.sun+' จบวัน';$('homeTab').onclick=()=>gotoPanel('home');$('mapTab').onclick=()=>gotoPanel('map');$('housePin').onclick=()=>city();$('gatePin').onclick=()=>{const id=Object.keys(R.tiles).find(id=>!R.reason(s,'loot',id));if(id){clickOp('loot',id)}else{gotoPanel('map');selected='market';draw();say(s.ap?'เลือกเขตซากตึกที่ยังค้นได้ หรือจบวัน':'จบวันเพื่อฟื้นคำสั่ง')}};
new ResizeObserver(fitScenes).observe($('settlement'));
window.addEventListener('resize',fitScenes);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&view==='home'&&!homeFrame)homeFrame=requestAnimationFrame(tickHome)});
$('next').onclick=turn;$('log').onclick=log;$('help').onclick=help;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&popup&&popup!=='trip')closeModal()});draw();if(s.trip)openExpedition();
