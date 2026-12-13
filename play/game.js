'use strict';
const R=Region, $=id=>document.getElementById(id), key='joi.region.4x.v2', icons={food:'🌾',wood:'🪵',metal:'⚙',people:'♟'};
let s=R.fresh();try{const v=JSON.parse(localStorage.getItem(key));if(v?.version===2&&v.land?.home==='home')s=v}catch{}
let selected='home',popup='',working=false,timer,anim=0;const save=()=>{try{localStorage.setItem(key,JSON.stringify(s))}catch{}};
const artOrder=['home','market','field','forest','yard','camp','farm','sawmill','foundry','watch','cottage','fog','cleared','depot'];
const tileSheet=new Image();tileSheet.src='art/districts.webp';tileSheet.onload=paint;
const joiImage=new Image();joiImage.src='art/joi.webp';const linImage=new Image();linImage.src='art/lin.webp';
const kindNames={field:'พื้นที่เพาะปลูก',forest:'แหล่งไม้',market:'ย่านการค้าร้าง',yard:'แหล่งเศษเหล็ก',camp:'ฐานศัตรู',home:'ศูนย์กลางชุมชน'};
const des={field:'ที่ดินเหมาะกับการปลูกอาหารเลี้ยงคนในชุมชน',forest:'ตั้งโรงเลื่อยที่นี่เพื่อผลิตไม้ทุกวัน',yard:'ค้นซากได้ทุกวัน หรือตั้งลานแยกเหล็กเพื่อผลิตระยะยาว',market:'ส่งจ่อยเข้าไปเลือกจุดค้นของในซากตึก หรือขยายเขตมาตั้งลานแยกเหล็ก'};
function say(v){$('toast').textContent=v;$('toast').classList.add('on');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.remove('on'),2200)}
function center(t){return [366+(t.q+t.r/2)*132,224+t.r*69]}
function paint(){
 const canvas=$('terrain');if(!canvas)return;const g=canvas.getContext('2d');g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,732,452);
 const hex=(x,y)=>{g.beginPath();[[0,-47],[66,-23],[66,21],[0,46],[-66,21],[-66,-23]].forEach(([dx,dy],i)=>i?g.lineTo(x+dx,y+dy):g.moveTo(x+dx,y+dy));g.closePath()};
 // Fine survey grid continues into the margins of the map.
 g.strokeStyle='#b1c3a914';g.lineWidth=1;for(let i=-400;i<1300;i+=47){g.beginPath();g.moveTo(i,0);g.lineTo(i-600,452);g.stroke();g.beginPath();g.moveTo(i,0);g.lineTo(i+600,452);g.stroke()}
 for(const t of Object.values(R.tiles)){
  const [x,y]=center(t),seen=R.visible(s,t.id),land=s.land[t.id];
  const k=!seen?'fog':land&&land!=='lot'?land:t.kind;const i=artOrder.indexOf(k);
  if(tileSheet.complete&&tileSheet.naturalWidth)g.drawImage(tileSheet,i%7*150,Math.floor(i/7)*153,150,153,x-75,y-94,150,153);
  if(land){hex(x,y);g.strokeStyle='#99e4ab';g.lineWidth=2.5;g.stroke()}
  if(!seen&&R.linked(s,t.id)){
   g.fillStyle='#eed49a';g.font='bold 23px Tahoma,sans-serif';g.textAlign='center';g.fillText('?',x,y+6)
  }else if(!seen){g.fillStyle='#9daf9d';g.font='16px sans-serif';g.textAlign='center';g.fillText('·',x,y+3)}
  if(land&&land!=='lot'&&land!=='home'&&land!=='cleared'){g.fillStyle=s.staff[t.id]?'#265f44':'#755f35';g.beginPath();g.arc(x+32,y+15,8,0,Math.PI*2);g.fill();g.fillStyle='#fff4cc';g.font='bold 12px sans-serif';g.textAlign='center';g.fillText(s.staff[t.id]?'✓':'•',x+32,y+19)}
 }
 const sel=R.tiles[selected],[x,y]=center(sel);hex(x,y);g.strokeStyle='#ffe5a0';g.lineWidth=4;g.stroke();g.setLineDash([3,6]);g.strokeStyle='#7e602d';g.lineWidth=1;g.stroke();g.setLineDash([]);
}
function mapButtons(){
 const root=$('cells');root.replaceChildren();for(const t of Object.values(R.tiles)){
 const p=document.createElement('button'),[x,y]=center(t),known=R.visible(s,t.id);p.className='cell';p.style.cssText='left:'+((x-66)/732*100)+'%;top:'+((y-47)/452*100)+'%;width:'+(132/732*100)+'%;height:'+(93/452*100)+'%';
 p.setAttribute('aria-label',known?t.name:'พื้นที่ยังไม่สำรวจ '+(t.q+3)+'-'+(t.r+3));p.setAttribute('aria-pressed',String(selected===t.id));p.onclick=()=>{selected=t.id;draw()};root.append(p)}
}
function notifyOp(op,id,b){const e=R.doIt(s,op,id,b);if(e){say(e);return false}save();return true}
function clickOp(op,id=selected,b){
 const before=s.won;if(!notifyOp(op,id,b))return;
 if(op==='loot'){openExpedition();return}
 if(op==='endDay'){if(popup)closeModal();say('เริ่มวันที่ '+s.day)}
 if(op==='secure')say('เปิดสะพานเหนือสำเร็จ');else if(op==='build')say('สร้าง'+R.buildings[b].name+'แล้ว');else if(op==='claim')say('ขยายอาณาเขตแล้ว');else if(op==='scout')say('พบ'+R.tiles[id].name);
 draw();if(!before&&s.won)showWin()
}
function command(label,cost,fn,disabled='',alt=false){const b=document.createElement('button');b.className='cmd'+(alt?' alt':'');b.disabled=!!disabled;b.innerHTML='<span>'+label+'</span><small>'+(disabled||cost||'')+'</small>';b.onclick=fn;$('actions').append(b);return b}
function action(label,cost,op,id=selected,b){return command(label,cost,()=>clickOp(op,id,b),R.reason(s,op,id,b))}
function draw(){
 const t=R.tiles[selected],land=s.land[selected],known=R.visible(s,selected),g=R.income(s);
 $('day').textContent='☀ วันที่ '+s.day;$('ap').textContent='●'.repeat(s.ap)+'○'.repeat(3-s.ap)+'  '+s.ap+'/3';
 $('status').innerHTML=Object.entries(R.resNames).map(([k,n])=>'<div class="res"><span class="symbol">'+icons[k]+'</span><small>'+n+'</small><b>'+s.res[k]+'</b><em>'+(k==='food'?(g[k]-s.pop>=0?'+':'')+(g[k]-s.pop):'+'+g[k])+'/วัน</em></div>').join('')+'<div class="res"><span>♟</span><small>คน</small><b>'+s.pop+'/'+R.capacity(s)+'</b></div>';
 $('objective').textContent=(s.won?'สำเร็จ · ':'')+'ครอง '+Object.keys(s.land).length+'/5 เขต · '+(s.campCleared?'เปิดสะพานแล้ว':'เปิดสะพานเหนือ');
 $('tip').textContent=!s.ap?'จบวันเพื่อรับผลผลิตและฟื้นคำสั่ง':(s.day%4===0&&!s.campCleared?'โจรจะบุกคืนนี้ · กำลังคุ้มกัน '+R.strength(s)+'/2':s.news[0]);
 $('placeTag').textContent=!known?'นอกแผนที่':land?'อาณาเขตของเรา':t.kind==='camp'?'ฝ่ายโจร':'นอกอาณาเขต';$('name').textContent=known?t.name:'พื้นที่ยังไม่สำรวจ';
 $('detail').textContent='';$('actions').replaceChildren();mapButtons();paint();
 if(!known){$('detail').textContent=R.linked(s,selected)?'ส่งหน่วยสำรวจไปเปิดพื้นที่ และดูว่าจะตั้งเมืองตรงไหนต่อ':'ขยายอาณาเขตเข้ามาใกล้เพื่อเปิดแผนที่ช่องนี้';action('ส่งจ่อยสำรวจ','1 คำสั่ง','scout');return}
 if(selected==='home'){
  $('detail').textContent='คนว่าง '+R.free(s)+' คน · กำลังคุ้มกัน '+R.strength(s)+' · '+(s.lin?'หลินอยู่ในชุมชน':'ผู้เดินทางผ่านบ้านก่อนเข้าเมือง');
  if(!s.lin)action('ส่งจ่อยค้นซากย่านการค้า','1 คำสั่ง','loot','market');
  command('ดูบ้านและจัดคน','ชุมชน '+s.pop+' คน',city,'',true);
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
 button('กลับแผนที่',closeModal);runActors(false)
}
const spotInfo={tool:['ลิ้นชักเคาน์เตอร์',27,50,32,64],shelf:['ตู้เหล็ก',55,43,54,58],crate:['ลังไม้',82,62,76,70]};
function openExpedition(){
 if(!s.trip)return;const trip=s.trip;const found=Object.entries(trip.found);
 modal('สำรวจซากตึก','<div class="excursion" id="ruin"><canvas id="actor" class="sceneactor" width="172" height="200" style="left:50%;top:82%"></canvas></div><div class="pad"><span class="kicker">การสำรวจ · '+R.tiles[trip.id].name+'</span><h2>จ่อยเข้าค้นซากตึก</h2><p id="findtip">'+(found.length?'ค้นแล้ว '+found.length+'/3 จุด · เลือกสำรวจต่อหรือขนของกลับ':'แตะจุดในฉากให้จ่อยเดินไปค้น ของที่พบจะสุ่มทุกเที่ยว')+'</p><div id="found"></div><div class="buttons" id="btns"></div></div>','trip');
 for(const [b,[label,x,y,tx,ty]] of Object.entries(spotInfo)){const p=document.createElement('button');p.className='spot';p.textContent=(trip.found[b]?'✓ ':'⌕ ')+label;p.style.cssText='left:'+x+'%;top:'+y+'%';p.disabled=!!trip.found[b];p.onclick=async()=>{
  if(working)return;working=true;document.querySelectorAll('#ruin button,#btns button').forEach(c=>c.disabled=true);$('actor').style.left=tx+'%';$('actor').style.top=ty+'%';$('findtip').textContent='จ่อยกำลังค้น'+label+'…';await new Promise(r=>setTimeout(r,1060));if(notifyOp('search',trip.id,b)){working=false;openExpedition();$('actor').style.transition='none';$('actor').style.left=tx+'%';$('actor').style.top=ty+'%';say('พบ'+R.resNames[trip.found[b].k]+' '+trip.found[b].n)}else working=false
 };$('ruin').append(p)}
 const sum={};for(const [,v] of found)sum[v.k]=(sum[v.k]||0)+v.n;if(found.length)$('found').innerHTML='<div class="ledger">กระเป๋าจ่อย <strong>'+R.affordText(sum)+'</strong></div>';
 const b=button('ขนของกลับบ้าน',()=>{if(working)return;const first=!s.lin;if(!notifyOp('return',trip.id))return;selected='home';draw();if(first)city(true);else{closeModal();say('เก็บของเข้าคลังเมืองแล้ว')}});b.disabled=!found.length;runActors(true)
}
function runActors(inTrip){cancelAnimationFrame(anim);let last=0;function frame(now){if(!['city','trip'].includes(popup))return;
 if(now-last>95){last=now;const c=$('actor');if(c&&joiImage.complete&&joiImage.naturalWidth){const g=c.getContext('2d'),col=working?Math.floor(now/110)%8:0;g.clearRect(0,0,172,200);g.drawImage(joiImage,col*172,(working?3:0)*200,172,200,0,0,172,200)}
 const l=$('lin');if(l&&linImage.complete&&linImage.naturalWidth){const g=l.getContext('2d');g.clearRect(0,0,120,160);g.drawImage(linImage,(Math.floor(now/180)%8)*120,0,120,160,0,0,120,160)}}anim=requestAnimationFrame(frame)}frame(performance.now())}
function turn(){const income=R.income(s);modal('จบวัน','<div class="pad"><span class="kicker">ก่อนค่ำ · วันที่ '+s.day+'</span><h2>สรุปก่อนจบวัน</h2>'+Object.entries(R.resNames).map(([k,n])=>'<div class="ledger"><span>'+icons[k]+' '+n+'</span><strong>'+s.res[k]+' + '+income[k]+(k==='food'?' − '+s.pop:'')+' → '+Math.max(0,s.res[k]+income[k]-(k==='food'?s.pop:0))+'</strong></div>').join('')+'<p>'+(s.day%4===0&&!s.campCleared?'โจรจะมาถึงคืนนี้ กำลังคุ้มกัน '+R.strength(s)+'/2 หากป้องกันไม่พอจะเสียไม้สูงสุด 2 ชิ้น':'คนในชุมชนกินเสบียงคนละ 1 ต่อวัน')+'</p><div id="btns" class="buttons"></div></div>','turn');button('จัดการต่อ',closeModal,'light');button('เริ่มวันถัดไป',()=>clickOp('endDay','home'))}
function help(){modal('วิธีเล่น','<div class="pad"><span class="kicker">คู่มือชุมชน</span><h2>จากบ้านหนึ่งหลังสู่เมือง</h2><p>แตะแปลงบนแผนที่เพื่อสั่งงาน ช่องที่มี ? อยู่ติดพรมแดนและส่งคนไปสำรวจได้</p><p>ยึดพื้นที่ติดเมืองแล้วสร้างไร่ โรงเลื่อย หรือลานแยกเหล็ก มอบหมายคนให้อาคารก่อนจบวันจึงจะได้ผลผลิต</p><p>หอเฝ้าระวังที่มีคนให้กำลังคุ้มกัน 2 ส่วนคนว่างให้คนละ 1 ขยายให้ถึงค่ายและมีกำลัง 4 เพื่อเปิดสะพานเหนือ</p><div class="buttons" id="btns"></div></div>','help');button('กลับแผนที่',closeModal)}
function log(){modal('บันทึกเมือง','<div class="pad"><span class="kicker">วันที่ '+s.day+'</span><h2>บันทึกเมือง</h2>'+s.news.map(n=>'<div class="ledger">'+n+'</div>').join('')+'<div id="btns" class="buttons"></div></div>','log');button('เริ่มเมืองใหม่',resetDialog,'light');button('กลับแผนที่',closeModal)}
function resetDialog(){modal('เริ่มเมืองใหม่','<div class="pad"><h2>เริ่มเมืองใหม่?</h2><p>แผนที่และคลังของเมืองนี้จะถูกล้าง</p><div class="buttons" id="btns"></div></div>','reset');button('เก็บเมืองเดิม',closeModal,'light');button('เริ่มใหม่',()=>{s=R.fresh();save();selected='home';closeModal()})}
function showWin(){modal('เปิดสะพานเหนือ','<div class="pad"><span class="kicker">ชัยชนะ · วันที่ '+s.day+'</span><h2>สะพานเหนือเป็นของชุมชนแล้ว</h2><p>จ่อยและหลินเชื่อมพื้นที่ '+Object.keys(s.land).length+' เขต คนเดินทางผ่านเข้าเมืองได้อย่างปลอดภัย คุณยังขยายเมืองต่อได้</p><div class="buttons" id="btns"></div></div>','win');button('ดูเมืองของเรา',closeModal)}
$('next').onclick=turn;$('log').onclick=log;$('help').onclick=help;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&popup&&popup!=='trip')closeModal()});draw();if(s.trip)openExpedition();
