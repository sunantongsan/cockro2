// A short victory performance, separate from the player's outfit fitting.
// Decode one sheet ahead so the full sequence never has to stay in memory.
function createVictorySkit(stage, canvas) {
  const ctx = canvas.getContext('2d');
  const cellW = 280, cellH = 320, perSheet = 16, frameCount = 153;
  const sheets = new Map();
  let active = false, requestedAt = 0, startedAt = null, lastFrame = -1;
  let star = null, onStart = null;
  function sheet(index) {
    if (!sheets.has(index)) {
      const image = new Image();
      image.src = 'pot-slip-' + index + '.webp';
      sheets.set(index,image);
    }
    return sheets.get(index);
  }
  function stop() {
    const wasPlaying = active;
    active = false;
    stage.classList.remove('performing');
    stage.style.removeProperty('--portrait-mix');
    if (star) star.classList.remove('waitingForWink','winkPop');
    sheets.clear(); star = null; onStart = null;
    return wasPlaying;
  }
  return {
    stop,
    play(earnedStars, startSound) {
      stop();
      if (!ctx) return;
      active = true; startedAt = null; requestedAt = performance.now(); lastFrame = -1;
      star = earnedStars[earnedStars.length-1]; onStart = startSound;
      sheet(0); sheet(1);
    },
    update(now) {
      if (!active) return;
      const elapsed = startedAt === null ? 0 : Math.max(0,now-startedAt);
      const frame = Math.floor(elapsed*24/1000);
      if (frame >= frameCount) { stop(); return; }
      if (frame === lastFrame) return;
      const index = Math.floor(frame/perSheet);
      const img = sheet(index);
      if (!img.complete || !img.naturalWidth) {
        if (img.complete || (startedAt === null && now-requestedAt > 1800)) stop();
        return;
      }
      if (startedAt === null) {
        startedAt = now;
        stage.classList.add('performing');
        if (star) star.classList.add('waitingForWink');
        onStart();
      }
      if (frame >= 132 && star && star.classList.contains('waitingForWink')) {
        star.classList.remove('waitingForWink'); star.classList.add('winkPop');
      }
      if (index < Math.floor((frameCount-1)/perSheet)) sheet(index+1);
      for (const old of sheets.keys()) if (old<index) sheets.delete(old);
      const local = frame%perSheet;
      ctx.clearRect(0,0,cellW,cellH);
      ctx.drawImage(img,(local%4)*cellW,Math.floor(local/4)*cellH,cellW,cellH,0,0,cellW,cellH);
      if (frame >= 145) stage.style.setProperty('--portrait-mix',String((frame-145)/8));
      lastFrame = frame;
    }
  };
}
