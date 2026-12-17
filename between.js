(() => {
  const app = window.Telegram?.WebApp;
  app?.ready();
  const url = new URL(location.href);
  const thai = /^th\b/i.test(url.searchParams.get('lang') || app?.initDataUnsafe?.user?.language_code || navigator.language);
  document.documentElement.lang = thai ? 'th' : 'en';
  document.getElementById('label').textContent = thai ? 'พักระหว่างด่าน' : 'Level break';
  const next = document.getElementById('next');
  next.textContent = thai ? 'กำลังโหลด…' : 'Loading…';
  function enableContinue() {
    next.disabled = false;
    next.textContent = thai ? 'เล่นด่านต่อไป' : 'Continue';
  }
  const leave = () => { url.pathname = '/'; location.replace(url); };
  next.onclick = leave;
  if (!window.startBreakAd) { leave(); return; }
  // The scheduled format lives only on this screen. Navigating away cancels its timers.
  // Monetag resolves after scheduling, before the first impression is eligible.
  // Allow the one-second SDK delay, but keep a slow connection from trapping a player.
  const deadline = setTimeout(enableContinue, 4500);
  window.startBreakAd().then(() => {
    setTimeout(() => { clearTimeout(deadline); enableContinue(); }, 1700);
  }).catch(() => { clearTimeout(deadline); leave(); });
})();
