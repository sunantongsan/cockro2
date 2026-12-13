'use strict';
const RiftDefense=(()=>{
  const width=660,height=720,base={x:330,y:360};
  const corners=Array.from({length:8},(_,i)=>({x:330+Math.sin((i-.5)*Math.PI/4)*165,y:360-Math.cos((i-.5)*Math.PI/4)*122}));
  const pads=corners.map((a,i)=>{const b=corners[(i+1)%8];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2}});
  const wallPrice=12,wallHP=90;
  const kits=[
    {name:'ป้อมปืนกล',desc:'ยิงถี่ทีละตัว',color:'#f1c77d',cost:30,range:186,power:8,delay:.36},
    {name:'ป้อมปืนคู่',desc:'ยิงพร้อมกันสองเป้า',color:'#e3b777',cost:42,range:171,power:10,delay:.86},
    {name:'ป้อมปืนใหญ่',desc:'โจมตีเป็นวงกว้าง',color:'#efa75d',cost:50,range:210,power:24,delay:1.46}
  ];
  const waves=8, maxHP=100, names=['เหนือ','ตะวันออก','ใต้','ตะวันตก'];
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const bound=(v,a,b)=>Math.max(a,Math.min(v,b));
  function fresh(){return {version:2,phase:'prep',wave:0,hp:maxHP,scrap:128,baseLevel:1,gunLevel:1,kills:0,hero:{x:342,y:445,target:null,face:1,cool:0},walls:pads.map(()=>0),towers:pads.map(()=>null),enemies:[],spawned:0,count:0,spawnIn:0,id:0,order:null,clock:0}}
  const total=w=>w===1?5:8+w*3;
  const upgrade=t=>Math.ceil(kits[t.type].cost*(.58+t.level*.30));
  const nextSide=(s,n)=>s.wave===1?0:(n+Math.max(0,s.wave-1))%4;
  function begin(s){
    if(s.phase!=='prep'||s.order)return false;
    s.phase='wave';s.wave++;s.spawned=0;s.count=total(s.wave);s.spawnIn=.12;
    return true;
  }
  function move(s,x,y){
    if(s.phase==='lost'||s.phase==='won')return;
    s.hero.target={x:bound(x,10,width-10),y:bound(y,10,height-10)};s.order=null;s.hero.route=null;
  }
  function estimate(s,pad,type){
    const t=s.towers[pad];if(!pads[pad]||!kits[type])return {why:'เลือกแท่นก่อน'};
    if(t&&t.level>=4)return {why:'ถึงระดับสูงสุดแล้ว'};
    const price=!s.walls[pad]?wallPrice:t?upgrade(t):kits[type].cost;
    return {price,why:s.scrap<price?'เงินไม่พอ':''};
  }
  function order(s,pad,type){
    if(!['prep','wave'].includes(s.phase))return 'การต่อสู้จบแล้ว';
    const {why}=estimate(s,pad,type);if(why)return why;
    const p=pads[pad];move(s,p.x,p.y+12);
    // When going to the far side, walk around the house through its side yard.
    const h=s.hero,dest=h.target;
    if((h.y>367&&dest.y<320)||(h.y<320&&dest.y>367)){
      const side=(h.x+dest.x)/2>=330?461:195;
      h.route=[{x:side,y:dest.y<320?310:405},dest];h.target={x:side,y:h.y};
    }
    s.order={pad,type,time:0,wall:!s.walls[pad]};return '';
  }
  function deploy(s,dt,events){
    const job=s.order;if(!job||dist(s.hero,pads[job.pad])>25)return;
    job.time+=dt;if(job.time<.55)return;
    const t=s.towers[job.pad],{price,why}=estimate(s,job.pad,job.type);s.order=null;
    if(why||job.wall!==!s.walls[job.pad])return;
    s.scrap-=price;
    if(job.wall){s.walls[job.pad]=wallHP;events.push({kind:'wall',pad:job.pad});return}
    if(t)t.level++;else s.towers[job.pad]={type:job.type,level:1,cool:0};
    events.push({kind:'build',pad:job.pad});
  }
  function spawn(s,rng){
    const n=s.spawned++,side=nextSide(s,n),off=(rng()-.5)*(s.wave===1?58:328),outs=[{x:330+off,y:-8},{x:668,y:360+off},{x:330+off,y:728},{x:-8,y:360+off}];
    const boss=s.wave===waves&&n===s.count-1;
    const type=boss?2:(s.wave>=2&&n%5===3?2:s.wave>=2&&n%3===2?1:0);
    const hp=Math.round(([14,10,42][type]+(s.wave-1)*[5,4,11][type])*(boss?2.7:1));
    s.enemies.push({...outs[side],id:++s.id,type,boss,hp,max:hp,speed:([35,54,26][type]+s.wave*1.8)*(boss?.7:1),seed:rng()*6.28,angle:0,flash:0});
  }
  function closest(list,p,range,exclude){
    let target=null,distance=range;
    for(const e of list){if(e.hp<=0||exclude?.has(e.id))continue;const d=dist(e,p);if(d<distance){target=e;distance=d}}
    return target;
  }
  function shoot(s,p,type,level,events){
    const hero=type===-1,k=hero?{range:112,power:7}:kits[type],target=closest(s.enemies,p,k.range+9*(level-1));
    if(!target)return false;
    const power=k.power*(1+.56*(level-1));
    const hit=(from,e,amount)=>{e.hp-=amount;e.flash=.13;events.push({kind:'shot',type,x:from.x,y:from.y,tx:e.x,ty:e.y})};
    hit(p,target,power);
    if(type===1){
      const second=closest(s.enemies,p,k.range+9*(level-1),new Set([target.id]));
      if(second)hit(p,second,power*.85);
    }else if(type===2){
      for(const e of s.enemies)if(e!==target&&dist(e,target)<64)e.hp-=power*.84;
      events.push({kind:'blast',x:target.x,y:target.y});
    }
    return true;
  }
  function blockingWall(s,x,y,nx,ny){
    const dx=nx-x,dy=ny-y;
    for(let i=0;i<8;i++){
      if(!s.walls[i])continue;
      const a=corners[i],b=corners[(i+1)%8],sx=b.x-a.x,sy=b.y-a.y,den=dx*sy-dy*sx;
      if(Math.abs(den)<1e-8)continue;
      const rx=a.x-x,ry=a.y-y,t=(rx*sy-ry*sx)/den,u=(rx*dy-ry*dx)/den;
      if(t>=0&&t<=1&&u>=0&&u<=1)return i;
    }
    return -1;
  }
  function repair(s,i){
    if(!['prep','wave'].includes(s.phase)||!s.walls[i]||s.walls[i]>=wallHP||s.scrap<8)return false;
    s.scrap-=8;s.walls[i]=wallHP;return true;
  }
  function step(s,dt,rng=Math.random){
    const ev=[];if(!['wave','prep'].includes(s.phase))return ev;
    s.clock+=dt;const h=s.hero;
    if(h.target){
      const d=dist(h,h.target),stride=230*dt;
      if(d<=stride){h.x=h.target.x;h.y=h.target.y;h.target=h.route?.shift()||null}
      else{const dx=h.target.x-h.x,dy=h.target.y-h.y;h.x+=dx/d*stride;h.y+=dy/d*stride;if(Math.abs(dx)>2)h.face=dx>0?1:-1}
    }
    deploy(s,dt,ev);
    if(s.phase!=='wave')return ev;
    s.spawnIn-=dt;
    if(s.spawned<s.count&&s.spawnIn<=0){spawn(s,rng);s.spawnIn+=s.wave===1?1.45:Math.max(.28,.89-s.wave*.055)}
    for(let i=0;i<s.towers.length;i++){
      const t=s.towers[i];if(!t)continue;t.cool=Math.max(0,t.cool-dt);
      if(!t.cool&&shoot(s,pads[i],t.type,t.level,ev))t.cool=kits[t.type].delay/(1+.08*(t.level-1));
    }
    h.cool=Math.max(0,h.cool-dt);if(!h.cool&&shoot(s,h,-1,s.gunLevel,ev))h.cool=.5/(1+.1*(s.gunLevel-1));
    for(const e of s.enemies){
      if(e.hp<=0){
        const value=e.boss?28:e.type===2?8:5;s.kills++;s.scrap+=value;ev.push({kind:'pop',x:e.x,y:e.y,type:e.type,value});continue;
      }
      e.flash=Math.max(0,e.flash-dt);const dx=base.x-e.x,dy=base.y-e.y;e.angle=Math.atan2(dy,dx)+Math.sin(s.clock*3+e.seed)*(e.type===1?.33:.1);
      const nx=e.x+Math.cos(e.angle)*e.speed*dt,ny=e.y+Math.sin(e.angle)*e.speed*dt;
      const wall=blockingWall(s,e.x,e.y,nx,ny);
      if(wall>=0){
        e.bite=Math.max(0,(e.bite||0)-dt);
        if(!e.bite){
          s.walls[wall]=Math.max(0,s.walls[wall]-(e.boss?32:e.type===2?14:7));e.bite=.75;
          if(!s.walls[wall])s.towers[wall]=null;
          ev.push({kind:'bite',pad:wall,broken:s.walls[wall]===0,x:e.x,y:e.y});
        }
        continue;
      }
      e.x=nx;e.y=ny;
      if(dist(e,base)<31){s.hp=Math.max(0,s.hp-(e.boss?27:e.type===2?10:5));e.escaped=true;ev.push({kind:'breach',x:e.x,y:e.y})}
    }
    s.enemies=s.enemies.filter(e=>e.hp>0&&!e.escaped);
    if(s.hp<=0){s.phase='lost';s.order=null;h.target=null;ev.push({kind:'end'});return ev}
    if(s.spawned===s.count&&!s.enemies.length){
      s.phase=s.wave===waves?'won':'prep';s.scrap+=14+s.wave*2;ev.push({kind:'clear',wave:s.wave});
    }
    return ev;
  }
  function shieldMax(s){return maxHP+35*(s.baseLevel-1)}
  function improveCost(s,key){return key==='baseLevel'?32+18*s.baseLevel:24+15*s.gunLevel}
  function improve(s,key){
    if(!['prep','wave'].includes(s.phase)||!['baseLevel','gunLevel'].includes(key))return false;
    const cost=improveCost(s,key);if(s[key]>=4||s.scrap<cost)return false;
    s.scrap-=cost;s[key]++;if(key==='baseLevel')s.hp=Math.min(shieldMax(s),s.hp+60);
    return true;
  }
  return {width,height,base,pads,corners,wallPrice,wallHP,repair,kits,waves,maxHP,shieldMax,improveCost,improve,names,fresh,begin,step,move,order,estimate,upgrade,nextSide,total,dist};
})();
if(typeof module!=='undefined')module.exports=RiftDefense;
