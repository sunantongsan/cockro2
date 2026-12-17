(() => {
  const app = window.Telegram?.WebApp;
  app?.ready();
  const url = new URL(location.href);
  const thai = /^th\b/i.test(url.searchParams.get('lang') || app?.initDataUnsafe?.user?.language_code || navigator.language);
  document.documentElement.lang = thai ? 'th' : 'en';
  document.getElementById('label').textContent = thai ? 'พักระหว่างด่าน' : 'Level break';
  const next = document.getElementById('next');
  next.textContent = thai ? 'เล่นด่านต่อไป' : 'Continue';
  const leave = () => { url.pathname = '/'; location.replace(url); };
  next.onclick = leave;
  if (!window.startBreakAd) { leave(); return; }
  // The scheduled format lives only on this screen. Navigating away cancels its timers.
  window.startBreakAd().catch(leave);
})();
