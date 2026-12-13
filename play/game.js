(() => {
  const $ = id => document.getElementById(id);
  const R = window.BridgeRules, key = 'potduck.bridges.v1';
  const arrows = ['↑','→','↓','←'], marks = ['●','★'], colors = ['#63d7ff','#ffb4cb'];
  const boardEl = $('board');
  let board, run, tiles, actors, busy = false, epoch = 0, request = 0, pending = 0, action;
  let practicing = false;
  let save = {level:1,sound:true,best:{}};
  try {
    const prior = JSON.parse(localStorage.getItem('potduck.v1') || '{}');
    save.sound = prior.sound !== false;
    Object.assign(save, JSON.parse(localStorage.getItem(key) || '{}'));
  } catch(e) {}
  function store() { try { localStorage.setItem(key,JSON.stringify(save)); } catch(e) {} }
  function persist() { if (!practicing) { save.run = run; store(); } }
  function sound(high) {
    if (!save.sound) return;
    try {
      sound.audio ||= new (window.AudioContext || window.webkitAudioContext)();
      const a=sound.audio, o=a.createOscillator(), g=a.createGain();
      o.connect(g); g.connect(a.destination); o.type='sine'; o.frequency.value=high?768:340;
      g.gain.setValueAtTime(.12,a.currentTime); g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.14);
      o.start(); o.stop(a.currentTime+.15);
    } catch(e) {}
  }
  function haptic() { if(window.PotDuckTouch) window.PotDuckTouch.tap(); else if(navigator.vibrate) navigator.vibrate(18); }
  function hud() {
    $('hearts').textContent='♥'.repeat(run.hearts)+'♡'.repeat(3-run.hearts);
    $('hearts').setAttribute('aria-label','หัวใจ '+run.hearts+' จาก 3');
    $('level').textContent='ด่าน '+save.level;
    for(const id of ['launch','restart','menu','hint','howTo']) $(id).disabled=busy;
  }
  function start(resume=false) {
    epoch++; busy=false; pending=0; board=R.generate(save.level);
    const old=resume && save.run;
    run=old && old.level===save.level && old.turns?.length===board.tiles.length ? old :
      {level:save.level,turns:board.tiles.map(t=>t?.initial||0),rotations:0,misses:0,hints:0,hearts:3,won:false};
    document.body.className=['lotus','maple','lantern'][Math.floor((save.level-1)/3)%3];
    $('overlay').hidden=true; $('ad').hidden=true;
    $('guide').textContent=board.routes.length===2?'พาเป็ดแต่ละตัวเข้ารังที่มีสัญลักษณ์ตรงกัน':'แตะสะพานเพื่อหมุน แล้วพาลูกเป็ดไปหารัง';
    $('status').textContent=board.routes.length===2?'ทางแยกสี่ทิศให้เป็ดเดินตรงผ่าน':'หมุนตามเข็มครั้งละ 90°';
    drawBoard(); hud(); persist();
    if (run.won) victory(); else if (!run.hearts) loss();
  }

  // The practice board uses the same bridge, tap and duck movement as a scored level.
  // Keep the player's saved board intact while replaying the lesson.
  function beginPractice() {
    if (busy || pending) return;
    practicing=true; epoch++; busy=false;
    board={n:3,routes:[[3,4,1]],tiles:[
      null,{kind:'nest',color:0},null,
      {kind:'start',dir:1,color:0},{kind:'bend',initial:2,solved:3,period:4},null,
      null,null,null
    ]};
    run={turns:[0,0,0,0,2,0,0,0,0],hearts:3};
    $('overlay').hidden=true;document.body.classList.add('practice');
    $('level').textContent='ฝึกเล่น';$('howTo').textContent='ข้ามบทสอน';
    $('guide').textContent='พาเป็ดจากซ้าย เลี้ยวขึ้นไปรังด้านบน';
    $('status').textContent='แตะสะพานที่มือชี้ 1 ครั้ง ให้ปลายไม้หันเข้าหารัง';
    $('launch').textContent='ปล่อยเป็ด';$('launch').disabled=true;
    drawBoard();
    tiles[4].classList.add('pointHere');
    tiles[1].classList.add('goalHere');
  }

  function endPractice() {
    epoch++; practicing=false; busy=false;
    save.bridgeLessonSeen=true;store();
    document.body.classList.remove('practice');
    $('howTo').textContent='วิธีเล่น';$('launch').textContent='ปล่อยเป็ด';
    $('launch').classList.remove('pointButton');
    start(true);
  }

  async function practiceLaunch() {
    if (busy || run.turns[4]!==3) return;
    if (run.won) { endPractice(); return; }
    busy=true;$('launch').disabled=true;$('launch').classList.remove('pointButton');
    $('status').textContent='ดูเป็ดเดินตามสะพานแล้วเลี้ยวเข้ารัง';
    const token=epoch, trip=R.trace(board,run.turns,0);
    for(let i=1;i<trip.path.length;i++){
      await delay(360);if(epoch!==token)return;
      position(0,trip.path[i],R.direction(trip.path[i-1],trip.path[i],board.n),true);
    }
    await delay(200);if(epoch!==token)return;
    busy=false;run.won=true;save.bridgeLessonSeen=true;store();sound(true);
    $('guide').textContent='ถึงรังแล้ว!';
    $('status').textContent='ในด่านจริง ให้ต่อปลายสะพานทุกช่วงถึงรังก่อนปล่อยเป็ด';
    $('launch').disabled=false;$('launch').textContent='เล่นด่าน '+save.level;
    $('howTo').textContent='กลับเข้าด่าน';
  }

  // A continuous deck made of individual wooden planks, viewed from above.
  function deck(kind) {
    const c=document.createElement('canvas'); c.width=c.height=144;
    const g=c.getContext('2d'); g.scale(1.44,1.44);
    function planks(bend) {
      const count=bend?11:14;
      for (let j=0;j<count;j++) {
        const f=(j+.5)/count, a=Math.PI-f*Math.PI/2;
        const x=bend?100+50*Math.cos(a):50, y=bend?50*Math.sin(a):100*f;
        g.save();g.translate(x,y);if(bend)g.rotate(a-Math.PI);
        g.fillStyle='#774b29';g.fillRect(-18,-3.7,36,7.4);
        g.fillStyle=j%3?'#dfac68':'#edc082';g.fillRect(-17,-3.35,34,6.1);
        g.fillStyle='#f6d29a';g.fillRect(-15,-2.7,29,1);
        g.fillStyle='#976331';for(const side of [-1,1])g.fillRect(side*13-1,-1,2,2);
        g.restore();
      }
    }
    if(kind==='bend')planks(true);
    else {planks(false);if(kind==='cross'){g.translate(50,50);g.rotate(Math.PI/2);g.translate(-50,-50);planks(false);}}
    return c;
  }
  let deckTemplates;
  function drawBoard() {
    boardEl.replaceChildren();boardEl.style.setProperty('--n',board.n);actors=[];
    deckTemplates ||= Object.fromEntries(['line','bend','cross'].map(k=>[k,deck(k)]));
    tiles=board.tiles.map((tile,id)=>{
      const el=document.createElement(tile?.period?'button':'div');el.className='tile';boardEl.append(el);
      if(!tile)return el;
      if(tile.kind==='nest'){
        const nest=document.createElement('span');nest.className='nest';nest.style.setProperty('--ribbon',colors[tile.color]);
        const mark=document.createElement('b');mark.textContent=marks[tile.color];nest.append(mark);el.append(nest);
      }else if(tile.kind==='start'){
        const arrow=document.createElement('b');arrow.className='startArrow';arrow.textContent=arrows[tile.dir];el.append(arrow);
      }else{
        const art=document.createElement('canvas');art.width=art.height=144;art.getContext('2d').drawImage(deckTemplates[tile.kind],0,0);el.append(art);
        art.style.transform='rotate('+run.turns[id]*90+'deg)';
        if(tile.period){el.setAttribute('aria-label','หมุนสะพาน แถว '+(1+Math.floor(id/board.n))+' ช่อง '+(1+id%board.n));el.onclick=()=>rotate(id);}
      }
      return el;
    });
    for(const [color,path] of board.routes.entries()){
      const el=document.createElement('div');el.className='duck';el.style.setProperty('--ribbon',colors[color]);
      el.innerHTML='<span class="bird"></span><small>'+marks[color]+'</small>';boardEl.append(el);actors.push(el);
      position(color,path[0],board.tiles[path[0]].dir,false);
    }
  }
  function position(color,id,dir,animate){
    const el=actors[color];
    el.style.transition=animate?'transform .16s linear':'none';
    el.style.transform='translate('+(id%board.n)*100+'%,'+Math.floor(id/board.n)*100+'%)';
    el.firstElementChild.style.transform='rotate('+((dir+2)%4)*90+'deg)';
    el.lastElementChild.textContent=marks[color]+' '+arrows[dir];
  }
  function clearMarks(){boardEl.querySelectorAll('.marked,.stuck').forEach(el=>el.classList.remove('marked','stuck'));}
  function rotate(id){
    if(busy || run.won || !run.hearts || !$('overlay').hidden)return;
    if (practicing) {
      if (id!==4 || run.turns[id]!==2) return;
      run.turns[id]=3;haptic();sound(false);
      tiles[id].firstElementChild.style.transform='rotate(270deg)';
      tiles[id].classList.remove('pointHere');tiles[id].classList.add('connected');
      $('guide').textContent='ทางต่อจากเป็ดถึงรังแล้ว';
      $('status').textContent='แตะปุ่ม “ปล่อยเป็ด” ด้านล่าง แล้วดูเป็ดเดิน';
      $('launch').disabled=false;$('launch').classList.add('pointButton');
      return;
    }
    clearMarks(); run.turns[id]++; run.rotations++; haptic(); sound(false);
    tiles[id].firstElementChild.style.transform='rotate('+run.turns[id]*90+'deg)';
    $('status').textContent='หมุนแล้ว '+run.rotations+' ครั้ง'; persist();
  }
  function hint(){
    if(busy || run.won || !run.hearts)return;
    clearMarks();
    const path=board.routes.flat().find(id=>board.tiles[id].period && run.turns[id]%board.tiles[id].period!==board.tiles[id].solved);
    if(path===undefined){$('status').textContent='ทางพร้อมแล้ว ลองปล่อยเป็ด';return;}
    run.hints++;tiles[path].classList.add('marked');$('status').textContent='ลองดูสะพานช่องที่มีเส้นประ';persist();
  }
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function launch(){
    if(busy || run.won || !run.hearts || !$('overlay').hidden)return;
    busy=true;hud();clearMarks();haptic();sound(true);
    const token=epoch;
    for(const [color] of board.routes.entries()){
      const trip=R.trace(board,run.turns,color);
      $('status').textContent='ลูกเป็ดกำลังเดินกลับรัง…';
      for(let i=1;i<trip.path.length;i++){
        position(color,trip.path[i],R.direction(trip.path[i-1],trip.path[i],board.n),true);
        await delay(170);if(token!==epoch)return;
      }
      if(!trip.ok){
        tiles[trip.stop].classList.add('stuck');run.misses++;run.hearts--;persist();sound(false);
        $('status').textContent='ทางไปต่อไม่ได้ ลองดูช่องสีส้ม';await delay(430);if(token!==epoch)return;
        board.routes.forEach((p,i)=>position(i,p[0],board.tiles[p[0]].dir,false));
        busy=false;hud();if(!run.hearts)loss();return;
      }
    }
    busy=false;run.won=true;persist();victory();
  }

  function dialog(title,body,button,next){
    $('dlgTitle').textContent=title;$('dlgBody').textContent=body;$('dlgMain').textContent=button;action=next;
    for(const id of ['reward','dlgSound','score','wai'])$(id).hidden=true;
    $('reward').disabled=false;$('dlgMain').disabled=false;$('overlay').hidden=false;
  }
  function victory(){
    const trips=board.routes.map((_,i)=>R.trace(board,run.turns,i));
    const result=R.report(board,run.turns,run.rotations,run.misses,run.hints,trips);
    save.best[save.level]=Math.max(save.best[save.level]||0,result.score);persist();sound(true);
    const body='ปล่อยเป็ด '+(run.misses+1)+' ครั้ง · ใช้คำใบ้ '+run.hints+' ครั้ง\nหมุนสะพาน '+run.rotations+' ครั้ง · เกินจากทางที่ใช้ '+result.extra+' ครั้ง';
    dialog('กลับถึงรังแล้ว! ด่าน '+save.level,body,'ด่านต่อไป',()=>adThen(()=>{save.level++;start();}));
    $('wai').hidden=false;$('score').hidden=false;$('score').textContent='ไอคิวการวางแผนในเกม\n'+result.score+' / 100';
  }
  function loss(message='เริ่มด่านนี้ใหม่ หรือดูวิดีโอเพื่อเล่นต่อจากสะพานเดิม'){
    dialog('หัวใจหมด',message,'เริ่มด่านนี้ใหม่',()=>start());
    $('reward').hidden=false;
  }
  $('reward').onclick=()=>{
    if(pending||run.hearts)return;
    const ads=window.PotDuckAds;
    if(!ads?.showRewarded){loss('อัปเดตแอปเป็นรุ่น 0.7-test ขึ้นไปเพื่อดูวิดีโอ');return;}
    pending=++request;$('reward').disabled=true;$('dlgMain').disabled=true;$('dlgBody').textContent='กำลังเปิดวิดีโอ…';
    try{ads.showRewarded(pending);}catch(e){window.__potduckRewardDone(pending,0);}
  };
  window.__potduckRewardDone=(id,status)=>{
    if(!pending||id!==pending)return;
    pending=0;
    if(status!==2){loss(status===1?'ดูวิดีโอจนจบเพื่อรับหัวใจ':'วิดีโอยังไม่พร้อม ลองอีกครั้งหรือเริ่มใหม่');return;}
    run.hearts=2;persist();hud();$('overlay').hidden=true;
  };
  function adThen(next){
    const ads=window.PotDuckAds;
    if(!ads?.showInterstitial){next();return;}
    $('ad').hidden=false;
    const finish=()=>{if(window.__potduckAdDone!==finish)return;window.__potduckAdDone=null;$('ad').hidden=true;next();};
    window.__potduckAdDone=finish;try{ads.showInterstitial();}catch(e){finish();}
  }
  $('dlgMain').onclick=()=>{const next=action;action=null;$('overlay').hidden=true;if(next)next();};
  $('menu').onclick=()=>{dialog('พักก่อน','คะแนนการวางแผนเริ่มที่ 100 คะแนน\nปล่อยพลาด −10 · หมุนเกิน −3 · ใช้คำใบ้ −10\nหักแต่ละด้านสูงสุด 40 / 30 / 30 คะแนน','เล่นต่อ',null);$('dlgSound').hidden=false;$('dlgSound').textContent='เสียง '+(save.sound?'เปิด':'ปิด');};
  $('dlgSound').onclick=()=>{save.sound=!save.sound;store();$('dlgSound').textContent='เสียง '+(save.sound?'เปิด':'ปิด');};
  $('howTo').onclick=()=>practicing?endPractice():beginPractice();
  $('restart').onclick=()=>start();$('hint').onclick=hint;$('launch').onclick=()=>practicing?practiceLaunch():launch();
  start(true);if(!save.bridgeLessonSeen)beginPractice();document.body.dataset.ready='1';
  fetch('patch.json',{cache:'no-store'}).then(r=>r.json()).then(j=>$('ver').textContent='แพตช์ '+j.revision).catch(()=>{});
})();
