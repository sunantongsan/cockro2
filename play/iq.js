(() => {
  const $ = id => document.getElementById(id);
  const rand = n => Math.floor(Math.random() * n);
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function numbers(tier) {
    const start = 2 + rand(8), step = 2 + rand(4), extra = 1 + rand(3);
    const series = [start];
    for (let i = 0; i < 4; i++) {
      const prev = series[i];
      series.push(tier === 2 ? prev * 2 + extra : prev + step + (tier === 1 ? i : 0));
    }
    const answer = series.pop();
    const explanation = [`บวก ${step} ทุกครั้ง`, 'จำนวนที่บวกเพิ่มขึ้นครั้งละ 1', `คูณ 2 แล้วบวก ${extra} ทุกครั้ง`][tier];
    return {prompt:'จำนวนถัดไปคืออะไร?', clue:series.join('   ·   ') + '   ·   ?', answer,
      choices:[answer, answer - 1, answer + step, answer + 1], explanation};
  }

  function directions(tier) {
    const arrows = ['↑','↗','→','↘','↓','↙','←','↖'];
    let pos = rand(8);
    const sign = rand(2) ? 1 : -1;
    const trail = [arrows[pos]];
    for (let i = 0; i < 5; i++) {
      const steps = tier === 2 ? (i % 2 ? 2 : 1) : (tier ? 1 : 2);
      pos = (pos + sign * steps + 8) % 8;
      trail.push(arrows[pos]);
    }
    const answer = trail.pop();
    const turn = sign === 1 ? 'ตามเข็ม' : 'ทวนเข็ม';
    return {prompt:'ลูกศรถัดไปชี้ไปทางไหน?', clue:trail.join('  ') + '  ?',
      choices:[answer, ...shuffle(arrows.filter(x => x !== answer)).slice(0,3)], answer,
      explanation:'หมุน' + turn + 'นาฬิกา ' + ['ครั้งละ 90°','ครั้งละ 45°','สลับ 45° และ 90°'][tier]};
  }

  function order(tier) {
    const names = shuffle(['บัว','ข้าว','ส้ม','ฟ้า']);
    const clues = names.slice(1).map((name,i) => tier && rand(2)
      ? name + ' อยู่หลัง ' + names[i] : names[i] + ' อยู่หน้า ' + name);
    if (tier) shuffle(clues);
    const place = tier === 0 ? 0 : 1 + rand(2);
    return {prompt:'เป็ดชื่ออะไรอยู่' + ['หน้าสุด','อันดับสอง','อันดับสาม'][place] + '?',
      clue:clues.join('\n'), choices:names.slice(), answer:names[place], explanation:'จากหน้าไปหลัง · ' + names.join(' → ')};
  }

  let round, index, scores, answered;
  const skills = ['จำนวน','ทิศทาง','ตรรกะ'];
  function question() {
    const q = round[index];
    answered = false;
    $('iqProgress').textContent = 'ข้อ ' + (index + 1) + ' / 9 · ' + skills[index % 3];
    $('iqBar').value = index; $('iqPrompt').textContent = q.prompt; $('iqClue').textContent = q.clue;
    $('iqChoices').replaceChildren(); $('iqFeedback').textContent = ''; $('iqNext').hidden = true;
    for (const choice of shuffle(q.choices.slice())) {
      const button = document.createElement('button');
      button.textContent = choice;
      button.onclick = () => {
        if (answered) return;
        answered = true;
        const correct = choice === q.answer;
        if (correct) scores[index % 3]++;
        for (const b of $('iqChoices').children) {
          b.disabled = true;
          if (b.textContent === String(q.answer)) b.className = 'correct';
        }
        if (!correct) button.className = 'miss';
        $('iqFeedback').textContent = (correct ? 'ถูกต้อง · ' : 'คำตอบคือ ' + q.answer + ' · ') + q.explanation;
        $('iqNext').textContent = index === 8 ? 'ดูผล' : 'ข้อต่อไป'; $('iqNext').hidden = false;
      };
      $('iqChoices').append(button);
    }
  }
  function result() {
    const points = scores.reduce((a,b) => a+b, 0);
    let best = points;
    try {
      best = Math.max(points, Number(localStorage.getItem('potduck.iq.best')) || 0);
      localStorage.setItem('potduck.iq.best', String(best));
    } catch(e) {}
    $('iqProgress').textContent = 'สถิติสูงสุด ' + best + ' / 9'; $('iqBar').value = 9;
    $('iqPrompt').textContent = 'ตอบถูก ' + points + ' จาก 9 ข้อ';
    $('iqClue').textContent = skills.map((s,i) => s + '   ' + scores[i] + ' / 3').join('\n');
    $('iqChoices').replaceChildren(); $('iqFeedback').textContent = 'คะแนนฝึกคิดเฉพาะเกมนี้';
    $('iqNext').textContent = 'ลองชุดใหม่'; $('iqNext').hidden = false;
  }
  function start() {
    round = [];
    for (let tier = 0; tier < 3; tier++) round.push(numbers(tier), directions(tier), order(tier));
    index = 0; scores = [0,0,0]; question();
  }
  $('iqNext').onclick = () => {
    if (index === 9) { start(); return; }
    if (!answered) return;
    if (++index === 9) result(); else question();
  };
  $('playIQ').onclick = () => { $('modeHome').hidden = true; $('iqPage').hidden = false; start(); };
  $('iqBack').onclick = () => { $('iqPage').hidden = true; $('modeHome').hidden = false; };
})();
