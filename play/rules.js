'use strict';
const Region=(()=>{
const rows=[
 ['reservoir',0,-2,'yard','อู่ริมคลอง'],['camp',1,-2,'camp','ค่ายโจรสะพานเหนือ'],['north',2,-2,'forest','ป่าริมทาง'],
 ['grove',-1,-1,'forest','ดงไผ่'],['junction',0,-1,'market','สี่แยกตลาด'],['factory',1,-1,'yard','โรงกลึงเก่า'],['orchard',2,-1,'field','สวนริมคลอง'],
 ['warehouse',-2,0,'yard','ลานโกดัง'],['fields',-1,0,'field','นาร้าง'],['market',0,0,'market','ซากย่านการค้า'],['slope',1,0,'forest','เนินไม้สัก'],['garage',2,0,'yard','อู่รถเมืองเก่า'],
 ['west',-2,1,'forest','ชายป่าตะวันตก'],['woodlot',-1,1,'forest','สวนไม้ท้ายบ้าน'],['home',0,1,'home','บ้านจ่อย'],['garden',1,1,'field','แปลงผักชานเมือง'],
 ['marsh',-2,2,'field','ทุ่งคันนา'],['scrap',-1,2,'yard','ลานเศษเหล็ก'],['south',0,2,'market','ปากซอยใต้']
];
const tiles=Object.fromEntries(rows.map(([id,q,r,kind,name])=>[id,{id,q,r,kind,name}]));
const resNames={food:'เสบียง',wood:'ไม้',metal:'เหล็ก'};
const buildings={
 farm:{name:'ไร่เสบียง',cost:{wood:2},yield:{food:5},kinds:['field']},
 sawmill:{name:'โรงเลื่อย',cost:{wood:1,metal:1},yield:{wood:3},kinds:['forest']},
 foundry:{name:'ลานแยกเหล็ก',cost:{wood:2},yield:{metal:2},kinds:['yard','market']},
 watch:{name:'หอเฝ้าระวัง',cost:{wood:3,metal:1},kinds:['field','forest','yard','market']},
 cottage:{name:'เรือนพัก',cost:{wood:3},kinds:['field','forest','yard','market']}
};
const adj=(a,b)=>{const A=tiles[a],B=tiles[b];return !!(A&&B&&Math.max(Math.abs(A.q-B.q),Math.abs(A.r-B.r),Math.abs(A.q+A.r-B.q-B.r))===1)};
const linked=(s,id)=>Object.keys(s.land).some(i=>adj(i,id));
const visible=(s,id)=>s.seen.includes(id);
const canPay=(s,c)=>Object.entries(c).every(([k,v])=>s.res[k]>=v);
const affordText=c=>Object.entries(c).map(([k,v])=>resNames[k]+' '+v).join(' · ');
function fresh(){return {version:2,day:1,ap:3,res:{food:5,wood:3,metal:1},pop:1,lin:false,land:{home:'home'},staff:{},seen:['home','market','garden','woodlot','scrap'],searched:{},trip:null,campCleared:false,won:false,news:['จ่อยตั้งบ้านตรงถนนเข้าเมือง สำรวจซากย่านการค้าเพื่อหาวัสดุเที่ยวแรก']}}
const add=(s,m,mult=1)=>{for(const [k,v] of Object.entries(m))s.res[k]+=mult*v};
const free=s=>s.pop-Object.values(s.staff).filter(Boolean).length;
const capacity=s=>2+Object.values(s.land).filter(x=>x==='cottage').length*2;
const strength=s=>free(s)+2*Object.entries(s.land).filter(([id,b])=>b==='watch'&&s.staff[id]).length;
function income(s){const g={food:1,wood:0,metal:0};for(const [id,b] of Object.entries(s.land))if(s.staff[id]&&buildings[b]?.yield)for(const [k,v] of Object.entries(buildings[b].yield))g[k]+=v;return g}
function note(s,v){s.news=[v,...s.news].slice(0,12)}
function victory(s){if(!s.won&&s.campCleared&&Object.keys(s.land).length>=5){s.won=true;note(s,'ชัยชนะ! ชุมชนเชื่อมพื้นที่ครบ 5 เขตและเปิดสะพานเหนือได้แล้ว')}}
function reason(s,op,id,b){
 const t=tiles[id];
 if(s.trip&&!['search','return'].includes(op))return 'จ่อยยังอยู่ในซากตึก';
 if(op==='endDay')return '';
 if(!t)return 'ไม่มีเขตนี้';
 if(op==='staff'){if(!buildings[s.land[id]]||s.land[id]==='cottage')return 'อาคารนี้ไม่มีตำแหน่งงาน';if(!s.staff[id]&&free(s)<=0)return 'คนทำงานเต็มแล้ว ถอนคนจากเขตอื่นก่อน';return ''}
 if(op==='search')return !s.trip||s.trip.id!==id||!['tool','shelf','crate'].includes(b)||s.trip.found[b]?'จุดนี้ค้นแล้ว':'';
 if(op==='return')return !s.trip||s.trip.id!==id||!Object.keys(s.trip.found).length?'ค้นอย่างน้อยหนึ่งจุดก่อนกลับ':'';
 if(!s.ap)return 'ใช้คำสั่งครบแล้ว กดจบวัน';
 if(op==='scout'){if(visible(s,id))return 'เปิดแผนที่แล้ว';if(!linked(s,id))return 'ต้องอยู่ติดอาณาเขตของเรา'}
 if(op==='claim'){if(!visible(s,id)||!linked(s,id)||s.land[id])return 'ต้องเป็นเขตที่สำรวจแล้วและติดชุมชน';if(t.kind==='camp')return 'ต้องเปิดทางผ่านค่ายก่อน';if(!canPay(s,{food:1}))return 'ต้องใช้เสบียง 1'}
 if(op==='build'){const def=buildings[b];if(s.land[id]!=='lot'||!def?.kinds.includes(t.kind))return 'ต้องมีที่ดินว่างที่เหมาะกับอาคาร';if(!canPay(s,def.cost))return 'ต้องใช้ '+affordText(def.cost)}
 if(op==='loot'){if(!visible(s,id)||!['yard','market'].includes(t.kind)||!(s.land[id]||linked(s,id)))return 'เลือกซากตึกใกล้เขตของเรา';if(s.searched[id]===s.day)return 'ค้นเขตนี้ไปแล้ววันนี้'}
 if(op==='recruit'){if(!s.lin)return 'รอหลินที่บ้านหลังการค้นครั้งแรก';if(s.pop>=capacity(s))return 'สร้างเรือนพักเพิ่มก่อน';if(!canPay(s,{food:2}))return 'ต้องใช้เสบียง 2'}
 if(op==='secure'){if(id!=='camp'||!visible(s,id)||!linked(s,id)||s.campCleared)return 'ต้องขยายเขตไปถึงค่าย';if(strength(s)<4)return 'ต้องมีกำลังคุ้มกัน 4';if(!canPay(s,{food:2,metal:1}))return 'ต้องใช้เสบียง 2 และเหล็ก 1'}
 return '';
}
function doIt(s,op,id,b,rng=Math.random){
 const fail=reason(s,op,id,b);if(fail)return fail;
 const t=tiles[id];if(['scout','claim','build','loot','recruit','secure'].includes(op))s.ap--;
 if(op==='scout'){s.seen.push(id);note(s,'เปิดแผนที่พบ'+t.name)}
 if(op==='claim'){s.land[id]='lot';s.res.food--;note(s,'ขยายอาณาเขตถึง'+t.name)}
 if(op==='build'){s.land[id]=b;add(s,buildings[b].cost,-1);note(s,'สร้าง'+buildings[b].name+'ที่'+t.name)}
 if(op==='staff'){s.staff[id]=!s.staff[id]}
 if(op==='loot'){s.trip={id,found:{}};s.searched[id]=s.day}
 if(op==='search'){const pool={tool:['wood','metal','wood'],shelf:['food','food','metal'],crate:['wood','food','metal']}[b];s.trip.found[b]={k:pool[Math.floor(rng()*pool.length)],n:1+Math.floor(rng()*3)}}
 if(op==='return'){
  const bundle={};for(const {k,n} of Object.values(s.trip.found))bundle[k]=(bundle[k]||0)+n;add(s,bundle);s.trip=null;note(s,'จ่อยกลับจาก'+t.name+' พร้อม'+affordText(bundle));
  if(!s.lin){s.lin=true;s.pop++;note(s,'หลินขอพักด้วย ตอนนี้ชุมชนมีคนทำงาน 2 คน')}
 }
 if(op==='recruit'){s.res.food-=2;s.pop++;note(s,'รับผู้เดินทางเข้าชุมชนเพิ่ม 1 คน')}
 if(op==='secure'){add(s,{food:2,metal:1},-1);s.campCleared=true;s.land.camp='cleared';note(s,'กองคุ้มกันผลักดันโจรออกจากสะพานเหนือแล้ว')}
 if(op==='endDay'){
  const g=income(s);add(s,g);s.res.food-=s.pop;const shortage=s.res.food<0;s.res.food=Math.max(0,s.res.food);
  if(s.day%4===0&&!s.campCleared){if(strength(s)<2){const loss=Math.min(s.res.wood,2);s.res.wood-=loss;note(s,'โจรบุกตอนค่ำ เสียไม้ '+loss+' ชิ้น')}else note(s,'กองคุ้มกันรักษาคลังไว้ได้')}
  s.day++;s.ap=shortage?2:3;note(s,'วันที่ '+s.day+' · ผลผลิต '+affordText(Object.fromEntries(Object.entries(g).filter(([,v])=>v)))+' · คนในเมืองกินเสบียง '+s.pop+(shortage?' · ขาดเสบียง วันนี้เหลือ 2 คำสั่ง':''))
 }
 victory(s);return '';
}
return {rows,tiles,resNames,buildings,adj,linked,visible,canPay,affordText,fresh,free,capacity,strength,income,reason,doIt};
})();if(typeof module!=='undefined')module.exports=Region;
