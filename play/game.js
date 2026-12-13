'use strict';
const R = Region;
const $ = id => document.getElementById(id);
const key = 'joi.region.4x.v2';
let city = R.fresh();
try {
  const previous = JSON.parse(localStorage.getItem(key));
  if (previous?.version === 2 && previous.land?.home === 'home') city = previous;
} catch {}
const tileList = Object.values(R.tiles);
const buildingNames = ['farm','sawmill','foundry','watch','cottage','home'];
const spotNames = {tool:'กองเครื่องมือ',shelf:'ตู้เหล็ก',crate:'ลังไม้'};
const spotOffsets = {tool:[-58,7],shelf:[53,-16],crate:[30,30]};
const sprites = {};
const view = {mode:city.trip?'trip':'idle',selected:city.trip?.id||'home',building:'farm',zoom:1,x:580,y:740};
let busy = false, messageTimer = 0;
function point(id) {
  const t = R.tiles[id];
  return [550+(t.q+t.r/2)*168,712+t.r*101];
}
function street(id,dx=0,dy=0) {
  const [x,y] = point(id);
  return [x+dx,y+27+dy];
}
function persist(){try{localStorage.setItem(key,JSON.stringify(city))}catch{}}
function notice(text){$('toast').textContent=text;$('toast').classList.add('on');clearTimeout(messageTimer);messageTimer=setTimeout(()=>$('toast').classList.remove('on'),2800)}
function perform(op,id,b) {
  const error=R.doIt(city,op,id,b);
  if(error){notice(error);return false}
  persist();return true;
}
async function loadAtlas(src,columns,rows,keys) {
  const img = new Image();img.src='art/'+src+'.webp';await img.decode();
  const w=img.naturalWidth/columns,h=img.naturalHeight/rows;
  keys.forEach((key,i)=>{
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    canvas.getContext('2d').drawImage(img,i%columns*w,Math.floor(i/columns)*h,w,h,0,0,w,h);
    sprites[key]=canvas.toDataURL();
  });
  render();
}
const atlases=[['townships',3,2,buildingNames],['landmarks',2,2,['ruin','scrapyard','camp','bridge']],['plots',2,2,['trees','furrows','crates','car']]];
function scale(){const board=$('board');return Math.max(board.clientWidth/1120,board.clientHeight/1400,Math.min(board.clientWidth/770,board.clientHeight/930,1.3))*view.zoom}
function clamp(n,lo,hi){return Math.max(lo,Math.min(hi,n))}
function camera(){
  const w=$('board').clientWidth,h=$('board').clientHeight,z=scale();
  view.x=clamp(view.x,w/(2*z),1120-w/(2*z));view.y=clamp(view.y,h/(2*z),1400-h/(2*z));
  $('plane').style.transform='translate('+(w/2-view.x*z)+'px,'+(h/2-view.y*z)+'px) scale('+z+')';
  $('zoomIn').disabled=view.zoom>=1.8;$('zoomOut').disabled=view.zoom<=1;
}
function focus(id){
  const [x,y]=point(id), sheet=$('sheet');
  if(!sheet.hidden&&$('board').clientWidth<600)view.zoom=Math.max(view.zoom,1.32);
  view.x=x;view.y=y+(sheet.hidden?0:(sheet.offsetHeight+70)*.46/scale());camera();
}
function zoom(delta){view.zoom=Math.round(clamp(view.zoom+delta,1,1.8)*100)/100;camera()}
function show(mode,id=view.selected){view.mode=mode;view.selected=id;render()}
function pick(id){
  if(busy||city.trip)return;
  if(view.mode==='build'){view.selected=id;render();return}
  show('tile',id);
}
function at(el,x,y){el.style.left=x+'px';el.style.top=y+'px'}
function mapButton(cls,label,fn){const b=document.createElement('button');b.className=cls;b.setAttribute('aria-label',label);b.onclick=fn;return b}
function piece(id,asset,width,{ghost=false,bad=false,decor=false,dx=0,dy=0}={}){
  if(!sprites[asset])return;
  const t=R.tiles[id],[px,py]=point(id),x=px+dx,y=py+dy;
  const el=decor||ghost?document.createElement('div'):mapButton('',R.visible(city,id)?t.name:'เขตนอกชุมชน',()=>pick(id));
  el.className='piece'+(decor?' terrainProp':'')+(ghost?' ghost':'')+(bad?' rejected':'');
  el.style.zIndex=Math.round(y);el.style.width=el.style.height=width+'px';at(el,x,y);
  const img=new Image();img.alt='';img.src=sprites[asset];img.draggable=false;el.append(img);$('pieces').append(el);
}
function pin(id,label,style,dx,dy,fn){
  const [x,y]=point(id),el=mapButton('pin '+style,label,fn);el.textContent=label;at(el,x+dx,y+dy);$('pins').append(el);
}
function plan(id,b){
  const draft=JSON.parse(JSON.stringify(city)),claim=!draft.land[id];
  let error=claim?R.doIt(draft,'claim',id):'';
  if(!error)error=R.doIt(draft,'build',id,b);
  return {draft,claim,error};
}
function possibleLand(id,b){return R.visible(city,id)&&R.buildings[b].kinds.includes(R.tiles[id].kind)&&(city.land[id]==='lot'||(!city.land[id]&&R.linked(city,id)))}
function chooseBlueprint(b) {
  view.building=b;
  const options=tileList.filter(t=>possibleLand(t.id,b));
  if(!options.some(t=>t.id===view.selected))view.selected=(options.find(t=>!plan(t.id,b).error)||options[0])?.id||'home';
  show('build');focus(view.selected);
}
function commitBuild(){
  const result=plan(view.selected,view.building);if(result.error){notice(result.error);return}
  city=result.draft;persist();show('tile');notice('สร้าง'+R.buildings[view.building].name+'แล้ว');
}
function scene(){
  for(const name of ['floors','pieces','pins'])$(name).replaceChildren();
  for(const t of tileList){
    const id=t.id,known=R.visible(city,id),owned=city.land[id],active=id===view.selected,building=view.mode==='build';
    const [x,y]=point(id),valid=building&&possibleLand(id,view.building);
    const b=mapButton('diamond',known?t.name:'เขตที่ยังไม่สำรวจ '+(t.q+3)+'-'+(t.r+3),()=>pick(id));
    at(b,x,y);if(owned)b.classList.add('owned');if(!known)b.classList.add('unseen');
    if(active&&view.mode!=='idle')b.classList.add('active');
    if(building&&valid&&!plan(id,view.building).error)b.classList.add('target');
    if(building&&active&&plan(id,view.building).error)b.classList.add('bad');
    $('floors').append(b);
    let asset=owned==='cleared'?'bridge':buildingNames.includes(owned)?owned:null;
    if(!asset&&owned!=='lot')asset=({home:'home',market:'ruin',yard:id==='garage'?'car':'scrapyard',camp:'camp',forest:'trees',field:'furrows'})[t.kind];
    if(!known&&asset==='scrapyard'&&id!=='factory')asset='crates';
    if(id==='south'&&!known)asset='car';
    if(building&&active)piece(id,view.building,174,{ghost:true,bad:!!plan(id,view.building).error});
    else if(asset)piece(id,asset,asset==='home'?189:asset==='trees'?125:asset==='furrows'?125:asset==='car'?104:154);
    if(view.mode==='trip'||busy)continue;
    if(building){
      if(valid&&!plan(id,view.building).error)pin(id,'วางที่นี่','good',0,32,()=>pick(id));
      continue;
    }
    if(id==='home')pin(id,'บ้านจ่อย','',0,35,()=>pick(id));
    else if(view.mode==='search'&&!R.reason(city,'loot',id))pin(id,'ค้นซาก','gold',0,20,()=>startTrip(id));
    else if(id==='market'&&view.mode==='idle')pin(id,'ค้นซาก','gold',0,15,()=>startTrip(id));
    else if(!known&&R.linked(city,id))pin(id,'?','scout',0,12,()=>pick(id));
    else if(id==='garden'&&!owned&&view.mode==='idle')pin(id,'แปลงผัก','good',0,24,()=>pick(id));
    else if(city.staff[id])pin(id,'✓','good',28,10,()=>pick(id));
  }
  if(city.trip&&!busy){
    const id=city.trip.id;
    for(const [spot,name] of Object.entries(spotNames)){
      if(city.trip.found[spot])continue;
      const [dx,dy]=spotOffsets[spot];pin(id,name,'gold',dx*1.35,dy*2.8-25,()=>collect(spot));
    }
  }
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function character(el,file,w,h,pos){
  const img=new Image();img.src='art/'+file+'.webp';
  return {el:$(el),img,w,h,pos,path:null,flip:false,frame:-1,row:-1};
}
const joi=character('joi','joi',172,200,street(city.trip?.id||'home',-37,12));
const lin=character('lin','lin',120,160,street('home',55,12));
function walk(unit,target,done){
  const start=unit.pos,dist=Math.hypot(target[0]-start[0],target[1]-start[1]);
  unit.path={start,end:target,at:performance.now(),ms:reduced?1:clamp(dist*6,330,1800),done};
  unit.flip=target[0]>start[0];unit.frame=-1;
}
function actor(unit,now){
  if(unit.el.hidden)return;
  const p=unit.path;let row=0,col=0,done;
  if(p){
    const t=Math.min(1,(now-p.at)/p.ms);unit.pos=p.start.map((v,i)=>v+(p.end[i]-v)*t);
    row=1;col=Math.floor(now/110)%8;
    if(t===1){unit.path=null;done=p.done}
  }else if(unit===joi&&busy&&city.trip){row=3;col=Math.floor(now/105)%8}
  else if(!reduced)col=Math.floor(now/240)%8;
  const [x,y]=unit.pos;at(unit.el,x,y);unit.el.style.zIndex=Math.round(y);
  if(unit.img.naturalWidth&&(col!==unit.frame||row!==unit.row)){
    const c=unit.el.firstElementChild,g=c.getContext('2d');g.clearRect(0,0,unit.w,unit.h);g.save();
    if(unit.flip){g.translate(unit.w,0);g.scale(-1,1)}
    g.drawImage(unit.img,col*unit.w,row*unit.h,unit.w,unit.h,0,0,unit.w,unit.h);g.restore();unit.frame=col;unit.row=row;
  }
  if(done)done();
}
let last=0;
function tick(now){if(now-last>=55){actor(joi,now);actor(lin,now);last=now}requestAnimationFrame(tick)}
function startTrip(id){
  if(busy||!perform('loot',id))return;
  busy=true;show('trip',id);focus(id);
  walk(joi,street(id,-35,5),()=>{busy=false;render()});
}
function collect(spot){
  if(busy||!city.trip||city.trip.found[spot])return;
  const id=city.trip.id,[dx,dy]=spotOffsets[spot];busy=true;render();
  walk(joi,street(id,dx,dy),()=>{
    setTimeout(()=>{if(perform('search',id,spot)){const f=city.trip.found[spot];notice('พบ'+R.resNames[f.k]+' +'+f.n)}busy=false;render()},reduced?0:380);
  });
}
function goHome(){
  if(busy||!city.trip||R.reason(city,'return',city.trip.id))return;
  const id=city.trip.id,first=!city.lin;busy=true;render();focus('home');
  walk(joi,street('home',-37,12),()=>{
    if(perform('return',id)){if(first){lin.pos=street('market',68,18);walk(lin,street('home',55,12));notice('หลินมาถึงบ้าน · คนในชุมชน +1')}else notice('เก็บของเข้าคลังแล้ว')}
    busy=false;show('idle','home');
  });
}
function command(text,fn,why='',alt=false){
  const b=document.createElement('button');b.className='action'+(alt?' alt':'');b.textContent=text;b.disabled=!!why;if(why){b.title=why;b.setAttribute('aria-label',text+' · '+why)}b.onclick=fn;$('actions').append(b);return b;
}
function order(op,id,label,after){
  const why=R.reason(city,op,id);
  command(label+(why?' · '+why:''),()=>{if(perform(op,id)){if(after)after();render()}},why);
}
function heading(section,title,desc=''){
  $('section').textContent=section;$('title').textContent=title;$('desc').textContent=desc;
}
function buildPanel(){
  const id=view.selected,b=view.building,def=R.buildings[b],p=plan(id,b);
  const costs={...def.cost};if(p.claim)costs.food=1;
  heading('ก่อสร้าง',def.name,'เลือกอาคารแล้วแตะแปลงสีเขียวบนแผนที่');
  for(const [type,data] of Object.entries(R.buildings)){
    const c=document.createElement('button');c.className='card'+(type===b?' active':'');c.setAttribute('aria-pressed',String(type===b));c.setAttribute('aria-label',data.name);
    if(sprites[type]){const img=new Image();img.src=sprites[type];img.alt='';c.append(img)}
    c.append(data.name);const sm=document.createElement('small');sm.textContent=R.affordText(data.cost);c.append(sm);
    c.onclick=()=>chooseBlueprint(type);$('cards').append(c);
  }
  $('desc').textContent=p.error?'เลือกแปลงสีเขียว · '+p.error:R.tiles[id].name+' · '+R.affordText(costs)+' · '+(p.claim?'2 คำสั่ง รวมขยายเขต':'1 คำสั่ง');
  command('ยืนยันวาง'+def.name,commitBuild,p.error);
}
function tilePanel(){
  const id=view.selected,t=R.tiles[id],owned=city.land[id];
  if(!R.visible(city,id)){
    heading('สำรวจอาณาเขต','เขตที่ยังไม่สำรวจ',R.linked(city,id)?'อยู่ติดเขตของชุมชน ส่งจ่อยมาเปิดพื้นที่ได้':'ขยายเขตชุมชนให้ถึงพื้นที่ข้างเคียงก่อน');
    order('scout',id,'สำรวจ · 1 คำสั่ง',()=>{walk(joi,street(id,-35));notice('พบ'+t.name)});return;
  }
  heading(owned?'เขตชุมชน':'ชายแดนชุมชน',t.name);
  if(id==='home'){community();return}
  if(id==='camp'){if(city.campCleared){$('desc').textContent='เปิดเส้นทางสะพานเหนือแล้ว';return}
    $('desc').textContent='กำลังคุ้มกัน '+R.strength(city)+'/4 · เสบียง 2 และเหล็ก 1';order('secure',id,'เปิดทางผ่านค่าย',()=>notice(city.won?'ชุมชนเปิดสะพานเหนือสำเร็จ':'เส้นทางสะพานเปิดแล้ว'));return}
  if(R.buildings[owned]){
    const def=R.buildings[owned];$('desc').textContent=def.name+' · '+(def.yield?R.affordText(def.yield)+' ต่อวันเมื่อมีคนทำงาน':owned==='watch'?'คุ้มกัน +2 เมื่อมีคนประจำหอ':'เพิ่มที่พัก 2 ที่');
    if(owned!=='cottage')order('staff',id,city.staff[id]?'ถอนคนทำงาน':'ส่งคนทำงาน');
  }else{
    const best=Object.keys(R.buildings).find(b=>R.buildings[b].kinds.includes(t.kind));
    if(best)command('เลือกอาคาร',()=>chooseBlueprint(best));
    if(!owned)order('claim',id,'ขยายเขต · เสบียง 1');
  }
  if(['yard','market'].includes(t.kind)){const why=R.reason(city,'loot',id);command(why||'ค้นซาก · 1 คำสั่ง',()=>startTrip(id),why)}
}
function community(){
  heading('ชุมชน',R.tiles.home.name,'คนว่าง '+R.free(city)+' คน · ที่พัก '+city.pop+'/'+R.capacity(city)+' · กำลังคุ้มกัน '+R.strength(city));
  for(const [id,b] of Object.entries(city.land)){
    if(!R.buildings[b]||b==='cottage')continue;
    order('staff',id,(city.staff[id]?'ถอนคน · ':'ส่งคน · ')+R.buildings[b].name);
  }
  if(city.lin)order('recruit','home','รับผู้เดินทาง · เสบียง 2');
  if(!Object.values(city.land).some(b=>R.buildings[b]))command('สร้างอาคารแห่งแรก',()=>chooseBlueprint('farm'));
}
function searchPanel(){
  heading('สำรวจ','ส่งจ่อยค้นซาก','แตะซากตึกบนแผนที่เพื่อส่งจ่อยไปเก็บของ');
  const ids=tileList.filter(t=>!R.reason(city,'loot',t.id));
  for(const t of ids)command(t.name,()=>startTrip(t.id));
  if(!ids.length)$('desc').textContent=city.ap?'วันนี้ค้นจุดใกล้บ้านครบแล้ว ขยายเขตเพื่อเข้าถึงซากแห่งใหม่':'จบวันเพื่อฟื้นคำสั่ง';
}
function tripPanel(){
  if(!city.trip)return;
  const {id,found}=city.trip,entries=Object.values(found),sum={};for(const v of entries)sum[v.k]=(sum[v.k]||0)+v.n;
  heading('จ่อยออกค้นซาก',R.tiles[id].name,busy?'จ่อยกำลังเดินทางหรือเก็บของ…':entries.length?'ในกระเป๋า · '+R.affordText(sum):'แตะจุดค้นบนแผนที่ ของที่พบจะสุ่มทุกเที่ยว');
  command('ขนของกลับบ้าน',goHome,busy||!entries.length?'ค้นอย่างน้อยหนึ่งจุดก่อน':'');
}
function logPanel(){
  heading('เป้าหมายชุมชน','เปิดเส้นทางสะพานเหนือ','ครอง '+Object.keys(city.land).length+'/5 เขต · '+(city.campCleared?'เปิดสะพานแล้ว':'ขยายถึงค่ายโจรและใช้กำลังคุ้มกัน 4'));
  for(const note of city.news.slice(0,3)){const entry=document.createElement('p');entry.className='record';entry.textContent=note;$('cards').append(entry)}
}
function paintRoads(){
  const g=$('roads').getContext('2d');
  function road(points,width){
    g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
    g.lineJoin='round';g.lineCap='round';
    for(const [w,color] of [[width+5,'#8e784b77'],[width,'#cbaf78'],[width*.68,'#d9bc84']]){
      g.strokeStyle=color;g.lineWidth=w;g.stroke();
    }
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1],[ex,ey]=points[i],n=Math.floor(Math.hypot(ex-x,ey-y)/8);
      for(let j=1;j<n;j++){
        const f=j/n,noise=Math.sin(j*389.73+i*1.4)*.45;
        g.fillStyle=j%3?'#9a80544a':'#eee2b58a';g.beginPath();
        g.ellipse(x+(ex-x)*f+noise*width*.55,y+(ey-y)*f+noise*width*.78,1.9,1.0,0,0,Math.PI*2);g.fill();
      }
    }
  }
  road([[27,402],[139,446],[300,541],[466,642],[550,743],[634,844],[717,946],[849,1015],[1060,1139]],20);
  road([[298,951],[465,844],[550,743],[633,642],[800,541],[968,441],[1083,392]],14);
  road([[465,844],[543,897],[634,844],[712,894],[800,844]],10);
}
function render(){
  $('day').textContent='วันที่ '+city.day+' · '+city.ap+' คำสั่ง';
  $('stock').replaceChildren();
  for(const [k,n] of Object.entries({...R.resNames,people:'ประชากร'})){
    const v=k==='people'?city.pop:city.res[k],el=document.createElement('span');el.className='res';el.innerHTML=icons[k];el.append(String(v));el.setAttribute('aria-label',n+' '+v);el.title=n+' '+v;$('stock').append(el);
  }
  $('lin').hidden=!city.lin;
  $('sheet').hidden=view.mode==='idle';$('close').hidden=!!city.trip;$('actions').replaceChildren();$('cards').replaceChildren();
  $('cards').className=view.mode==='log'?'records':'';
  for(const name of ['build','search','town','next']){$(name).disabled=!!city.trip||busy;$(name).classList.toggle('on',view.mode===name||(name==='search'&&view.mode==='trip'))}
  ({build:buildPanel,tile:tilePanel,town:community,trip:tripPanel,search:searchPanel,log:logPanel})[view.mode]?.();
  scene();
}
$('build').onclick=()=>chooseBlueprint(view.building);
$('town').onclick=()=>{show('town','home');focus('home')};
$('search').onclick=()=>{show('search','market');focus('market')};
$('more').onclick=()=>{if(!city.trip)show(view.mode==='log'?'idle':'log')};$('more').innerHTML=icons.log;
$('next').onclick=()=>{if(perform('endDay','home')){show('idle','home');notice(city.news[0])}};
$('search').querySelector('.toolIcon').innerHTML=icons.compass;$('town').querySelector('.toolIcon').innerHTML=icons.people;$('next').querySelector('.toolIcon').innerHTML=icons.sun;
$('close').onclick=()=>{if(!city.trip)show('idle')};
$('zoomIn').onclick=()=>zoom(.2);$('zoomOut').onclick=()=>zoom(-.2);
$('center').onclick=()=>focus(city.trip?.id||'home');
const board=$('board');let drag=null,ignoreClick=false;
board.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx:view.x,cy:view.y,moved:false};ignoreClick=false});
board.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<7)return;
  if(!drag.moved){drag.moved=true;board.setPointerCapture(e.pointerId)}
  view.x=drag.cx-dx/scale();view.y=drag.cy-dy/scale();camera();
});
function drop(){if(drag?.moved)ignoreClick=true;drag=null}
board.addEventListener('pointerup',drop);board.addEventListener('pointercancel',drop);
board.addEventListener('click',e=>{if(ignoreClick){e.stopImmediatePropagation();ignoreClick=false}},true);
board.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY<0?.1:-.1)},{passive:false});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!city.trip)show('idle')});
new ResizeObserver(camera).observe(board);
paintRoads();render();camera();requestAnimationFrame(tick);
for(const a of atlases)loadAtlas(...a).catch(()=>notice('โหลดภาพสถานที่ไม่สำเร็จ กรุณาเปิดเกมอีกครั้ง'));
